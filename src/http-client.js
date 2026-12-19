export class HttpError extends Error {
  constructor(message, { status = 0, payload = null, url = '' } = {}) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.payload = payload;
    this.url = url;
  }
}

export const mergeRequestOptions = (options = {}, defaultHeaders = {}) => {
  const headers = new Headers(defaultHeaders);
  new Headers(options.headers || {}).forEach((value, key) => headers.set(key, value));
  return { ...options, headers };
};

const readResponse = async (response, url) => {
  const text = response.status === 204 ? '' : await response.text();
  let payload = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = text;
    }
  }

  if (!response.ok) {
    const serverMessage = typeof payload?.message === 'string' ? payload.message.trim() : '';
    const message = serverMessage || (typeof payload === 'string' ? '' : response.statusText) || 'Не удалось выполнить запрос';
    throw new HttpError(message, { status: response.status, payload, url });
  }

  if (typeof payload === 'string') {
    throw new HttpError('Сервер вернул некорректный ответ', {
      status: response.status,
      payload,
      url,
    });
  }

  return payload;
};

export const createHttpClient = ({
  baseUrl = '',
  fetchImpl = globalThis.fetch,
  defaultHeaders = { Accept: 'application/json' },
  timeoutMs = 20000,
} = {}) => {
  if (typeof fetchImpl !== 'function') {
    throw new TypeError('Для HTTP-клиента необходим fetch');
  }

  const request = async (path, options = {}) => {
    const url = `${baseUrl}${path}`;
    const requestOptions = mergeRequestOptions(options, defaultHeaders);
    if (options.body != null && !requestOptions.headers.has('content-type') && typeof options.body === 'string') {
      requestOptions.headers.set('Content-Type', 'application/json');
    }
    const controller = new AbortController();
    const externalSignal = options.signal;
    let timeoutId = null;
    if (Number.isFinite(timeoutMs) && timeoutMs > 0) {
      timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    }
    if (externalSignal && typeof AbortSignal.any === 'function') {
      requestOptions.signal = AbortSignal.any([externalSignal, controller.signal]);
    } else {
      requestOptions.signal = externalSignal || controller.signal;
    }

    try {
      const response = await fetchImpl(url, requestOptions);
      return await readResponse(response, url);
    } catch (error) {
      if (error instanceof HttpError) throw error;
      if (controller.signal.aborted && !externalSignal?.aborted) {
        throw new HttpError('Сервер не ответил вовремя. Повторите попытку.', {
          status: 408,
          payload: null,
          url,
        });
      }
      if (externalSignal?.aborted) {
        throw new HttpError('Запрос отменён.', { status: 0, payload: null, url });
      }
      throw new HttpError('Не удалось связаться с сервером. Проверьте подключение и повторите попытку.', {
        status: 0,
        payload: null,
        url,
      });
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
  };

  return { request };
};
