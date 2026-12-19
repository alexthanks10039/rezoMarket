/*
From Uiverse.io by SelfMadeSystem - https://uiverse.io/SelfMadeSystem/calm-cat-84
MIT License, Copyright (c) SelfMadeSystem (SelfMadeSystem)
*/

/**
 * Creates the reusable REZO MARKET checkbox.
 *
 * @param {Object} options
 * @param {boolean} [options.checked=false]
 * @param {boolean} [options.disabled=false]
 * @param {string} [options.name]
 * @param {string} [options.value]
 * @param {string} [options.label]
 * @param {string} [options.id]
 * @param {(checked: boolean, input: HTMLInputElement) => void} [options.onChange]
 * @returns {HTMLLabelElement}
 */
export const createCheckbox = ({
  checked = false,
  disabled = false,
  name = '',
  value = 'on',
  label = '',
  id = '',
  onChange,
} = {}) => {
  const root = document.createElement('label');
  root.className = 'rezo-uiverse-checkbox';
  if (label) root.setAttribute('aria-label', label);

  const input = document.createElement('input');
  input.type = 'checkbox';
  input.checked = Boolean(checked);
  input.disabled = Boolean(disabled);
  if (name) input.name = name;
  if (value != null) input.value = String(value);
  if (id) input.id = id;

  const mark = document.createElement('span');
  mark.className = 'rezo-uiverse-checkbox-mark';
  mark.setAttribute('aria-hidden', 'true');

  input.addEventListener('change', () => {
    onChange?.(input.checked, input);
  });

  root.append(input, mark);
  return root;
};

/**
 * Mounts a checkbox into a container and returns its native input.
 */
export const mountCheckbox = (container, options = {}) => {
  if (!container || typeof container.append !== 'function') {
    throw new TypeError('mountCheckbox: передан некорректный контейнер.');
  }
  const checkbox = createCheckbox(options);
  container.append(checkbox);
  return checkbox.querySelector('input[type="checkbox"]');
};
