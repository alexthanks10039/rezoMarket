import { initApp } from './src/app.js?v=2.4.0';

initApp().catch((error) => {
  console.error('[app.init_error]', error);
  const appRoot = document.querySelector('#app');
  if (!appRoot) return;

  const panel = document.createElement('main');
  panel.className = 'page-panel app-start-error';
  const title = document.createElement('h2');
  title.textContent = 'Не удалось запустить магазин';
  const message = document.createElement('p');
  message.textContent = 'Обновите страницу. Если ошибка повторится, обратитесь в поддержку.';
  const retry = document.createElement('button');
  retry.className = 'button button-primary';
  retry.type = 'button';
  retry.textContent = 'Повторить';
  retry.addEventListener('click', () => window.location.reload());

  panel.append(title, message, retry);
  appRoot.replaceChildren(panel);
});
