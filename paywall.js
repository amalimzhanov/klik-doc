const KlikDocPaywall = (() => {
  const STORAGE_KEY = 'klikdoc_paywall_v1';
  const OFFER_VERSION = 'v1.0';

  const PLANS = {
    monthly: { id: 'monthly', title: '1 000 ₸ / мес', days: 30, amountKzt: 1000 },
    halfyear: { id: 'halfyear', title: '5 000 ₸ / полгода', days: 180, amountKzt: 5000 },
    lifetime: { id: 'lifetime', title: '10 000 ₸ / навсегда', days: null, amountKzt: 10000 },
  };

  const DEMO_CODES = {
    'KD-M-1000': 'monthly',
    'KD-6M-5000': 'halfyear',
    'KD-LIFE-10000': 'lifetime',
  };

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { demoUsed: 0, license: null };
      const parsed = JSON.parse(raw);
      return { demoUsed: Number(parsed.demoUsed) || 0, license: parsed.license || null };
    } catch {
      return { demoUsed: 0, license: null };
    }
  }

  function saveState(state) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function hasActiveLicense(state = loadState()) {
    const lic = state.license;
    if (!lic) return false;
    if (lic.plan === 'lifetime') return true;
    if (!lic.expiresAt) return false;
    return Date.now() < Number(lic.expiresAt);
  }

  function canGenerateDocument() {
    const state = loadState();
    if (hasActiveLicense(state)) return { allowed: true, mode: 'paid' };
    if (state.demoUsed < 1) return { allowed: true, mode: 'demo' };
    return { allowed: false, mode: 'locked' };
  }

  function consumeDemoIfNeeded(mode) {
    if (mode !== 'demo') return;
    const state = loadState();
    state.demoUsed = Math.max(state.demoUsed, 1);
    saveState(state);
  }

  async function verifyCode(code) {
    const normalized = String(code || '').trim().toUpperCase();
    if (!normalized) return { ok: false, error: 'Введите код доступа' };
    const planKey = DEMO_CODES[normalized];
    if (!planKey) return { ok: false, error: 'Код не найден или уже использован' };
    const plan = PLANS[planKey];
    const expiresAt = plan.days ? Date.now() + plan.days * 24 * 60 * 60 * 1000 : null;
    return {
      ok: true,
      license: { code: normalized, plan: plan.id, title: plan.title, amountKzt: plan.amountKzt, activatedAt: Date.now(), expiresAt },
    };
  }

  function recordOfferAcceptance(license) {
    const record = {
      offerVersion: OFFER_VERSION,
      acceptedAt: new Date().toISOString(),
      code: license.code,
      plan: license.plan,
      amountKzt: license.amountKzt,
      userAgent: navigator.userAgent,
    };
    localStorage.setItem('klikdoc_offer_acceptance_v1', JSON.stringify(record));
    return record;
  }

  function openPaywallModal(onUnlocked) {
    document.getElementById('kd-paywall-backdrop')?.remove();
    const backdrop = document.createElement('div');
    backdrop.id = 'kd-paywall-backdrop';
    backdrop.style.cssText =
      'position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.72);padding:16px;font-family:system-ui,-apple-system,sans-serif;';
    backdrop.innerHTML = `
      <div style="width:100%;max-width:420px;background:#101412;color:#f3f6f4;border:1px solid #24332c;border-radius:16px;padding:20px">
        <div style="font-size:12px;color:#f5a623;font-weight:700;margin-bottom:6px">ДЕМО ИСЧЕРПАНО</div>
        <h3 style="margin:0 0 8px;font-size:20px">Продолжить работу в Клик-Док</h3>
        <p style="margin:0 0 14px;font-size:13px;color:#9fb0a8">Месяц — 1 000 ₸, полгода — 5 000 ₸, навсегда — 10 000 ₸.</p>
        <label style="display:flex;gap:8px;align-items:flex-start;font-size:12px;color:#c5d2cc;margin-bottom:12px;cursor:pointer">
          <input id="kd-offer-check" type="checkbox" style="margin-top:2px" />
          <span>Принимаю условия публичной оферты (v1.0)</span>
        </label>
        <div style="display:flex;gap:8px">
          <input id="kd-code-input" type="text" placeholder="Код, например KD-M-1000" style="flex:1;padding:10px 12px;border-radius:10px;border:1px solid #2d3d35;background:#0b0e0c;color:#fff" />
          <button id="kd-code-submit" type="button" style="padding:10px 14px;border-radius:10px;border:0;background:#159A6E;color:#fff;font-weight:600;cursor:pointer">Активировать</button>
        </div>
        <div id="kd-code-error" style="min-height:18px;font-size:12px;color:#ff6b6b;margin-top:8px"></div>
        <div style="display:flex;justify-content:flex-end;margin-top:6px">
          <button id="kd-close-modal" type="button" style="background:none;border:0;color:#9fb0a8;cursor:pointer;text-decoration:underline;font-size:12px">Закрыть</button>
        </div>
      </div>`;
    document.body.appendChild(backdrop);
    const checkEl = backdrop.querySelector('#kd-offer-check');
    const inputEl = backdrop.querySelector('#kd-code-input');
    const errorEl = backdrop.querySelector('#kd-code-error');
    backdrop.querySelector('#kd-close-modal').addEventListener('click', () => backdrop.remove());
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) backdrop.remove(); });
    backdrop.querySelector('#kd-code-submit').addEventListener('click', async () => {
      errorEl.textContent = '';
      if (!checkEl.checked) { errorEl.textContent = 'Отметьте принятие оферты'; return; }
      const res = await verifyCode(inputEl.value);
      if (!res.ok) { errorEl.textContent = res.error; return; }
      recordOfferAcceptance(res.license);
      const state = loadState();
      state.license = res.license;
      saveState(state);
      backdrop.remove();
      if (typeof onUnlocked === 'function') onUnlocked(res.license);
    });
  }

  async function guardDocumentAction(runAction) {
    const check = canGenerateDocument();
    if (check.allowed) { consumeDemoIfNeeded(check.mode); return await runAction(check.mode); }
    openPaywallModal(async () => { await runAction('paid'); });
    return null;
  }

  return { canGenerateDocument, hasActiveLicense, guardDocumentAction, openPaywallModal };
})();
