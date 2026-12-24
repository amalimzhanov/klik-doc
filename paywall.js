const KlikDocPaywall = (() => {
  const KEY = 'klikdoc_paywall_v2';
  const API = 'https://script.google.com/macros/s/AKfycbzP3EcvzL9JuvUviKf62q4YsLws-ZGTG1MpeRAj_piV8XkEAWZrw2nHKFkiSUX2YnV4/exec';
  const KASPI = 'https://pay.kaspi.kz/pay/jzalvgqf';
  const PHONE = '77757375747';
  const PLANS = {
    monthly: { name: 'Месяц', price: '2 000 ₸' },
    halfyear: { name: 'Полгода', price: '5 000 ₸' },
    lifetime: { name: 'Навсегда', price: '10 000 ₸' },
  };

  function load() {
    let s = {};
    try { s = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
    return {
      demo: s.demo || (s.demoUsed ? { print: 1, fix: 1 } : {}),
      license: s.license || null,
      selectedPlan: PLANS[s.selectedPlan] ? s.selectedPlan : 'halfyear',
    };
  }
  const save = (s) => localStorage.setItem(KEY, JSON.stringify(s));

  function user() {
    try { return JSON.parse(localStorage.getItem('kd_leads_user_v1')) || {}; } catch { return {}; }
  }
  function deviceId() {
    let id = localStorage.getItem('klikdoc_device_id');
    if (!id) {
      id = 'kd_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
      localStorage.setItem('klikdoc_device_id', id);
    }
    return id;
  }

  // Доступ действует, только если его подтвердил сервер для этого телефона
  function hasActiveLicense() {
    const l = load().license;
    return !!l && !!l.phone && l.phone === user().phone && (!l.expiresAt || Date.now() < l.expiresAt);
  }

  async function checkAccess() {
    const phone = user().phone;
    if (!phone) return { ok: false, error: 'Сначала войдите: укажите номер телефона' };
    try {
      const q = new URLSearchParams({ action: 'access', phone, deviceId: deviceId(), t: Date.now() });
      const data = await (await fetch(API + '?' + q)).json();
      if (typeof data.active !== 'boolean') throw new Error('bad answer');
      const s = load();
      s.license = data.active ? { phone, expiresAt: data.expiresAt || null } : null;
      save(s);
      return data.active ? { ok: true } : { ok: false, error: data.error || 'Оплата ещё не подтверждена' };
    } catch {
      return { ok: false, error: 'Нет связи с сервером. Попробуйте ещё раз.' };
    }
  }

  function canGenerateDocument(kind = 'print') {
    if (hasActiveLicense()) return { allowed: true, mode: 'paid' };
    if (!load().demo[kind]) return { allowed: true, mode: 'demo' };
    return { allowed: false, mode: 'locked' };
  }

  function guardDocumentAction(run, kind = 'print') {
    const check = canGenerateDocument(kind);
    if (!check.allowed) return openPaywallModal();
    // без await: iPhone открывает печать только прямо из нажатия
    const result = run(check.mode);
    if (check.mode === 'demo' && result !== false) {
      const s = load();
      s.demo[kind] = 1;
      save(s);
    }
    return result;
  }

  function openPaywallModal() {
    document.getElementById('kd-paywall-backdrop')?.remove();
    let plan = load().selectedPlan;
    const box = document.createElement('div');
    box.id = 'kd-paywall-backdrop';
    box.innerHTML = `
      <style>
        #kd-paywall-backdrop{position:fixed;inset:0;z-index:9999;display:flex;overflow-y:auto;padding:14px;background:rgba(0,0,0,.78);font-family:system-ui,-apple-system,sans-serif}
        #kd-paywall-backdrop .kd-card{margin:auto;width:100%;max-width:420px;display:grid;gap:9px;padding:18px;border-radius:16px;background:#101412;color:#f3f6f4}
        #kd-paywall-backdrop .kd-card>*{box-sizing:border-box;margin:0}
        #kd-paywall-backdrop button,#kd-paywall-backdrop a{display:flex;justify-content:center;align-items:center;min-height:44px;padding:10px 12px;border:1px solid #2d3d35;border-radius:10px;background:#171d1a;color:#fff;font-size:14px;font-weight:700;text-decoration:none;cursor:pointer}
        #kd-paywall-backdrop button[data-plan]{justify-content:space-between}
        #kd-paywall-backdrop button.kd-on{border-color:#fff}
        #kd-paywall-backdrop .kd-off{opacity:.4}
      </style>
      <div class="kd-card">
        <h3>Доступ к Клик-Док</h3>
        <p>Бесплатное демо использовано. Выберите тариф, оплатите и отправьте чек. Доступ включим после проверки оплаты.</p>
        ${Object.entries(PLANS).map(([id, p]) => `<button type="button" data-plan="${id}"><span>${p.name}</span><span>${p.price}</span></button>`).join('')}
        <label style="display:flex;gap:8px;font-size:13px"><input type="checkbox" id="kd-offer" style="width:auto;min-height:0"><span>Принимаю условия публичной оферты (v1.0)</span></label>
        <a id="kd-kaspi" target="_blank" rel="noopener" style="background:#f14635"></a>
        <a id="kd-wa" target="_blank" rel="noopener" style="background:#159A6E">Отправить чек и получить доступ в WhatsApp</a>
        <button type="button" id="kd-check">Я оплатил, проверить доступ</button>
        <p id="kd-msg" style="min-height:18px;font-size:13px;color:#f5a623"></p>
        <button type="button" id="kd-close">Закрыть</button>
      </div>`;
    document.body.appendChild(box);
    const $ = (sel) => box.querySelector(sel);
    const offer = $('#kd-offer'), kaspi = $('#kd-kaspi'), wa = $('#kd-wa'), msg = $('#kd-msg');

    function sync() {
      const p = PLANS[plan];
      box.querySelectorAll('[data-plan]').forEach((b) => b.classList.toggle('kd-on', b.dataset.plan === plan));
      kaspi.textContent = `Оплатить ${p.price} в Kaspi Pay`;
      kaspi.href = KASPI;
      const text = `Здравствуйте! Оплатил(а) Клик-Док, тариф «${p.name}» (${p.price}). Мой номер в приложении: ${user().phone || ''}. Чек прилагаю.`;
      wa.href = `https://wa.me/${PHONE}?text=${encodeURIComponent(text)}`;
      [kaspi, wa].forEach((a) => a.classList.toggle('kd-off', !offer.checked));
    }

    function request(e) {
      if (!offer.checked) {
        e.preventDefault();
        msg.textContent = 'Отметьте принятие оферты';
        return;
      }
      const u = user();
      const record = {
        action: 'request', name: u.name || '', phone: u.phone || '', company: u.company || '',
        bin: u.bin || '', email: u.email || '', device: navigator.userAgent, deviceId: deviceId(),
        plan, offerVersion: 'v1.0', acceptedAt: new Date().toISOString(),
      };
      localStorage.setItem('klikdoc_offer_acceptance_v1', JSON.stringify(record));
      fetch(API, { method: 'POST', mode: 'no-cors', keepalive: true, body: JSON.stringify(record) }).catch(() => {});
    }

    box.querySelectorAll('[data-plan]').forEach((b) => b.addEventListener('click', () => {
      plan = b.dataset.plan;
      const s = load();
      s.selectedPlan = plan;
      save(s);
      sync();
    }));
    offer.addEventListener('change', () => { msg.textContent = ''; sync(); });
    kaspi.addEventListener('click', request);
    wa.addEventListener('click', request);
    $('#kd-check').addEventListener('click', async () => {
      msg.textContent = 'Проверяем…';
      const res = await checkAccess();
      msg.textContent = res.ok ? 'Доступ открыт. Закройте окно и повторите действие.' : res.error;
    });
    $('#kd-close').addEventListener('click', () => box.remove());
    sync();
  }

  // Обновляем статус при каждом открытии приложения
  if (user().phone) checkAccess();

  return { canGenerateDocument, hasActiveLicense, guardDocumentAction, openPaywallModal, checkAccess };
})();
