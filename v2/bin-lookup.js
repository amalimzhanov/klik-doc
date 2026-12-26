// Заполнение реквизитов юрлица по БИН через свой прокси (apps-script/Lookup.gs → data.egov.kz).
// Банк, ИИК и БИК в открытых реестрах нет — они вводятся вручную.
(() => {
  // Адрес веб-приложения из apps-script/Lookup.gs. Ключ API здесь не хранится.
  const PROXY_URL = 'https://script.google.com/macros/s/AKfycbzXSauXStTalxKYtfZ-YHJU2wWXSxyaGr-wc5LxjE6HkyPAQKCT5rLsSJi_8T3YbyZk/exec';
  const TIMEOUT_MS = 8000;
  const FIELDS = {
    z: { bin: 'z_bin', name: 'z_name', addr: 'z_addr' },
    p: { bin: 'p_bin', name: 'p_name', addr: 'p_addr', signer: 'p_signer' },
  };

  // Контрольная (12-я) цифра БИН/ИИН
  function checksumOk(d) {
    const sum = (w) => w.reduce((a, k, i) => a + k * Number(d[i]), 0) % 11;
    let c = sum([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    if (c === 10) c = sum([3, 4, 5, 6, 7, 8, 9, 10, 11, 1, 2]);
    return c !== 10 && c === Number(d[11]);
  }

  const fail = (code) => Object.assign(new Error(code), { code });

  async function lookup(bin) {
    if (!PROXY_URL) throw fail('off');
    const url = PROXY_URL + '?bin=' + bin;
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
    let data;
    try {
      const res = await fetch(url, { signal: ctl.signal });
      if (res.status === 404) throw fail('notfound');
      if (!res.ok) throw fail('server');
      data = await res.json();
    } catch (e) {
      if (typeof e.code === 'string') throw e;
      throw fail(e.name === 'AbortError' ? 'timeout' : 'network');
    } finally {
      clearTimeout(timer);
    }
    if (data && data.error) throw fail('server');
    const o = data && (data.obj !== undefined ? data.obj : data);
    if (!o || data.success === false || !o.name) throw fail('notfound');
    return {
      name: o.name || '',
      address: String(o.katoAddress || o.legalAddress || o.address || '').replace(/[,;]?\s*(тел|факс)[\s\S]*$/i, '').trim(),
      director: o.fio || o.director || '',
      oked: [o.okedCode, o.okedName].filter(Boolean).join(' '),
    };
  }

  const ERRORS = {
    off: 'Автозаполнение ещё не подключено. Заполните вручную.',
    notfound: 'По этому БИН ничего не найдено. ИП по ИИН в реестре нет. Заполните вручную.',
    timeout: 'Сервис не ответил вовремя. Нажмите «Найти по БИН» ещё раз или заполните вручную.',
    server: 'Сервис проверки сейчас не работает. Заполните вручную.',
    network: 'Не удалось связаться с сервисом. Проверьте интернет или заполните вручную.',
  };

  const $ = (id) => document.getElementById(id);
  function setValue(el, value) {
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function attach(side) {
    const f = FIELDS[side];
    const input = $(f.bin);
    if (!input) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'kdv2-find';
    btn.id = 'kdv2-find-' + side;
    btn.textContent = 'Найти по БИН';
    const msg = document.createElement('div');
    msg.className = 'kdv2-msg';
    msg.id = 'kdv2-msg-' + side;
    msg.setAttribute('role', 'status');
    input.after(btn, msg);

    const filled = {}; // что подставили сами: чужие правки не затираем
    let seq = 0;
    let last = '';
    const say = (text, color) => { msg.textContent = text; msg.style.color = color || '#475569'; };

    async function run(manual) {
      const bin = input.value.replace(/\D/g, '');
      if (bin.length !== 12) {
        if (manual) say('БИН/ИИН — это ровно 12 цифр.', '#b91c1c');
        return;
      }
      if (!manual && bin === last) return;
      last = bin;
      const my = ++seq;
      const warn = checksumOk(bin) ? '' : ' Проверьте номер: контрольная цифра не сходится.';
      say('Ищу…' + warn);
      btn.disabled = true;
      try {
        const r = await lookup(bin);
        if (my !== seq || input.value.replace(/\D/g, '') !== bin) return;
        const put = (id, value) => {
          const el = id && $(id);
          if (!el || !value) return;
          if (manual || !el.value.trim() || el.value === filled[id]) { setValue(el, value); filled[id] = value; }
        };
        put(f.name, r.name);
        put(f.addr, r.address);
        put(f.signer, r.director);
        say(['Найдено: ' + r.name, r.director && 'Руководитель: ' + r.director, r.oked && 'ОКЭД: ' + r.oked,
          'Проверьте данные. Банк, ИИК и БИК введите вручную.'].filter(Boolean).join('. '), '#15803d');
      } catch (e) {
        if (my !== seq) return;
        last = '';
        say((ERRORS[e.code] || ERRORS.server) + warn, '#b91c1c');
      } finally {
        if (my === seq) btn.disabled = false;
      }
    }

    input.addEventListener('input', () => {
      if (input.value.replace(/\D/g, '').length === 12) run(false);
      else { seq++; last = ''; btn.disabled = false; say(''); }
    });
    btn.addEventListener('click', () => run(true));
  }

  attach('p');
  attach('z');
})();
