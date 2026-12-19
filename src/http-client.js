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
  defaultHeaders = { Accept: 'application/json', 'Content-Type': 'application/json' },
} = {}) => {
  if (typeof fetchImpl !== 'function') {
    throw new TypeError('Для HTTP-клиента необходим fetch');
  }

  const request = async (path, options = {}) => {
    const url = `${baseUrl}${path}`;
    const requestOptions = mergeRequestOptions(options, defaultHeaders);
    try {
      const response = await fetchImpl(url, requestOptions);
      return await readResponse(response, url);
    } catch (error) {
      if (error instanceof HttpError) throw error;
      throw new HttpError('Не удалось связаться с сервером. Проверьте подключение и повторите попытку.', {
        status: 0,
        payload: null,
        url,
      });
    }
  };

  return { request };
};
