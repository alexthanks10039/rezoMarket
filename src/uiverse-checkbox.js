/*
From Uiverse.io by SelfMadeSystem - https://uiverse.io/SelfMadeSystem/calm-cat-84
MIT License, Copyright (c) SelfMadeSystem (SelfMadeSystem)
*/

export const createCheckbox = ({ checked = false, disabled = false, name = '', value = 'on', label = '', id = '', onChange } = {}) => {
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
  input.addEventListener('change', () => onChange?.(input.checked, input));
  root.append(input, mark);
  return root;
};

export const mountCheckbox = (container, options = {}) => {
  if (!container || typeof container.append !== 'function') throw new TypeError('mountCheckbox: передан некорректный контейнер.');
  const checkbox = createCheckbox(options);
  container.append(checkbox);
  return checkbox.querySelector('input[type="checkbox"]');
};

/** Upgrades native checkboxes without changing their form semantics or handlers. */
export const enhanceCheckboxes = (root = document) => {
  const inputs = [];
  if (root.matches?.('input[type="checkbox"]')) inputs.push(root);
  inputs.push(...(root.querySelectorAll?.('input[type="checkbox"]') || []));
  inputs.forEach(input => {
    if (input.classList.contains('rezo-uiverse-checkbox-input')) return;
    input.classList.add('rezo-uiverse-checkbox-input');
    const mark = document.createElement('span');
    mark.className = 'rezo-uiverse-checkbox-mark';
    mark.setAttribute('aria-hidden', 'true');
    input.insertAdjacentElement('afterend', mark);
  });
};

/** Watches SPA-rendered forms so newly inserted checkboxes receive the same UI. */
export const observeCheckboxes = (root = document.documentElement) => {
  if (!root || typeof MutationObserver === 'undefined') return null;
  enhanceCheckboxes(root);
  const observer = new MutationObserver(records => records.forEach(record => {
    record.addedNodes.forEach(node => {
      if (node.nodeType === Node.ELEMENT_NODE) enhanceCheckboxes(node);
    });
  }));
  observer.observe(root, { childList: true, subtree: true });
  return observer;
};
