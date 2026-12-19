const escapeHtml = (value) => String(value ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
const valueOf = (root, selector) => root.querySelector(selector)?.value ?? '';

const card = (title, body) => `<section class="admin-card admin-p2-card"><h3>${title}</h3>${body}</section>`;

export const mountAdminP2 = async (body, adminRequest) => {
  const panel = body?.querySelector('.admin-panel');
  if (!panel) return;
  const session = await adminRequest('/api/admin/shop/session');
  const role = session.permissions?.role || 'editor';
  panel.querySelector('[data-admin-p2]')?.remove();
  panel.insertAdjacentHTML('beforeend', `
    <div class="admin-p2" data-admin-p2>
      ${card('CRM клиентов', `<form class="admin-inline" data-crm-search><input name="q" placeholder="Имя, телефон или email"><button class="button button-secondary" type="submit">Найти</button></form><div data-crm-list>Загрузка клиентов…</div><div data-crm-detail></div>`)}
      ${card('Автоматизация продаж', `
        <div class="admin-inline"><select data-automation-segment><option value="all">Все сегменты</option><option value="new">Новые</option><option value="repeat">Повторные</option><option value="vip">VIP</option><option value="dormant">Неактивные 90+ дней</option></select><button class="button button-secondary" type="button" data-automation-refresh>Обновить</button></div>
        <div data-automation-segments>Загрузка сегментов…</div>
        <h4>Задачи менеджерам</h4><div class="admin-inline"><select data-automation-task-filter><option value="open">Открытые</option><option value="in_progress">В работе</option><option value="done">Завершённые</option><option value="all">Все</option></select><button class="button button-secondary" type="button" data-automation-tasks-refresh>Обновить задачи</button></div>
        <div data-automation-tasks>Загрузка задач…</div>`)}

      ${card('Заказы', `
        <div class="admin-inline"><select data-orders-filter><option value="">Все статусы</option><option value="new">Новые</option><option value="confirmed">Подтверждены</option><option value="processing">В обработке</option><option value="shipped">Отправлены</option><option value="completed">Завершены</option><option value="cancelled">Отменены</option><option value="refunded">Возврат</option></select><button class="button button-secondary" type="button" data-orders-refresh>Обновить</button></div>
        <div data-admin-orders>Загрузка заказов…</div>`)}
      ${card('Настройки магазина', `
        <form class="admin-cms-form" data-store-settings>
          <div class="admin-inline"><label>Название компании<input name="company_name" maxlength="200"></label><label>Телефон<input name="phone" maxlength="80"></label><label>WhatsApp<input name="whatsapp" maxlength="120"></label></div>
          <div class="admin-inline"><label>Telegram<input name="telegram" maxlength="120"></label><label>Email<input name="email" type="email" maxlength="200"></label><label>Менеджер<input name="manager_name" maxlength="160"></label></div>
          <label>Адрес<input name="address" maxlength="500"></label><label>График работы<input name="working_hours" maxlength="300"></label>
          <label class="admin-check"><input type="checkbox" name="demo_mode"> Демо-режим</label>
          <div class="admin-actions"><button class="button button-primary" type="submit">Сохранить настройки</button></div>
        </form>`)}
      ${card('Контентные страницы', `
        <form class="admin-cms-form" data-page-form>
          <input type="hidden" name="id">
          <div class="admin-inline"><label>Заголовок<input name="title" required maxlength="200"></label><label>Slug<input name="slug" required maxlength="180" pattern="[a-z0-9]+(-[a-z0-9]+)*"></label><label>Статус<select name="publication_status"><option value="draft">Черновик</option><option value="published">Опубликована</option><option value="archived">Архив</option></select></label></div>
          <label>Содержимое<textarea name="content" rows="6" maxlength="50000"></textarea></label>
          <div class="admin-inline"><label>SEO title<input name="seo_title" maxlength="200"></label><label>SEO description<input name="seo_description" maxlength="500"></label></div>
          <div class="admin-actions"><button class="button button-primary" type="submit">Сохранить страницу</button><button class="button button-secondary" type="button" data-page-reset>Новая страница</button></div>
        </form><div data-admin-pages>Загрузка страниц…</div>`)}
      ${card('Каналы продаж', `<div data-admin-channels>Загрузка каналов…</div>`)}
      ${card('Импорт Kaspi · REZO MARKET', `
        <p>Пошаговый сбор карточек продавца 398005. Каждый запуск обрабатывает ограниченную порцию и сохраняет курсор. Товары не публикуются автоматически.</p>
        <form class="admin-inline" data-kaspi-job-create>
          <label>Товаров за этап<select name="limit"><option value="5">5</option><option value="10" selected>10</option></select></label>
          <label class="admin-check"><input type="checkbox" name="includeDetails" checked> Загружать описание и характеристики</label>
          <button class="button button-primary" type="submit">Создать задание</button>
          <button class="button button-secondary" type="button" data-kaspi-jobs-refresh>Обновить</button>
        </form>
        <div data-kaspi-jobs>Загрузка заданий…</div>
        <div data-kaspi-batch></div>`)}
      ${card('Заявки на подбор', `<div data-admin-selection-requests>Загрузка заявок…</div>`)}
      ${card('Аналитика за 30 дней', `<div data-admin-analytics>Загрузка аналитики…</div>`)}
      ${card('История изменений', `<div class="admin-inline"><select data-history-filter><option value="">Все разделы</option><option value="product">Товары</option><option value="category">Категории</option><option value="order">Заказы</option><option value="store_settings">Настройки</option><option value="sales_channel">Каналы продаж</option><option value="selection_request">Заявки</option><option value="content_page">Страницы</option><option value="media_asset">Медиа</option></select><button class="button button-secondary" type="button" data-history-refresh>Обновить</button></div><div data-admin-history>Загрузка истории…</div>`)}
    </div>`);

  const moduleCards = [...panel.querySelectorAll('.admin-p2-card')];
  if (role === 'editor') moduleCards.forEach(node => { if (!node.querySelector('[data-page-form]')) node.hidden = true; });
  if (role === 'manager') panel.querySelector('[data-store-settings]')?.closest('.admin-p2-card')?.setAttribute('hidden','');
  if (role !== 'owner') panel.querySelector('[data-kaspi-job-create]')?.closest('.admin-p2-card')?.setAttribute('hidden','');
  if (role === 'editor') panel.querySelector('[data-page-archive]')?.setAttribute('hidden','');
  const statusNode = body.querySelector('[data-admin-status]');
  const report = (message) => { if (statusNode) statusNode.textContent = message; };
  const loadOrders = async () => {
    const target=panel.querySelector('[data-admin-orders]');
    if (!target) return;
    const filter=valueOf(panel,'[data-orders-filter]');
    const result=await adminRequest('/api/admin/shop/orders?limit=100'+(filter?'&status='+encodeURIComponent(filter):''));
    target.innerHTML=(result.items||[]).map(order=>`
      <article class="admin-history-item admin-p2-order">
        <span><strong>${escapeHtml(order.customer_name)} · ${escapeHtml(order.phone)}</strong><small>${escapeHtml(order.id)} · ${new Date(order.created_at).toLocaleString('ru-RU')} · ${Number(order.total_amount||0).toLocaleString('ru-RU')} ₸</small><small>${(order.items||[]).map(item=>escapeHtml(item.title)+' × '+Number(item.quantity)).join(', ')}</small></span>
        <div class="admin-inline"><select data-order-status="${escapeHtml(order.id)}">${['new','confirmed','processing','shipped','completed','cancelled','refunded'].map(s=>`<option value="${s}" ${order.status===s?'selected':''}>${s}</option>`).join('')}</select><button class="button button-secondary" type="button" data-order-save="${escapeHtml(order.id)}">Сохранить</button></div>
      </article>`).join('')||'<p>Заказов пока нет.</p>';
    target.querySelectorAll('[data-order-save]').forEach(button=>button.addEventListener('click',async()=>{
      try { const id=button.dataset.orderSave; const status=target.querySelector(`[data-order-status="${CSS.escape(id)}"]`).value; await adminRequest('/api/admin/shop/orders/'+encodeURIComponent(id)+'/status',{method:'PATCH',body:JSON.stringify({status})}); report('Статус заказа обновлён.'); await loadOrders(); }
      catch(error){report(error.message);}
    }));
  };

  const loadCustomers = async (query = '') => {
    const target=panel.querySelector('[data-crm-list]');
    const result=await adminRequest('/api/admin/shop/customers?limit=50'+(query?'&q='+encodeURIComponent(query):''));
    const customers=result.items||[];
    target.innerHTML=customers.map(customer=>`
      <article class="admin-history-item"><span><strong>${escapeHtml(customer.full_name)}</strong><small>${escapeHtml(customer.phone)} · Заказов: ${Number(customer.order_count||customer.orderCount||0)} · LTV: ${Number(customer.lifetime_value||customer.lifetimeValue||0).toLocaleString('ru-RU')} ₸</small></span><button class="button button-secondary" type="button" data-customer-open="${escapeHtml(customer.id)}">Карточка</button></article>`).join('')||'<p>Клиенты не найдены.</p>';
    target.querySelectorAll('[data-customer-open]').forEach(button=>button.addEventListener('click',()=>loadCustomerDetail(button.dataset.customerOpen).catch(error=>report(error.message))));
  };
  const loadCustomerDetail = async (customerId) => {
    const target=panel.querySelector('[data-crm-detail]');
    const result=await adminRequest('/api/admin/shop/customers/'+encodeURIComponent(customerId));
    const customer=result.customer||{};
    target.innerHTML=`
      <section class="admin-card"><h3>${escapeHtml(customer.full_name)}</h3>
        <p>${escapeHtml(customer.phone)} · ${escapeHtml(customer.email||'Email не указан')} · ${escapeHtml(customer.city||'Город не указан')}</p>
        <form class="admin-inline" data-customer-manager><input name="managerId" placeholder="Ответственный менеджер" value="${escapeHtml(customer.manager_id||'')}"><button class="button button-secondary" type="submit">Назначить</button></form>
        <h4>История заказов</h4>
        ${(result.orders||[]).map(order=>`<div class="admin-history-item"><span><strong>${escapeHtml(order.id)}</strong><small>${escapeHtml(order.status)} · ${Number(order.total_amount||0).toLocaleString('ru-RU')} ₸ · ${new Date(order.created_at).toLocaleDateString('ru-RU')}</small></span></div>`).join('')||'<p>Заказов нет.</p>'}
        <h4>Заметки менеджера</h4>
        ${(result.notes||[]).map(note=>`<div class="admin-history-item"><span>${escapeHtml(note.body)}<small>${escapeHtml(note.created_by)} · ${new Date(note.created_at).toLocaleString('ru-RU')}</small></span></div>`).join('')||'<p>Заметок пока нет.</p>'}
        <form class="admin-inline" data-customer-note><input name="body" placeholder="Добавить заметку" required maxlength="3000"><button class="button button-primary" type="submit">Сохранить</button></form>
      </section>`;
    target.querySelector('[data-customer-manager]').addEventListener('submit',async event=>{
      event.preventDefault();
      try{await adminRequest('/api/admin/shop/customers/'+encodeURIComponent(customerId)+'/manager',{method:'PATCH',body:JSON.stringify({managerId:event.currentTarget.elements.managerId.value})});report('Ответственный менеджер сохранён.');}
      catch(error){report(error.message);}
    });
    target.querySelector('[data-customer-note]').addEventListener('submit',async event=>{
      event.preventDefault();
      try{await adminRequest('/api/admin/shop/customers/'+encodeURIComponent(customerId)+'/notes',{method:'POST',body:JSON.stringify({body:event.currentTarget.elements.body.value})});await loadCustomerDetail(customerId);report('Заметка сохранена.');}
      catch(error){report(error.message);}
    });
  };
  const loadSettings = async () => {
    const form=panel.querySelector('[data-store-settings]');
    const result=await adminRequest('/api/admin/shop/settings');
    const settings=result.settings||{};
    for(const field of ['company_name','phone','whatsapp','telegram','email','manager_name','address','working_hours']) form.elements[field].value=settings[field]||'';
    form.elements.demo_mode.checked=settings.demo_mode!==false;
  };
  const loadPages = async () => {
    const target=panel.querySelector('[data-admin-pages]');
    const result=await adminRequest('/api/admin/shop/pages');
    const items=result.items||[];
    target.innerHTML=items.map(page=>`
      <div class="admin-history-item"><span><strong>${escapeHtml(page.title)}</strong><small>/${escapeHtml(page.slug)} · ${escapeHtml(page.publication_status)}</small>${page.publication_status==='published'?'<a data-link href="/page/'+encodeURIComponent(page.slug)+'">Открыть страницу</a>':''}</span><div class="admin-actions"><button class="button button-secondary" type="button" data-page-edit="${escapeHtml(page.id)}">Изменить</button>${role === 'owner' ? '<button class="button button-ghost" type="button" data-page-archive="'+escapeHtml(page.id)+'">В архив</button>' : ''}</div></div>`).join('')||'<p>Страниц пока нет.</p>';
    target.querySelectorAll('[data-page-edit]').forEach(button=>button.addEventListener('click',()=>{
      const page=items.find(item=>item.id===button.dataset.pageEdit); if(!page)return;
      const form=panel.querySelector('[data-page-form]');
      for(const field of ['id','title','slug','content','seo_title','seo_description','publication_status']) form.elements[field].value=page[field]??'';
      form.scrollIntoView({behavior:'smooth',block:'start'});
    }));
    if (role === 'owner') target.querySelectorAll('[data-page-archive]').forEach(button=>button.addEventListener('click',async()=>{
      if(!window.confirm('Переместить страницу в архив?'))return;
      try{await adminRequest('/api/admin/shop/pages/'+encodeURIComponent(button.dataset.pageArchive),{method:'DELETE'});await loadPages();report('Страница архивирована.');}catch(error){report(error.message);}
    }));
  };
  const loadChannels = async () => {
    const target=panel.querySelector('[data-admin-channels]');
    const result=await adminRequest('/api/admin/shop/channels');
    target.innerHTML=(result.items||[]).map(channel=>`
      <form class="admin-inline admin-channel-row" data-channel-form="${escapeHtml(channel.code)}">
        <strong>${escapeHtml(channel.code)}</strong><input name="title" aria-label="Название канала" value="${escapeHtml(channel.title)}" required>
        <label class="admin-check"><input name="is_active" type="checkbox" ${channel.is_active?'checked':''}> Активен</label>
        <button class="button button-secondary" type="submit">Сохранить</button>
      </form>`).join('');
    target.querySelectorAll('[data-channel-form]').forEach(form=>{
      const channel= (result.items||[]).find(item=>item.code===form.dataset.channelForm);
      form.dataset.settings=JSON.stringify(channel?.settings||{});
      form.addEventListener('submit',async event=>{
        event.preventDefault();
        try{await adminRequest('/api/admin/shop/channels/'+encodeURIComponent(form.dataset.channelForm),{method:'PUT',body:JSON.stringify({title:form.elements.title.value,is_active:form.elements.is_active.checked,settings:JSON.parse(form.dataset.settings||'{}')})});report('Канал продаж обновлён.');}
        catch(error){report(error.message);}
      });
    });
  };
  const loadRequests = async () => {
    const target=panel.querySelector('[data-admin-selection-requests]');
    const result=await adminRequest('/api/admin/shop/selection-requests?limit=100');
    target.innerHTML=(result.items||[]).map(item=>`
      <div class="admin-history-item"><span><strong>${escapeHtml(item.name)} · ${escapeHtml(item.phone)}</strong><small>${escapeHtml(item.appliance_model||'')} · ${escapeHtml(item.part_size||'')} · ${escapeHtml(item.message||'')}</small></span>
      <select data-selection-status="${escapeHtml(item.id)}">${['new','in_progress','completed','cancelled'].map(s=>`<option value="${s}" ${item.status===s?'selected':''}>${s}</option>`).join('')}</select>
      <button class="button button-secondary" type="button" data-selection-save="${escapeHtml(item.id)}">Сохранить</button></div>`).join('')||'<p>Заявок пока нет.</p>';
    target.querySelectorAll('[data-selection-save]').forEach(button=>button.addEventListener('click',async()=>{
      try{const id=button.dataset.selectionSave;const select=target.querySelector(`[data-selection-status="${CSS.escape(id)}"]`);await adminRequest('/api/admin/shop/selection-requests/'+encodeURIComponent(id),{method:'PATCH',body:JSON.stringify({status:select.value})});report('Статус заявки обновлён.');}
      catch(error){report(error.message);}
    }));
  };
  const loadAnalytics = async () => {
    const target=panel.querySelector('[data-admin-analytics]');
    const result=await adminRequest('/api/admin/shop/analytics');
    const t=result.totals||{};
    target.innerHTML=`<div class="admin-inline"><div><strong>${Number(t.events||0).toLocaleString('ru-RU')}</strong><small>Событий</small></div><div><strong>${Number(t.product_views||0).toLocaleString('ru-RU')}</strong><small>Просмотров товаров</small></div><div><strong>${Number(t.add_to_cart||0).toLocaleString('ru-RU')}</strong><small>Добавлений в корзину</small></div><div><strong>${Number(t.selection_requests||0).toLocaleString('ru-RU')}</strong><small>Заявок на подбор</small></div><div><strong>${Number(t.sessions||0).toLocaleString('ru-RU')}</strong><small>Сессий</small></div></div>
      <div class="admin-history-list">${(result.events||[]).map(e=>`<div class="admin-history-item"><span>${escapeHtml(e.event_type)}</span><strong>${Number(e.total).toLocaleString('ru-RU')}</strong></div>`).join('')}</div>`;
  };

  const loadAutomationSegments = async () => {
    const target=panel.querySelector('[data-automation-segments]');
    const segment=valueOf(panel,'[data-automation-segment]')||'all';
    const result=await adminRequest('/api/admin/shop/automation/segments?segment='+encodeURIComponent(segment));
    target.innerHTML=(result.items||[]).map(customer=>`
      <article class="admin-history-item"><span><strong>${escapeHtml(customer.full_name)}</strong><small>${escapeHtml(customer.phone)} · ${escapeHtml(customer.segment)} · Заказов: ${Number(customer.total_orders||0)} · LTV: ${Number(customer.total_spent||0).toLocaleString('ru-RU')} ₸</small><small>${customer.marketing_consent?'Согласие на сообщения есть':'Нет согласия'} · ${customer.phone_verified_at?'Телефон подтверждён':'Телефон не подтверждён'}</small></span></article>`).join('')||'<p>В сегменте пока нет клиентов.</p>';
  };
  const loadAutomationTasks = async () => {
    const target=panel.querySelector('[data-automation-tasks]');
    const status=valueOf(panel,'[data-automation-task-filter]')||'open';
    const result=await adminRequest('/api/admin/shop/automation/tasks?status='+encodeURIComponent(status));
    target.innerHTML=(result.items||[]).map(task=>`
      <article class="admin-history-item"><span><strong>${escapeHtml(task.title)}</strong><small>${escapeHtml(task.task_type)} · ${escapeHtml(task.customer_name||'Клиент')} · ${escapeHtml(task.phone||'Телефон не указан')}</small><small>${escapeHtml(task.description||'')} · ${new Date(task.due_at).toLocaleString('ru-RU')}</small></span>
        <div class="admin-inline"><select data-task-status="${escapeHtml(task.id)}">${['open','in_progress','done','cancelled'].map(status=>`<option value="${status}" ${task.status===status?'selected':''}>${status}</option>`).join('')}</select><button class="button button-secondary" type="button" data-task-save="${escapeHtml(task.id)}">Сохранить</button></div>
      </article>`).join('')||'<p>Задач пока нет.</p>';
    target.querySelectorAll('[data-task-save]').forEach(button=>button.addEventListener('click',async()=>{
      const id=button.dataset.taskSave;
      try{const status=target.querySelector(`[data-task-status="${CSS.escape(id)}"]`).value;await adminRequest('/api/admin/shop/automation/tasks/'+encodeURIComponent(id),{method:'PATCH',body:JSON.stringify({status})});await loadAutomationTasks();report('Задача обновлена.');}
      catch(error){report(error.message);}
    }));
  };

  const loadHistory = async () => {
    const target=panel.querySelector('[data-admin-history]');
    const filter=valueOf(panel,'[data-history-filter]');
    const result=await adminRequest('/api/admin/shop/history?limit=100'+(filter?'&entity_type='+encodeURIComponent(filter):''));
    target.innerHTML=(result.items||[]).map(item=>{
      const changes=item.after_data||item.before_data||{};
      const preview=Object.entries(changes).filter(([key])=>!['created_at','updated_at'].includes(key)).slice(0,5).map(([key,value])=>escapeHtml(key)+': '+escapeHtml(typeof value==='object'?JSON.stringify(value):value)).join(' · ');
      return `<article class="admin-history-item"><span><strong>${escapeHtml(item.entity_type)} · ${escapeHtml(item.action)}</strong><small>${escapeHtml(item.entity_id)} · ${escapeHtml(item.actor)} · ${new Date(item.created_at).toLocaleString('ru-RU')}</small><small>${preview}</small></span><details><summary>Подробнее</summary><pre>${escapeHtml(JSON.stringify({before:item.before_data,after:item.after_data},null,2))}</pre></details></article>`;
    }).join('')||'<p>Изменений пока нет.</p>';
  };

  const renderKaspiBatch = (batch) => {
    const target=panel.querySelector('[data-kaspi-batch]');
    if (!target) return;
    if (!batch) { target.innerHTML=''; return; }
    const rows=batch.rows||[];
    target.innerHTML=`
      <section class="admin-card">
        <h3>Предпросмотр пакета ${escapeHtml(batch.id)}</h3>
        <p>Статус: ${escapeHtml(batch.status)} · Строк: ${rows.length} · Создание: ${Number(batch.counts?.create||0)} · Обновление: ${Number(batch.counts?.update||0)} · Без изменений: ${Number(batch.counts?.unchanged||0)} · Ошибки: ${Number(batch.counts?.invalid||0)}</p>
        <div class="admin-history-list">${rows.map(row=>{
          const item=row.normalized_payload||{};
          return `<article class="admin-history-item"><span><strong>${escapeHtml(item.title||row.source_external_id||'Без названия')}</strong><small>${escapeHtml(row.action)} · SKU: ${escapeHtml(item.merchantSku||'нет')} · ${Number(item.price||0).toLocaleString('ru-RU')} ₸</small><small>${escapeHtml((row.errors||[]).join(', '))}</small></span></article>`;
        }).join('')}</div>
        ${batch.status==='preview'?'<button class="button button-primary" type="button" data-kaspi-approve="'+escapeHtml(batch.id)+'">Подтвердить импорт этого пакета</button>':'<p>Пакет уже обработан.</p>'}
      </section>`;
    target.querySelector('[data-kaspi-approve]')?.addEventListener('click',async()=>{
      if(!window.confirm('Импортировать товары из этого пакета в каталог? Это действие изменит базу товаров.')) return;
      try {
        const result=await adminRequest('/api/admin/shop/imports/'+encodeURIComponent(batch.id)+'/approve',{method:'POST',body:JSON.stringify({confirm:true})});
        report('Пакет обработан. Импортировано: '+Number(result.batch?.counts?.imported||0)+', обновлено: '+Number(result.batch?.counts?.updated||0)+'.');
        const refreshed=await adminRequest('/api/admin/shop/imports/'+encodeURIComponent(batch.id));
        renderKaspiBatch(refreshed.batch);
        await loadKaspiJobs();
      } catch(error) { report(error.message); }
    });
  };

  const loadKaspiBatch = async (batchId) => {
    const result=await adminRequest('/api/admin/shop/imports/'+encodeURIComponent(batchId));
    renderKaspiBatch(result.batch);
  };

  const loadKaspiJobs = async () => {
    const target=panel.querySelector('[data-kaspi-jobs]');
    const result=await adminRequest('/api/admin/shop/imports/kaspi/jobs?limit=20');
    const items=result.items||[];
    target.innerHTML=items.map(job=>{
      const canRun=['ready','waiting_rate_limit'].includes(job.status)
        && (!job.retry_at || new Date(job.retry_at).getTime()<=Date.now());
      const cursor='Страница '+Number(job.next_page||0)+', позиция '+Number(job.product_offset||0);
      const stats=job.stats||{};
      return `<article class="admin-history-item">
        <span><strong>${escapeHtml(job.id)}</strong><small>${escapeHtml(job.status)} · ${cursor} · Порция: ${Number(job.sample_limit||0)}</small>
        <small>${job.retry_at?'Повтор после: '+escapeHtml(new Date(job.retry_at).toLocaleString('ru-RU')):''} ${job.last_error?escapeHtml(job.last_error):''}</small>
        ${job.last_batch_id?'<small>Последний пакет: '+escapeHtml(job.last_batch_id)+'</small>':''}</span>
        <div class="admin-actions">
          ${canRun?'<button class="button button-secondary" type="button" data-kaspi-run="'+escapeHtml(job.id)+'">Следующий этап</button>':''}
          ${job.last_batch_id?'<button class="button button-ghost" type="button" data-kaspi-batch-open="'+escapeHtml(job.last_batch_id)+'">Предпросмотр</button>':''}
        </div>
      </article>`;
    }).join('')||'<p>Заданий пока нет.</p>';
    target.querySelectorAll('[data-kaspi-run]').forEach(button=>button.addEventListener('click',async()=>{
      button.disabled=true;
      try {
        const result=await adminRequest('/api/admin/shop/imports/kaspi/jobs/'+encodeURIComponent(button.dataset.kaspiRun)+'/run',{method:'POST',body:JSON.stringify({})});
        report(result.message||'Этап парсинга завершён. Пакет создан как предпросмотр.');
        if(result.batch) renderKaspiBatch(result.batch);
        await loadKaspiJobs();
      } catch(error) {
        report(error.message);
        await loadKaspiJobs().catch(()=>{});
      }
    }));
    target.querySelectorAll('[data-kaspi-batch-open]').forEach(button=>button.addEventListener('click',()=>loadKaspiBatch(button.dataset.kaspiBatchOpen).catch(error=>report(error.message))));
  };

  const kaspiCreateForm=panel.querySelector('[data-kaspi-job-create]');
  kaspiCreateForm?.addEventListener('submit',async event=>{
    event.preventDefault();
    const form=event.currentTarget;
    const includeDetails=form.elements.includeDetails.checked;
    const limit=Number(form.elements.limit.value);
    try {
      const result=await adminRequest('/api/admin/shop/imports/kaspi/jobs',{method:'POST',body:JSON.stringify({limit,includeDetails})});
      report('Задание создано: '+result.job.id);
      await loadKaspiJobs();
    } catch(error) { report(error.message); }
  });
  panel.querySelector('[data-kaspi-jobs-refresh]')?.addEventListener('click',()=>loadKaspiJobs().catch(error=>report(error.message)));

  const settingsForm=panel.querySelector('[data-store-settings]');
  settingsForm.addEventListener('submit',async event=>{
    event.preventDefault();
    const payload=Object.fromEntries(['company_name','phone','whatsapp','telegram','email','manager_name','address','working_hours'].map(k=>[k,settingsForm.elements[k].value]));
    payload.demo_mode=settingsForm.elements.demo_mode.checked;
    try{await adminRequest('/api/admin/shop/settings',{method:'PUT',body:JSON.stringify(payload)});report('Настройки магазина сохранены.');}
    catch(error){report(error.message);}
  });
  const pageForm=panel.querySelector('[data-page-form]');
  pageForm.addEventListener('submit',async event=>{
    event.preventDefault();
    const payload=Object.fromEntries(['title','slug','content','seo_title','seo_description','publication_status'].map(k=>[k,pageForm.elements[k].value]));
    try{const id=pageForm.elements.id.value;await adminRequest('/api/admin/shop/pages'+(id?'/'+encodeURIComponent(id):''),{method:id?'PATCH':'POST',body:JSON.stringify(payload)});pageForm.reset();pageForm.elements.id.value='';await loadPages();report('Страница сохранена.');}
    catch(error){report(error.message);}
  });
  panel.querySelector('[data-page-reset]').addEventListener('click',()=>{pageForm.reset();pageForm.elements.id.value='';});
  panel.querySelector('[data-orders-refresh]').addEventListener('click',()=>loadOrders().catch(error=>report(error.message)));
  panel.querySelector('[data-crm-search]').addEventListener('submit',event=>{event.preventDefault();loadCustomers(event.currentTarget.elements.q.value.trim()).catch(error=>report(error.message));});
  panel.querySelector('[data-orders-filter]').addEventListener('change',()=>loadOrders().catch(error=>report(error.message)));
  panel.querySelector('[data-history-refresh]').addEventListener('click',()=>loadHistory().catch(error=>report(error.message)));
  panel.querySelector('[data-history-filter]').addEventListener('change',()=>loadHistory().catch(error=>report(error.message)));
  panel.querySelector('[data-automation-refresh]')?.addEventListener('click',()=>loadAutomationSegments().catch(error=>report(error.message)));
  panel.querySelector('[data-automation-segment]')?.addEventListener('change',()=>loadAutomationSegments().catch(error=>report(error.message)));
  panel.querySelector('[data-automation-tasks-refresh]')?.addEventListener('click',()=>loadAutomationTasks().catch(error=>report(error.message)));
  panel.querySelector('[data-automation-task-filter]')?.addEventListener('change',()=>loadAutomationTasks().catch(error=>report(error.message)));


  try {
    const tasks = role === 'editor'
      ? [loadPages()]
      : role === 'manager'
        ? [loadOrders(),loadCustomers(),loadAutomationSegments(),loadAutomationTasks(),loadPages(),loadChannels(),loadRequests(),loadAnalytics(),loadHistory()]
        : [loadOrders(),loadCustomers(),loadAutomationSegments(),loadAutomationTasks(),loadSettings(),loadPages(),loadChannels(),loadRequests(),loadAnalytics(),loadHistory(),loadKaspiJobs()];
    await Promise.all(tasks);
    report(`Доступ подтверждён · роль: ${role}.`);
  } catch(error) { report(error.message); }
};
