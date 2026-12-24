(function () {
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  if (isStandalone) return;

  const ua = navigator.userAgent || '';
  const isIOS = /iPhone|iPad|iPod/i.test(ua);
  const isAndroid = /Android/i.test(ua);
  if (!isIOS && !isAndroid) return;

  let deferredPrompt = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
  });

  const style = document.createElement('style');
  style.textContent = `
    #kd-pwa-btn {
      position: fixed;
      right: 12px;
      bottom: 74px;
      z-index: 9990;
      background: #1d4ed8;
      color: #fff;
      border: none;
      border-radius: 999px;
      padding: 10px 14px;
      font: 600 13px/1.2 -apple-system, BlinkMacSystemFont, sans-serif;
      box-shadow: 0 6px 18px rgba(0,0,0,0.22);
      cursor: pointer;
    }
    #kd-pwa-modal {
      position: fixed;
      inset: 0;
      z-index: 9999;
      background: rgba(15,23,42,0.55);
      display: none;
      align-items: flex-end;
      justify-content: center;
      padding: 14px;
    }
    #kd-pwa-modal.open { display: flex; }
    #kd-pwa-card {
      width: 100%;
      max-width: 420px;
      background: #fff;
      color: #0f172a;
      border-radius: 16px;
      padding: 18px;
      font: 14px/1.45 -apple-system, BlinkMacSystemFont, sans-serif;
      box-shadow: 0 12px 32px rgba(0,0,0,0.28);
    }
    #kd-pwa-card h3 { margin: 0 0 10px; font-size: 16px; }
    #kd-pwa-card ol { margin: 0 0 14px 18px; padding: 0; }
    #kd-pwa-card li { margin-bottom: 6px; }
    #kd-pwa-close {
      width: 100%;
      background: #0f172a;
      color: #fff;
      border: none;
      border-radius: 10px;
      padding: 10px;
      font-weight: 600;
    }
    @media print {
      #kd-pwa-btn, #kd-pwa-modal { display: none !important; }
    }
  `;
  document.head.appendChild(style);

  const btn = document.createElement('button');
  btn.id = 'kd-pwa-btn';
  btn.type = 'button';
  btn.textContent = '📲 На экран телефона';
  document.body.appendChild(btn);

  const modal = document.createElement('div');
  modal.id = 'kd-pwa-modal';
  modal.innerHTML = `
    <div id="kd-pwa-card">
      <h3>Быстрый доступ «Клик-Док»</h3>
      <ol>
        <li>Нажмите кнопку <b>«Поделиться»</b> (квадрат со стрелкой вверх внизу Safari).</li>
        <li>Пролистайте и выберите <b>«На экран „Домой“»</b>.</li>
        <li>Нажмите <b>«Добавить»</b> в правом верхнем углу.</li>
      </ol>
      <p style="margin:0 0 12px;color:#475569;font-size:13px;">
        После этого иконка появится на телефоне и будет открываться как приложение без адресной строки.
      </p>
      <button id="kd-pwa-close" type="button">Понятно</button>
    </div>
  `;
  document.body.appendChild(modal);

  btn.addEventListener('click', async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      await deferredPrompt.userChoice;
      deferredPrompt = null;
      return;
    }
    modal.classList.add('open');
  });

  modal.addEventListener('click', (e) => {
    if (e.target === modal || e.target.id === 'kd-pwa-close') {
      modal.classList.remove('open');
    }
  });
})();
