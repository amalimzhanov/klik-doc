const KlikDocPaywall = (() => {
  const STORAGE_KEY = 'klikdoc_paywall_v2';
  const OFFER_VERSION = 'v1.0';
  const WHATSAPP_PHONE = '77757375747'; // Замени на свой номер WhatsApp без +
  const OFFER_LOG_ENDPOINT = ''; // Опционально: URL Google Apps Script Web App

  const KASPI_LINKS = {
    monthly: 'https://pay.kaspi.kz/REPLACE_MONTHLY_2000',
    halfyear: 'https://pay.kaspi.kz/REPLACE_HALFYEAR_5000',
    lifetime: 'https://pay.kaspi.kz/REPLACE_LIFETIME_10000',
  };

  const PLANS = {
    monthly: { id: 'monthly', title: '2 000 ₸ / мес', days: 30, amountKzt: 2000, codeHint: 'KD-M-2000' },
    halfyear: { id: 'halfyear', title: '5 000 ₸ / полгода', days: 180, amountKzt: 5000, codeHint: 'KD-6M-5000' },
    lifetime: { id: 'lifetime', title: '10 000 ₸ / навсегда', days: null, amountKzt: 10000, codeHint: 'KD-LIFE-10000' },
  };

  const DEMO_CODES = {
    'KD-M-2000': 'monthly',
    'KD-6M-5000': 'halfyear',
    'KD-LIFE-10000': 'lifetime',
  };

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { demo: {}, license: null, selectedPlan: 'halfyear' };
      const parsed = JSON.parse(raw);
      return {
        demo: parsed.demo || (parsed.demoUsed ? { print: 1, fix: 1 } : {}),
        license: parsed.license || null,
        selectedPlan: parsed.selectedPlan || 'halfyear',
      };
    } catch {
      return { demo: {}, license: null, selectedPlan: 'halfyear' };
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

  // Демо: 1 печать/PDF и 1 фиксация в истории
  function canGenerateDocument(kind = 'print') {
    const state = loadState();
    if (hasActiveLicense(state)) return { allowed: true, mode: 'paid' };
    if (!state.demo[kind]) return { allowed: true, mode: 'demo' };
    return { allowed: false, mode: 'locked' };
  }

  function consumeDemo(kind) {
    const state = loadState();
    state.demo[kind] = 1;
    saveState(state);
  }

  function getDeviceId() {
    let id = localStorage.getItem('klikdoc_device_id');
    if (!id) {
      id = 'kd_' + Math.random().toString(36).slice(2, 10) + '_' + Date.now().toString(36);
      localStorage.setItem('klikdoc_device_id', id);
    }
    return id;
  }

  function buildWhatsAppUrl(planKey) {
    const plan = PLANS[planKey] || PLANS.halfyear;
    const text = `Здравствуйте! Хочу оплатить доступ к Клик-Док — тариф «${plan.title}». Пришлите, пожалуйста, реквизиты и код активации.`;
    return `https://wa.me/${WHATSAPP_PHONE}?text=${encodeURIComponent(text)}`;
  }

  async function verifyCode(code) {
    const normalized = String(code || '').trim().toUpperCase();
    if (!normalized) return { ok: false, error: 'Введите код доступа' };

    if (OFFER_LOG_ENDPOINT) {
      try {
        const resp = await fetch(OFFER_LOG_ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            action: 'verify',
            code: normalized,
            deviceId: getDeviceId(),
            offerVersion: OFFER_VERSION,
            userAgent: navigator.userAgent,
          }),
        });
        const data = await resp.json();
        if (!data || !data.ok) return { ok: false, error: (data && data.error) || 'Код не найден' };
        const planMeta = PLANS[data.license.plan] || PLANS.monthly;
        return {
          ok: true,
          license: {
            code: data.license.code,
            plan: data.license.plan,
            title: planMeta.title,
            amountKzt: data.license.amountKzt || planMeta.amountKzt,
            activatedAt: data.license.activatedAt || Date.now(),
            expiresAt: data.license.expiresAt || null,
          },
        };
      } catch {
        return { ok: false, error: 'Не удалось связаться с сервером проверки кода' };
      }
    }

    const planKey = DEMO_CODES[normalized];
    if (!planKey) {
      return { ok: false, error: 'Код не найден. Напишите в WhatsApp, чтобы получить код после оплаты.' };
    }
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
    if (OFFER_LOG_ENDPOINT) {
      try {
        fetch(OFFER_LOG_ENDPOINT, {
          method: 'POST',
          mode: 'no-cors',
          keepalive: true,
          body: JSON.stringify({ action: 'acceptance', ...record }),
        });
      } catch {}
    }
    return record;
  }

  function openPaywallModal(onUnlocked) {
    document.getElementById('kd-paywall-backdrop')?.remove();
    const state = loadState();
    let selectedPlan = state.selectedPlan || 'halfyear';

    const backdrop = document.createElement('div');
    backdrop.id = 'kd-paywall-backdrop';
    backdrop.style.cssText =
      'position:fixed;inset:0;z-index:9999;display:flex;align-items:flex-start;justify-content:center;background:rgba(0,0,0,.78);padding:14px;font-family:system-ui,-apple-system,sans-serif;overflow-y:auto;';

    backdrop.innerHTML = `
      <div style="margin:auto;width:100%;max-width:440px;background:#101412;color:#f3f6f4;border:1px solid #24332c;border-radius:16px;padding:18px;box-shadow:0 24px 60px rgba(0,0,0,.6)">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
          <span style="font-size:11px;color:#f5a623;font-weight:700;letter-spacing:.05em">ДЕМО ИСЧЕРПАНО</span>
          <button id="kd-close-modal" type="button" style="background:none;border:0;color:#9fb0a8;cursor:pointer;font-size:13px">✕</button>
        </div>
        <h3 style="margin:0 0 6px;font-size:19px;line-height:1.25">Доступ к Клик-Док</h3>
        <p style="margin:0 0 12px;font-size:12.5px;color:#9fb0a8;line-height:1.45">
          1. Выберите тариф и оплатите через Kaspi Pay.<br>
          2. Отправьте чек в WhatsApp или сразу активируйте код.
        </p>

        <div id="kd-plans" style="display:grid;gap:7px;margin-bottom:12px">
          <button type="button" data-plan="monthly" class="kd-plan-btn" style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;border-radius:10px;background:#171d1a;border:1px solid #26332d;color:#fff;cursor:pointer;font-size:13.5px">
            <span>Месяц</span><strong>2 000 ₸</strong>
          </button>
          <button type="button" data-plan="halfyear" class="kd-plan-btn" style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;border-radius:10px;background:#171d1a;border:1px solid #159A6E;color:#fff;cursor:pointer;font-size:13.5px">
            <span>Полгода <small style="color:#159A6E">• хит</small></span><strong>5 000 ₸</strong>
          </button>
          <button type="button" data-plan="lifetime" class="kd-plan-btn" style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;border-radius:10px;background:#171d1a;border:1px solid #f5a623;color:#fff;cursor:pointer;font-size:13.5px">
            <span>Навсегда</span><strong>10 000 ₸</strong>
          </button>
        </div>

        <div style="display:grid;gap:8px;margin-bottom:12px">
          <a id="kd-kaspi-link" href="${KASPI_LINKS[selectedPlan] || buildWhatsAppUrl(selectedPlan)}" target="_blank" rel="noopener"
            style="display:block;text-align:center;text-decoration:none;padding:11px 14px;border-radius:10px;background:#f14635;color:#fff;font-weight:700;font-size:14px">
            Оплатить в Kaspi Pay →
          </a>
          <a id="kd-wa-link" href="${buildWhatsAppUrl(selectedPlan)}" target="_blank" rel="noopener"
            style="display:block;text-align:center;text-decoration:none;padding:9px 12px;border-radius:10px;background:#159A6E;color:#fff;font-weight:600;font-size:13px">
            Отправить чек и получить код в WhatsApp
          </a>
        </div>

        <label style="display:flex;gap:8px;align-items:flex-start;font-size:12px;color:#c5d2cc;margin-bottom:10px;cursor:pointer">
          <input id="kd-offer-check" type="checkbox" style="margin-top:2px;flex-shrink:0" />
          <span>Принимаю условия публичной оферты (v1.0) на оказание услуги доступа к Клик-Док</span>
        </label>

        <div style="display:flex;gap:8px">
          <input id="kd-code-input" type="text" placeholder="Введите код доступа"
            style="flex:1;min-width:0;padding:10px 12px;border-radius:10px;border:1px solid #2d3d35;background:#0b0e0c;color:#fff;font-size:16px" />
          <button id="kd-code-submit" type="button"
            style="padding:10px 14px;border-radius:10px;border:0;background:#f5a623;color:#101412;font-weight:700;cursor:pointer;white-space:nowrap">
            Активировать
          </button>
        </div>
        <div id="kd-code-error" style="min-height:18px;font-size:12px;color:#ff6b6b;margin-top:8px"></div>
      </div>
    `;

    document.body.appendChild(backdrop);

    const waLink = backdrop.querySelector('#kd-wa-link');
    const kaspiLink = backdrop.querySelector('#kd-kaspi-link');
    const checkEl = backdrop.querySelector('#kd-offer-check');
    const inputEl = backdrop.querySelector('#kd-code-input');
    const errorEl = backdrop.querySelector('#kd-code-error');

    function syncPlanUI() {
      waLink.href = buildWhatsAppUrl(selectedPlan);
      if (kaspiLink) kaspiLink.href = KASPI_LINKS[selectedPlan] || buildWhatsAppUrl(selectedPlan);
      backdrop.querySelectorAll('.kd-plan-btn').forEach((btn) => {
        const active = btn.dataset.plan === selectedPlan;
        btn.style.boxShadow = active ? '0 0 0 1px #fff inset' : 'none';
      });
    }
    syncPlanUI();

    backdrop.querySelectorAll('.kd-plan-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedPlan = btn.dataset.plan;
        const next = loadState();
        next.selectedPlan = selectedPlan;
        saveState(next);
        syncPlanUI();
      });
    });

    backdrop.querySelector('#kd-close-modal').addEventListener('click', () => backdrop.remove());
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) backdrop.remove(); });

    backdrop.querySelector('#kd-code-submit').addEventListener('click', async () => {
      errorEl.textContent = '';
      if (!checkEl.checked) {
        errorEl.textContent = 'Отметьте принятие оферты перед активацией';
        return;
      }
      const res = await verifyCode(inputEl.value);
      if (!res.ok) {
        errorEl.textContent = res.error;
        return;
      }
      recordOfferAcceptance(res.license);
      const next = loadState();
      next.license = res.license;
      saveState(next);
      backdrop.remove();
      if (typeof onUnlocked === 'function') onUnlocked(res.license);
    });
  }

  function guardDocumentAction(runAction, kind = 'print') {
    const check = canGenerateDocument(kind);
    if (!check.allowed) return openPaywallModal(() => runAction('paid'));
    // без await: iPhone открывает печать только прямо из нажатия
    const result = runAction(check.mode);
    if (check.mode === 'demo' && result !== false) consumeDemo(kind);
    return result;
  }

  return { canGenerateDocument, hasActiveLicense, guardDocumentAction, openPaywallModal };
})();
