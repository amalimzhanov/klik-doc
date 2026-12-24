const KlikDocPaywall = (() => {
  const STORAGE_KEY = 'klikdoc_paywall_v3';
  const OFFER_VERSION = 'v1.0';
  const WHATSAPP_PHONE = '77778079437';
  const OFFER_LOG_ENDPOINT = 'https://script.google.com/macros/s/AKfycbzP3EcvzL9JuvUviKf62q4YsLws-ZGTG1MpeRAj_piV8XkEAWZrw2nHKFkiSUX2YnV4/exec';
  const KASPI_PAY_URL = 'https://pay.kaspi.kz/pay/diqevoyk';

  const PLANS = {
    monthly: { id: 'monthly', title: '2 000 ₸ / месяц', days: 30, amountKzt: 2000 },
    halfyear: { id: 'halfyear', title: '5 000 ₸ / полгода', days: 180, amountKzt: 5000 },
    lifetime: { id: 'lifetime', title: '10 000 ₸ / навсегда', days: null, amountKzt: 10000 }
  };

  function loadState() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      return {
        demo: parsed.demo || (parsed.demoUsed ? { print: 1, fix: 1 } : {}),
        license: parsed.license || null,
        selectedPlan: parsed.selectedPlan || 'halfyear'
      };
    } catch (e) {
      return { demo: {}, license: null, selectedPlan: 'halfyear' };
    }
  }

  function saveState(state) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
    catch (e) { console.warn('KlikDoc storage error:', e); }
  }

  function getUser() {
    try { return JSON.parse(localStorage.getItem('kd_leads_user_v1') || '{}'); }
    catch (e) { return {}; }
  }

  function getDeviceId() {
    let id = localStorage.getItem('klikdoc_device_id');
    if (!id) {
      id = 'kd_' + Math.random().toString(36).slice(2, 10) + '_' + Date.now().toString(36);
      localStorage.setItem('klikdoc_device_id', id);
    }
    return id;
  }

  function hasActiveLicense(state = loadState()) {
    const lic = state.license;
    if (!lic || lic.status !== 'active') return false;
    if (lic.plan === 'lifetime' && !lic.expiresAt) return true;
    if (!lic.expiresAt) return false;
    return Date.now() <= Number(lic.expiresAt);
  }

  async function refreshAccess() {
    const user = getUser();
    const params = new URLSearchParams({
      phone: user.phone || '',
      deviceId: getDeviceId(),
      t: String(Date.now())
    });

    try {
      const response = await fetch(OFFER_LOG_ENDPOINT + '?' + params.toString(), {
        method: 'GET',
        cache: 'no-store'
      });
      if (!response.ok) throw new Error('Server error');

      const data = await response.json();
      const state = loadState();

      if (data.ok && data.active && data.status === 'active') {
        state.license = {
          status: 'active',
          plan: data.plan || 'paid',
          expiresAt: data.expiresAt || null,
          checkedAt: Date.now()
        };
      } else {
        state.license = null;
      }

      saveState(state);
      return !!(data.ok && data.active);
    } catch (e) {
      console.warn('KlikDoc access check:', e);
      return hasActiveLicense();
    }
  }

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

  function buildWhatsAppUrl(planKey) {
    const plan = PLANS[planKey] || PLANS.halfyear;
    const user = getUser();
    const message = [
      'Здравствуйте!',
      'Хочу получить доступ к программе Клик-Док.',
      'Тариф: ' + plan.title,
      'Сумма: ' + plan.amountKzt.toLocaleString('ru-RU') + ' ₸',
      'Имя: ' + (user.name || ''),
      'Телефон: ' + (user.phone || ''),
      'Компания: ' + (user.company || ''),
      '',
      'Отправляю чек об оплате.',
      'Прошу проверить оплату и открыть доступ.'
    ].join('\n');

    return 'https://wa.me/' + WHATSAPP_PHONE + '?text=' + encodeURIComponent(message);
  }

  function buildPayload(action, extra = {}) {
    const user = getUser();
    return {
      action,
      phone: user.phone || '',
      email: user.email || '',
      name: user.name || '',
      company: user.company || '',
      bin: user.bin || '',
      deviceId: getDeviceId(),
      offerVersion: OFFER_VERSION,
      ...extra
    };
  }

  function sendRequest(planKey, acceptedAt) {
    const plan = PLANS[planKey];
    if (!plan) return;

    const data = buildPayload('request', {
      plan: planKey,
      amountKzt: plan.amountKzt,
      acceptedAt,
      offerVersion: OFFER_VERSION
    });

    fetch(OFFER_LOG_ENDPOINT, {
      method: 'POST',
      mode: 'no-cors',
      keepalive: true,
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(data)
    }).catch(e => console.warn('KlikDoc request error:', e));
  }

  function openPaywallModal(onUnlocked) {
    document.getElementById('kd-paywall-backdrop')?.remove();

    const state = loadState();
    let selectedPlan = state.selectedPlan || 'halfyear';

    const backdrop = document.createElement('div');
    backdrop.id = 'kd-paywall-backdrop';
    backdrop.style.cssText =
      'position:fixed;inset:0;z-index:9999;display:flex;align-items:flex-start;justify-content:center;background:rgba(0,0,0,.82);padding:14px;font-family:system-ui,-apple-system,sans-serif;overflow-y:auto;';

    backdrop.innerHTML = `
      <div style="margin:auto;width:100%;max-width:440px;background:#101412;color:#f3f6f4;border:1px solid #24332c;border-radius:16px;padding:19px;box-shadow:0 24px 60px rgba(0,0,0,.6)">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
          <span style="font-size:11px;color:#f5a623;font-weight:700;letter-spacing:.05em">ДЕМО ИСЧЕРПАНО</span>
          <button id="kd-close-modal" type="button" style="background:none;border:0;color:#9fb0a8;cursor:pointer;font-size:18px">✕</button>
        </div>

        <h3 style="margin:0 0 7px;font-size:20px">Доступ к Клик-Док</h3>

        <p style="margin:0 0 15px;font-size:13px;color:#9fb0a8;line-height:1.5">
          Выберите подходящий тариф. После оплаты отправьте чек в WhatsApp. Доступ будет открыт после проверки оплаты.
        </p>

        <div style="display:grid;gap:8px;margin-bottom:14px">
          <button type="button" data-plan="monthly" class="kd-plan-btn" style="display:flex;justify-content:space-between;align-items:center;padding:13px;border-radius:10px;background:#171d1a;border:1px solid #26332d;color:#fff;cursor:pointer;font-size:14px">
            <span>Месяц · 30 дней</span><strong>2 000 ₸</strong>
          </button>
          <button type="button" data-plan="halfyear" class="kd-plan-btn" style="display:flex;justify-content:space-between;align-items:center;padding:13px;border-radius:10px;background:#171d1a;border:1px solid #159A6E;color:#fff;cursor:pointer;font-size:14px">
            <span>Полгода · 180 дней</span><strong>5 000 ₸</strong>
          </button>
          <button type="button" data-plan="lifetime" class="kd-plan-btn" style="display:flex;justify-content:space-between;align-items:center;padding:13px;border-radius:10px;background:#171d1a;border:1px solid #f5a623;color:#fff;cursor:pointer;font-size:14px">
            <span>Навсегда</span><strong>10 000 ₸</strong>
          </button>
        </div>

        <div style="display:grid;gap:9px;margin-bottom:14px">
          <a id="kd-kaspi-link" href="${KASPI_PAY_URL}" target="_blank" rel="noopener" style="display:block;text-align:center;text-decoration:none;padding:13px;border-radius:10px;background:#f14635;color:#fff;font-weight:700;font-size:14px">
            Оплатить в Kaspi Pay
          </a>
          <a id="kd-wa-link" href="${buildWhatsAppUrl(selectedPlan)}" target="_blank" rel="noopener" style="display:block;text-align:center;text-decoration:none;padding:12px;border-radius:10px;background:#159A6E;color:#fff;font-weight:700;font-size:13px">
            Отправить чек и получить доступ в WhatsApp
          </a>
        </div>

        <label style="display:flex;gap:9px;align-items:flex-start;font-size:12px;color:#c5d2cc;margin-bottom:10px;cursor:pointer;line-height:1.45">
          <input id="kd-offer-check" type="checkbox" style="margin-top:2px;flex-shrink:0" />
          <span>Принимаю условия публичной оферты (v1.0) на оказание услуги доступа к программе Клик-Док.</span>
        </label>

        <div id="kd-pay-error" style="min-height:18px;font-size:12px;color:#ff6b6b;margin-top:5px"></div>

        <div style="font-size:11px;color:#84938b;text-align:center;line-height:1.5;margin-top:5px">
          Доступ предоставляется после проверки оплаты.
        </div>
      </div>
    `;

    document.body.appendChild(backdrop);

    const kaspiLink = backdrop.querySelector('#kd-kaspi-link');
    const waLink = backdrop.querySelector('#kd-wa-link');
    const checkEl = backdrop.querySelector('#kd-offer-check');
    const errorEl = backdrop.querySelector('#kd-pay-error');

    function syncPlanUI() {
      const plan = PLANS[selectedPlan];
      kaspiLink.href = KASPI_PAY_URL;
      kaspiLink.textContent = 'Оплатить ' + plan.amountKzt.toLocaleString('ru-RU') + ' ₸ в Kaspi Pay';
      waLink.href = buildWhatsAppUrl(selectedPlan);

      backdrop.querySelectorAll('.kd-plan-btn').forEach(btn => {
        btn.style.boxShadow = btn.dataset.plan === selectedPlan ? '0 0 0 1px #fff inset' : 'none';
      });
    }

    syncPlanUI();

    backdrop.querySelectorAll('.kd-plan-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        selectedPlan = btn.dataset.plan;
        const next = loadState();
        next.selectedPlan = selectedPlan;
        saveState(next);
        errorEl.textContent = '';
        syncPlanUI();
      });
    });

    function authorizePayment(event) {
      if (!checkEl.checked) {
        event.preventDefault();
        errorEl.textContent = 'Для продолжения необходимо принять публичную оферту v1.0.';
        return;
      }

      const acceptedAt = new Date().toISOString();

      localStorage.setItem('klikdoc_offer_acceptance_v1', JSON.stringify({
        offerVersion: OFFER_VERSION,
        acceptedAt,
        plan: selectedPlan
      }));

      sendRequest(selectedPlan, acceptedAt);
    }

    kaspiLink.addEventListener('click', authorizePayment);
    waLink.addEventListener('click', authorizePayment);

    backdrop.querySelector('#kd-close-modal').addEventListener('click', () => backdrop.remove());
    backdrop.addEventListener('click', event => {
      if (event.target === backdrop) backdrop.remove();
    });
  }

  function guardDocumentAction(runAction, kind = 'print') {
    const check = canGenerateDocument(kind);

    if (!check.allowed) {
      openPaywallModal(() => runAction('paid'));
      return false;
    }

    const result = runAction(check.mode);

    if (check.mode === 'demo' && result !== false) {
      consumeDemo(kind);
    }

    return result;
  }

  refreshAccess();

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') refreshAccess();
  });

  window.addEventListener('focus', () => refreshAccess());

  return {
    canGenerateDocument,
    hasActiveLicense,
    guardDocumentAction,
    openPaywallModal,
    refreshAccess
  };
})();


/* kd-print-fix */
(function () {
  if (!window.KlikDocPaywall) return;
  const origGuard = window.KlikDocPaywall.guardDocumentAction;
  window.KlikDocPaywall.guardDocumentAction = async function (runAction, kind) {
    try {
      if (typeof window.KlikDocPaywall.refreshAccess === "function") {
        await window.KlikDocPaywall.refreshAccess();
      }
    } catch (_) {}
    if (typeof origGuard === "function") {
      return origGuard.call(this, runAction, kind);
    }
    if (typeof runAction === "function") runAction("paid");
  };
})();
