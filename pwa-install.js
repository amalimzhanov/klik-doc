(function () {
  const standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  const ua = navigator.userAgent || '';
  const isIOS = /iPhone|iPad|iPod/i.test(ua);
  if (standalone || !(isIOS || /Android/i.test(ua))) return;
  // встроенные браузеры (Instagram, Telegram и т.п.) не умеют ставить на экран
  const inApp = /Instagram|FBAN|FBAV|Telegram|WhatsApp|TikTok|musical_ly|; wv\)/i.test(ua);

  let prompt = null;
  const box = document.createElement('div');
  box.id = 'kd-install';
  box.innerHTML = `
    <style>
      #kd-install{position:fixed;left:8px;right:8px;bottom:calc(70px + env(safe-area-inset-bottom));z-index:9990;display:none;padding:14px;border-radius:14px;background:#0f172a;color:#fff;box-shadow:0 10px 30px rgba(0,0,0,.35);font:14px/1.45 -apple-system,BlinkMacSystemFont,sans-serif}
      #kd-install p{margin:4px 0 10px;color:#cbd5e1}
      #kd-install button{min-height:44px;border:0;border-radius:10px;font-weight:700;font-size:14px;padding:8px 14px}
      @media print{#kd-install{display:none !important}}
    </style>
    <strong>Клик-Док на экран телефона</strong>
    <p id="kd-install-text"></p>
    <button type="button" id="kd-install-ok" style="background:#2563eb;color:#fff">Установить</button>
    <button type="button" id="kd-install-no" style="background:transparent;color:#94a3b8">Позже</button>`;
  document.body.appendChild(box);
  const text = box.querySelector('#kd-install-text'), ok = box.querySelector('#kd-install-ok');

  function render() {
    ok.style.display = prompt ? '' : 'none';
    text.textContent = prompt ? 'Открывается как приложение, без адресной строки.'
      : inApp ? 'Сначала откройте эту ссылку в ' + (isIOS ? 'Safari' : 'Chrome') + ': меню «⋯» → «Открыть в браузере».'
      : isIOS ? 'Нажмите «Поделиться» (квадрат со стрелкой) → «На экран „Домой“» → «Добавить».'
      : 'Откройте меню браузера (⋮) → «Установить приложение» или «Добавить на гл. экран».';
  }
  const show = () => { render(); box.style.display = 'block'; };

  let dismissed = false;
  try { dismissed = localStorage.getItem('kd_pwa_hide') === '1'; } catch {}
  const hide = () => {
    box.style.display = 'none';
    dismissed = true;
    try { localStorage.setItem('kd_pwa_hide', '1'); } catch {}
  };

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    prompt = e;
    if (dismissed) render(); else show();
  });
  window.addEventListener('appinstalled', hide);
  ok.addEventListener('click', async () => {
    const p = prompt;
    prompt = null;
    p.prompt();
    await p.userChoice;
    hide();
  });
  box.querySelector('#kd-install-no').addEventListener('click', hide);

  // кнопка в блоке «Данные», чтобы вернуть подсказку
  const bar = document.querySelector('button[onclick="hardReload()"]');
  if (bar) {
    const again = document.createElement('button');
    again.type = 'button';
    again.className = 'mini';
    again.textContent = '📲 На экран телефона';
    again.addEventListener('click', show);
    bar.after(again);
  }
  if (!dismissed) show();
})();
