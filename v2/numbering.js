// Автонумерация: у каждой пары «исполнитель + заказчик» своя очередь номеров.
// Номер закрепляется при печати: все формы одного акта идут под одним номером,
// новый акт (другие работы или дата) получает следующий.
(() => {
  let manual = false; // номер вписали руками: не меняем его
  el('d_num').addEventListener('input', (e) => { if (e.isTrusted) manual = true; });

  // При переходе к другому заказчику без черновика берём номер его очереди.
  const commit = commitContext;
  commitContext = function (f, opts) {
    const real = ctx.pk !== 'default' && ctx.zk !== 'default' && f.pk !== 'default' && f.zk !== 'default';
    const draft = LS.get('draft:' + pairKey(f));
    commit(f, opts);
    if (real && !draft) {
      el('d_num').value = String(getCnt(pairKey(f)).next);
      manual = false;
      persist(); renderAll();
    }
  };

  const sign = (d, rows) => JSON.stringify([d.date, d.period, d.dogNum,
    (rows || []).map((r) => [r.name, r.unit, r.qty, r.price])]);

  window.kdv2Number = function () {
    maybeCommit(true);
    const s = getState();
    if (!(s.total > 0)) return;
    const pair = pairKey(ctx), cnt = getCnt(pair);
    const now = sign(readD(), readRows());
    const of = (x) => x.snapshot && sign(x.snapshot.d, x.snapshot.rows);
    let num = el('d_num').value.trim() || String(cnt.next);
    if (!manual) {
      const same = cnt.history.find((x) => of(x) === now);
      if (same) num = same.num;
      else if (cnt.history.some((x) => x.num === num)) num = String(cnt.next);
    }
    el('d_num').value = num;
    manual = false;
    const entry = { num, date: s.d.date, period: s.d.period, dog: dogFull(s.d), total: s.total,
      savedAt: new Date().toISOString(), snapshot: { z: readZ(), d: readD(), rows: readRows() } };
    const i = cnt.history.findIndex((x) => x.num === num);
    if (i >= 0) cnt.history[i] = entry; else cnt.history.push(entry);
    const n = parseInt(num, 10);
    if (isFinite(n)) cnt.next = Math.max(cnt.next, n + 1);
    setCnt(pair, cnt);
    persist(); renderHistory(); renderAll();
  };
})();
