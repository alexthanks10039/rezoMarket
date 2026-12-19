// From Uiverse.io by dovatgabriel - https://uiverse.io/dovatgabriel/tidy-walrus-92
// MIT License, Copyright (c) dovatgabriel (Gabriel)
// Reusable vanilla-JS loader for global and local loading states.

const DEFAULT_COLOR = '#5D3FD3';

export const createLoader = ({ size = 35, color = DEFAULT_COLOR, label = '' } = {}) => {
  const wrapper = document.createElement('span');
  wrapper.className = 'rezo-loader-inline';
  wrapper.setAttribute('role', 'status');
  wrapper.setAttribute('aria-live', 'polite');

  const spinner = document.createElement('span');
  spinner.className = 'rezo-three-body';
  spinner.setAttribute('aria-hidden', 'true');
  spinner.style.setProperty('--uib-size', typeof size === 'number' ? size + 'px' : size);
  spinner.style.setProperty('--uib-color', color);

  for (let i = 0; i < 3; i += 1) {
    const dot = document.createElement('span');
    dot.className = 'rezo-three-body__dot';
    spinner.append(dot);
  }
  wrapper.append(spinner);

  if (label) {
    const text = document.createElement('span');
    text.className = 'rezo-loader-inline__label';
    text.textContent = label;
    wrapper.append(text);
  }
  return wrapper;
};

export const mountLoader = (container, options = {}) => {
  if (!container) throw new TypeError('Для loader нужен контейнер.');
  const loader = createLoader(options);
  container.append(loader);
  return () => loader.remove();
};

let globalOverlay;

export const showGlobalLoader = (label = 'Загружаем магазин…', options = {}) => {
  if (!globalOverlay) {
    globalOverlay = document.createElement('div');
    globalOverlay.className = 'rezo-loader-overlay';
    globalOverlay.innerHTML = '<div class="rezo-loader-overlay__content"></div>';
    globalOverlay.firstElementChild.append(createLoader({ size: 35, ...options }));
    document.body.append(globalOverlay);
  }
  const content = globalOverlay.firstElementChild;
  const labelNode = content.querySelector('.rezo-loader-overlay__message');
  if (labelNode) labelNode.textContent = label;
  else if (label) {
    const message = document.createElement('span');
    message.className = 'rezo-loader-overlay__message';
    message.textContent = label;
    content.append(message);
  }
  globalOverlay.hidden = false;
};

export const hideGlobalLoader = () => {
  if (globalOverlay) globalOverlay.hidden = true;
};

export const withLoader = async (task, options = {}) => {
  const { container, ...loaderOptions } = options;
  const removeLoader = container ? mountLoader(container, loaderOptions) : null;
  try {
    return await task();
  } finally {
    removeLoader?.();
  }
};
