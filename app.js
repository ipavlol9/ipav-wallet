'use strict';
(() => {
  /* ---------- helpers ---------- */
  const KEY = 'vi.costtracker.v1';
  const APP_VERSION = ((document.currentScript && document.currentScript.src.match(/v=(\d+)/)) || [])[1] || '?';
  const pad = n => String(n).padStart(2, '0');
  const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parseISO = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const today0 = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const weekStart = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const sum = (arr, f = x => x.amount) => arr.reduce((s, x) => s + (+f(x) || 0), 0);
  const dfmt = (d, o) => d.toLocaleDateString('en-GB', o);
  const mkey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;

  // Full amounts, e.g. 866,000 vnđ
  function VND(n) { n = Math.round(n || 0); return (n < 0 ? '−' : '') + Math.abs(n).toLocaleString('en-US') + ' vnđ'; }
  const fmtIn = n => (n || n === 0) && !isNaN(n) ? Math.round(n).toLocaleString('en-US') : '';
  // Amounts and simple math, like Excel: "80000", "80,000", "80k", "1.5tr", "1tr2", "50k+30k", "-200k",
  // "7710449-1500000+1150000", "800k*6", "3tr×5+5tr", "(1tr-200k)/2", "=8360449-273000"
  const hasMath = str => /[+\-−*×x/÷:()]/.test(String(str || '').trim().replace(/^[=\-−]/, ''));
  const prettyExpr = str => String(str || '').trim().replace(/^=/, '').replace(/\s+/g, '')
    .replace(/\*|x/gi, ' × ').replace(/\/|:/g, ' ÷ ').replace(/\+/g, ' + ').replace(/(?!^)[-−]/g, ' − ')
    .replace(/\( /g, '(').replace(/ \)/g, ')').replace(/\s+/g, ' ').trim()
    .replace(/\d+(?:[.,]\d+)*/g, n => /^\d{4,}$/.test(n) ? (+n).toLocaleString('en-US') : n);
  function parseAmount(str) {
    if (typeof str === 'number') return str;
    let s = String(str || '').toLowerCase().replace(/[\s₫]/g, '').replace(/vnđ|vnd|đ/g, '')
      .replace(/[×x]/g, '*').replace(/[÷:]/g, '/').replace(/−/g, '-');
    if (s.startsWith('=')) s = s.slice(1);
    if (!s) return NaN;
    let i = 0;
    const MULT = { k: 1e3, tr: 1e6, m: 1e6, b: 1e9, ty: 1e9, 'tỷ': 1e9 };
    const num = () => {
      const m = s.slice(i).match(/^(\d+(?:[.,]\d+)*)(tỷ|tr|ty|k|m|b)?(\d*)/);
      if (!m) throw 0;
      i += m[0].length;
      const [, n, suf, tail] = m;
      if (suf) { let v = parseFloat(n.replace(',', '.')); if (tail) v += parseFloat('0.' + tail); return v * MULT[suf]; }
      // 80.000 / 1,250,000 = thousands; 1.5 = decimal
      return /^\d{1,3}([.,]\d{3})+$/.test(n) ? +n.replace(/[.,]/g, '') : parseFloat(n.replace(',', '.'));
    };
    const factor = () => {
      if (s[i] === '-') { i++; return -factor(); }
      if (s[i] === '+') { i++; return factor(); }
      if (s[i] === '(') { i++; const v = expr(); if (s[i] !== ')') throw 0; i++; return v; }
      return num();
    };
    const term = () => { let v = factor(); while (s[i] === '*' || s[i] === '/') { const op = s[i++]; const r = factor(); v = op === '*' ? v * r : v / r; } return v; };
    const expr = () => { let v = term(); while (s[i] === '+' || s[i] === '-') { const op = s[i++]; const r = term(); v = op === '+' ? v + r : v - r; } return v; };
    try { const v = expr(); return i === s.length && isFinite(v) ? Math.round(v) : NaN; } catch (e) { return NaN; }
  }

  /* ---------- Shiba stickers ---------- */
  const STICKERS = ['s00', 's01', 's02', 's03', 's10', 's11', 's12', 's13', 's20', 's21', 's22', 's23', 's30', 's31', 's32', 's33'];
  const ICON = { account: 's03', transfer: 's32', adjust: 's13', backup: 's01', empty: 's23', goal: 's31', fundIn: 's12', fundOut: 's21', dream: 's22', journal: 's30', exportI: 's01', importI: 's03', csv: 's10' };
  const MOODS = ['s21', 's10', 's00', 's12', 's11'];
  const CAT_ICON = { an: 's02', cafe: 's12', ent: 's11', hang: 's32', pers: 's30', util: 's10', item: 's03', ex: 's13', monthly: 's21', ao: 's20', learn: 's00', travel: 's22', hosp: 's23' };
  const FUND_ICON = { wish: 's31', shiba: 's33', fund: 's00' };
  const st = (k, cls = 'st') => `<img class="${cls}" src="icons/shiba/${STICKERS.includes(k) ? k : 's00'}.png" alt="">`;
  const picker = (name, sel) => `<div class="pick" role="radiogroup" aria-label="Icon">${STICKERS.map(k => `<label><input type="radio" name="${name}" value="${k}" ${k === sel ? 'checked' : ''}><span>${st(k)}</span></label>`).join('')}</div>`;

  /* ---------- data ---------- */
  const DEF_CATS = [
    ['an', 'Ăn uống'], ['cafe', 'Cafe & Trà (sữa)'], ['ent', 'Entertain'], ['hang', 'Hangout'],
    ['pers', 'Personal'], ['util', 'Utilities'], ['item', 'Item/Tool'], ['ex', 'Exercise'],
    ['monthly', 'Monthly expenses'], ['ao', 'Áo quần'], ['learn', 'Learning'], ['travel', 'Travel'], ['hosp', 'Hospitality']
  ].map(([id, name]) => ({ id, name, icon: CAT_ICON[id], kind: 'expense' }));

  function fresh() {
    return {
      version: 2,
      settings: { name: '', mainFundId: null },
      accounts: [{ id: 'cash', name: 'Cash', initial: 0, created: Date.now() }],
      categories: DEF_CATS.map(c => ({ ...c })),
      transactions: [], funds: [], fundMoves: [], trips: [],
      months: {}, weeks: {}, dreams: [], journal: [],
      meta: { lastBackup: null, created: Date.now() }
    };
  }
  function migrate(o) {
    const d = Object.assign(fresh(), o || {});
    d.settings = Object.assign(fresh().settings, (o && o.settings) || {});
    d.meta = Object.assign(fresh().meta, (o && o.meta) || {});
    for (const k of ['accounts', 'categories', 'transactions', 'funds', 'fundMoves', 'dreams', 'journal', 'trips']) if (!Array.isArray(d[k])) d[k] = fresh()[k];
    for (const k of ['months', 'weeks']) if (!d[k] || typeof d[k] !== 'object' || Array.isArray(d[k])) d[k] = {};
    for (const c of d.categories) if (!STICKERS.includes(c.icon)) c.icon = CAT_ICON[c.id] || 's00';
    for (const f of d.funds) if (!STICKERS.includes(f.icon)) f.icon = FUND_ICON[f.id] || 's31';
    delete d.settings.weeklyBudget;
    d.version = 2;
    return d;
  }
  function load() {
    try { const raw = localStorage.getItem(KEY); return raw ? migrate(JSON.parse(raw)) : fresh(); }
    catch (e) { return fresh(); }
  }
  let D = load();
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(D)); }
    catch (e) { toast('Could not save. Is storage full?'); }
  }
  let saveTimer = null;
  const saveSoon = () => { clearTimeout(saveTimer); saveTimer = setTimeout(() => { saveTimer = null; save(); }, 400); };
  const flush = () => { if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; save(); } };

  const S = { page: null, openDays: {}, tab: 'home', actMode: 'week', weekOff: 0, monthOff: 0, dreamMode: 'dreams', lastAcc: null };

  const cat = id => D.categories.find(c => c.id === id);
  const acc = id => D.accounts.find(a => a.id === id) || { name: '(deleted)' };
  const fund = id => D.funds.find(f => f.id === id);
  const accName = id => id ? acc(id).name : 'No account';

  function accBalance(a) {
    let b = +a.initial || 0;
    for (const t of D.transactions) {
      if (t.type === 'transfer') {
        if (t.accountId === a.id) b -= t.amount;
        if (t.toAccountId === a.id) b += t.amount;
      } else if (t.accountId === a.id) {
        if (t.type === 'expense') b -= t.amount;
        else if (t.type === 'income' || t.type === 'adjust') b += t.amount;
      }
    }
    return b;
  }
  const fundBalance = f => sum(D.fundMoves.filter(m => m.fundId === f.id));
  function totals() {
    const total = sum(D.accounts, accBalance);
    const saved = sum(D.funds, fundBalance);
    return { total, saved, usable: total - saved };
  }

  function weekRange(off) { const s = addDays(weekStart(new Date()), off * 7); return [s, addDays(s, 7)]; }
  function monthRange(off) { const n = new Date(); const s = new Date(n.getFullYear(), n.getMonth() + off, 1); return [s, new Date(s.getFullYear(), s.getMonth() + 1, 1)]; }
  function txIn(s, e, type) { const a = iso(s), b = iso(e); return D.transactions.filter(t => (!type || t.type === type) && t.date >= a && t.date < b); }
  function movesIn(s, e) { const a = iso(s), b = iso(e); return D.fundMoves.filter(m => m.date >= a && m.date < b); }
  const sortTx = arr => arr.slice().sort((a, b) => b.date.localeCompare(a.date) || (b.created || 0) - (a.created || 0));
  const rangeLabel = (s, e) => `${dfmt(s, { day: 'numeric', month: 'short' })} – ${dfmt(addDays(e, -1), { day: 'numeric', month: 'short', year: 'numeric' })}`;
  function dayLabel(d) {
    const t = iso(new Date()), y = iso(addDays(new Date(), -1));
    if (d === t) return 'Today';
    if (d === y) return 'Yesterday';
    return dfmt(parseISO(d), { weekday: 'short', day: 'numeric', month: 'short' });
  }

  /* ---------- UI pieces ---------- */
  // Bars carry no numbers (full amounts don't fit); tap a bar to see its amount in the caption.
  function chart(items, line) {
    const max = Math.max(1, line || 0, ...items.map(i => i.v));
    const sel = items.findIndex(i => i.cur) >= 0 ? items.findIndex(i => i.cur) : items.length - 1;
    return `<div class="plot">${line ? `<div class="budget-line" style="bottom:${line / max * 100}%"><span>Budget ${VND(line)}</span></div>` : ''}
      ${items.map((i, n) => `<div class="col ${i.cur ? 'cur' : ''} ${n === sel ? 'sel' : ''} ${line && i.v > line ? 'over' : ''}" data-action="bar" data-cap="${esc(i.cap + ': ' + VND(i.v))}" role="button" aria-label="${esc(i.cap + ': ' + VND(i.v))}"><div class="fill" style="height:${i.v ? Math.max(3, i.v / max * 100) : 0}%"></div></div>`).join('')}
    </div><div class="xlabels">${items.map(i => `<span class="${i.cur ? 'cur' : ''}">${esc(i.l)}</span>`).join('')}</div>
    <p class="chart-cap">${esc(items[sel].cap + ': ' + VND(items[sel].v))}</p>`;
  }
  function ring(p) {
    const r = 30, c = 2 * Math.PI * r, v = Math.max(0, Math.min(1, p));
    return `<div class="ring-wrap"><svg class="ring" viewBox="0 0 72 72" aria-hidden="true"><circle cx="36" cy="36" r="${r}" class="ring-bg"/><circle cx="36" cy="36" r="${r}" class="ring-fg" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - v)}"/></svg><span class="ring-txt">${Math.round(p * 100)}%</span></div>`;
  }
  function txRow(t) {
    let icon, title, sub, amt;
    if (t.type === 'transfer') {
      icon = ICON.transfer; title = 'Transfer'; sub = `${acc(t.accountId).name} → ${acc(t.toAccountId).name}`; amt = VND(t.amount);
    } else if (t.type === 'adjust') {
      icon = ICON.adjust; title = 'Balance update'; sub = acc(t.accountId).name; amt = (t.amount >= 0 ? '+' : '') + VND(t.amount);
    } else {
      const c = cat(t.categoryId);
      icon = c ? c.icon : 's00';
      title = c ? c.name : (t.type === 'income' ? 'Income' : 'Cost');
      sub = t.accountId ? accName(t.accountId) : '';
      amt = (t.type === 'income' || t.amount < 0 ? '+' : '−') + VND(Math.abs(t.amount));
    }
    if (t.note) sub = sub ? sub + ' · ' + t.note : t.note;
    return `<button class="row" data-action="edit-tx" data-id="${t.id}"><span class="emo">${st(icon)}</span><span class="row-main"><span class="row-title" style="display:block">${esc(title)}</span><span class="row-sub" style="display:block">${esc(sub)}</span></span><span class="amt ${t.type === 'expense' && t.amount < 0 ? 'income' : t.type}">${amt}</span></button>`;
  }
  function groupList(arr) {
    const g = {};
    for (const t of sortTx(arr)) (g[t.date] = g[t.date] || []).push(t);
    return Object.entries(g).map(([d, ts]) => {
      const sp = sum(ts.filter(t => t.type === 'expense'));
      return `<div class="day"><div class="day-head"><span>${dayLabel(d)}</span><span>${sp ? '−' + VND(sp) : ''}</span></div><div class="list">${ts.map(txRow).join('')}</div></div>`;
    }).join('');
  }
  function catBreakdown(exp) {
    const total = sum(exp);
    if (!total) return `<p class="empty-txt">No costs in this period.</p>`;
    const g = {};
    for (const t of exp) g[t.categoryId] = (g[t.categoryId] || 0) + t.amount;
    return Object.entries(g).sort((a, b) => b[1] - a[1]).map(([id, v]) => {
      const c = cat(id) || { name: 'Other', icon: 's00' }, p = v / total * 100;
      return `<div class="cat-row"><span class="emo">${st(c.icon)}</span><div class="cat-main"><div class="cat-top"><span>${esc(c.name)}</span><span class="muted">${VND(v)} · ${Math.round(p)}%</span></div><div class="meter"><i style="width:${p}%"></i></div></div></div>`;
    }).join('');
  }
  function goalCard(f) {
    const bal = fundBalance(f), p = f.target ? bal / f.target : 0;
    return `<button class="card goal" data-action="edit-fund" data-id="${f.id}">${ring(p)}<div class="row-main"><p class="label">Main goal</p><h3>${st(f.icon, 'st emo-inline')}${esc(f.name)}</h3><p class="hint" style="margin:0">${VND(bal)} of ${VND(f.target)}<br>${bal >= f.target ? 'Goal reached! 🎉' : VND(f.target - bal) + ' to go'}</p></div></button>`;
  }

  /* ---------- views ---------- */
  function vHome() {
    const { total, saved, usable } = totals();
    const [ws, we] = weekRange(0);
    const spent = sum(txIn(ws, we, 'expense'));
    const [lws, lwe] = weekRange(-1);
    const lastWeek = sum(txIn(lws, lwe, 'expense'));
    const daysSoFar = Math.round((today0() - ws) / 864e5) + 1;
    const h = new Date().getHours();
    const greet = h < 11 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
    const main = fund(D.settings.mainFundId) || D.funds.find(f => f.target > 0);
    const trend = [];
    for (let i = -7; i <= 0; i++) {
      const [s, e] = weekRange(i);
      trend.push({ v: sum(txIn(s, e, 'expense')), l: `${s.getDate()}/${s.getMonth() + 1}`, cap: i === 0 ? 'This week' : `Week of ${dfmt(s, { day: 'numeric', month: 'short' })}`, cur: i === 0 });
    }
    const recent = sortTx(D.transactions).slice(0, 6);
    return `
    <header class="top"><div><p class="eyebrow">${dfmt(new Date(), { weekday: 'long', day: 'numeric', month: 'long' })}</p><h1>${greet}${D.settings.name ? ', ' + esc(D.settings.name) : ''}</h1></div>
      <button class="icon-btn" data-action="settings" aria-label="Settings">⚙︎</button></header>
    <section class="card hero">
      <p class="label">Usable money</p>
      <p class="big ${usable < 0 ? 'neg' : ''}">${VND(usable)}</p>
      <div class="split"><div><p class="label">In accounts</p><p class="mid">${VND(total)}</p></div><div><p class="label">Saved in funds</p><p class="mid">${VND(saved)}</p></div></div>
    </section>
    <section class="card">
      <div class="card-head"><h2>This week</h2><span class="muted small">${dfmt(ws, { day: 'numeric', month: 'short' })} – ${dfmt(addDays(we, -1), { day: 'numeric', month: 'short' })}</span></div>
      <p class="big2">${VND(spent)}</p>
      <p class="hint" style="margin-top:0">About ${VND(spent / daysSoFar)} a day so far · Last week ${VND(lastWeek)}</p>
      ${chart(trend, 0)}
    </section>
    ${travelCard()}
    ${main ? goalCard(main) : `<button class="card empty" data-action="new-fund">${st(ICON.goal)}Create your first savings goal</button>`}
    <section class="card">
      <div class="card-head"><h2>Recent</h2>${recent.length ? `<button class="link" data-action="tab" data-tab="activity">See all</button>` : ''}</div>
      ${recent.length ? `<div class="list">${recent.map(txRow).join('')}</div>` : `<p class="empty-txt">No entries yet. Tap ＋ to add your first cost.</p>`}
    </section>`;
  }

  function vActivity() {
    const week = S.actMode === 'week';
    const off = week ? S.weekOff : S.monthOff;
    const [s, e] = week ? weekRange(off) : monthRange(off);
    const [ps, pe] = week ? weekRange(off - 1) : monthRange(off - 1);
    const all = txIn(s, e);
    const exp = all.filter(t => t.type === 'expense');
    const spent = sum(exp);
    const savedIn = sum(movesIn(s, e));
    const prev = sum(txIn(ps, pe, 'expense'));
    const t0 = today0();
    const daysSoFar = t0 >= e ? Math.round((e - s) / 864e5) : t0 < s ? 0 : Math.round((t0 - s) / 864e5) + 1;

    let title, sub, bars;
    if (week) {
      title = off === 0 ? 'This week' : off === -1 ? 'Last week' : `Week of ${dfmt(s, { day: 'numeric', month: 'short' })}`;
      sub = rangeLabel(s, e);
      bars = [];
      const t = iso(new Date());
      for (let i = 0; i < 7; i++) {
        const d = addDays(s, i);
        bars.push({ v: sum(exp.filter(x => x.date === iso(d))), l: dfmt(d, { weekday: 'narrow' }), cap: dfmt(d, { weekday: 'long', day: 'numeric', month: 'short' }), cur: iso(d) === t });
      }
    } else {
      title = dfmt(s, { month: 'long', year: 'numeric' });
      sub = off === 0 ? 'This month' : off === -1 ? 'Last month' : '';
      bars = [];
      const cw = iso(weekStart(new Date()));
      for (let w = weekStart(s); w < e; w = addDays(w, 7)) {
        const a = w < s ? s : w, b = addDays(w, 7) > e ? e : addDays(w, 7);
        const lbl = `${a.getDate()}–${addDays(b, -1).getDate()}`;
        bars.push({ v: sum(exp.filter(x => x.date >= iso(a) && x.date < iso(b))), l: lbl, cap: `${lbl} ${dfmt(a, { month: 'short' })}`, cur: iso(w) === cw });
      }
    }
    let delta = '';
    if (prev && (spent || off < 0)) {
      const ch = (spent - prev) / prev * 100;
      delta = `<span class="delta ${ch > 0 ? 'up' : 'down'}">${ch > 0 ? '↑' : '↓'} ${Math.abs(Math.round(ch))}% vs ${week ? 'previous week' : 'previous month'} (${VND(prev)})</span>`;
    }

    let notes;
    if (week) {
      const k = iso(s);
      const r = D.weeks[k] || {};
      notes = `<section class="card"><div class="card-head"><h2>Week note</h2></div>
        <textarea data-bind="weeks|${k}|note" placeholder="How did this week go? Anything to remember?">${esc(r.note)}</textarea></section>`;
    } else {
      const k = mkey(s);
      const r = D.months[k] || {};
      notes = `<section class="card"><div class="card-head"><h2>Month record</h2><span class="muted small">${esc(dfmt(s, { month: 'short', year: 'numeric' }))}</span></div>
        <div class="moods" role="group" aria-label="Mood">${MOODS.map((m, i) => `<button class="mood ${r.mood === i + 1 ? 'on' : ''}" data-action="mood" data-key="${k}" data-val="${i + 1}" aria-label="Mood ${i + 1} of 5">${st(m)}</button>`).join('')}</div>
        <label class="note-label" for="hl-${k}">Highlights</label>
        <input id="hl-${k}" data-bind="months|${k}|highlights" value="${esc(r.highlights)}" placeholder="Trips, events, big buys…">
        <label class="note-label" for="nt-${k}">Notes</label>
        <textarea id="nt-${k}" data-bind="months|${k}|note" placeholder="What happened this month? Lessons, wins, plans…">${esc(r.note)}</textarea></section>`;
    }

    let history = '';
    if (!week) {
      const recs = [];
      for (let i = 0; i > -24; i--) {
        const [a, b] = monthRange(i);
        const k = mkey(a), r = D.months[k] || {};
        const sp = sum(txIn(a, b, 'expense')), sv = sum(movesIn(a, b));
        if (i === 0 || sp || sv || r.note || r.highlights || r.mood) recs.push({ i, a, r, sp, sv });
      }
      history = `<div class="section-title"><h2>All months</h2></div><section class="card"><div class="list">${recs.map(x => `
        <button class="row" data-action="goto-month" data-off="${x.i}"><span class="emo">${st(x.r.mood ? MOODS[x.r.mood - 1] : 's01')}</span>
        <span class="row-main"><span class="row-title" style="display:block">${dfmt(x.a, { month: 'long', year: 'numeric' })}</span><span class="row-sub" style="display:block">${esc(x.r.highlights || (x.r.note || '').slice(0, 60) || 'No notes yet')}</span>
        <span class="row-sub" style="display:block">Spent ${VND(x.sp)}${x.sv ? ` · Saved ${VND(x.sv)}` : ''}</span></span></button>`).join('')}</div></section>`;
    }

    return `
    <header class="top"><div><p class="eyebrow">Activity</p><h1>${week ? 'Weekly' : 'Monthly'}</h1></div></header>
    <div class="seg"><button class="${week ? 'on' : ''}" data-action="mode" data-mode="week">Week</button><button class="${!week ? 'on' : ''}" data-action="mode" data-mode="month">Month</button></div>
    <div class="period">
      <button class="nav" data-action="prev" aria-label="Previous">‹</button>
      <button class="period-title" data-action="today"><h2>${esc(title)}</h2><p>${esc(sub)}</p></button>
      <button class="nav" data-action="next" aria-label="Next" ${off >= 0 ? 'disabled' : ''}>›</button>
    </div>
    <section class="card">
      <div class="stats">
        <div class="stat"><p class="label">Spent</p><p class="v">${VND(spent)}</p></div>
        <div class="stat"><p class="label">Daily average</p><p class="v">${VND(daysSoFar ? spent / daysSoFar : 0)}</p></div>
        <div class="stat"><p class="label">Saved into funds</p><p class="v">${VND(savedIn)}</p></div>
      </div>
      ${delta}
      ${chart(bars, 0)}
    </section>
    <section class="card"><div class="card-head"><h2>By category</h2></div>${catBreakdown(exp)}</section>
    ${notes}
    <div class="section-title"><h2>Entries</h2><span class="muted small">${all.length}</span></div>
    ${all.length ? `<section class="card">${groupList(all)}</section>` : `<p class="empty-txt" style="margin:0 2px 14px">Nothing recorded in this ${week ? 'week' : 'month'}.</p>`}
    ${history}`;
  }

  function vMoney() {
    const { total, saved, usable } = totals();
    const funds = D.funds.slice().sort((a, b) => (b.id === D.settings.mainFundId) - (a.id === D.settings.mainFundId));
    return `
    <header class="top"><div><p class="eyebrow">Accounts & savings</p><h1>Money</h1></div></header>
    <section class="card">
      <div class="stats">
        <div class="stat"><p class="label">In accounts</p><p class="v">${VND(total)}</p></div>
        <div class="stat"><p class="label">Saved in funds</p><p class="v">${VND(saved)}</p></div>
        <div class="stat"><p class="label">Usable</p><p class="v ${usable < 0 ? 'neg' : 'pos'}">${VND(usable)}</p></div>
      </div>
    </section>
    <div class="section-title"><h2>Accounts</h2><div class="btns"><button class="btn sm" data-action="transfer">⇄ Transfer</button><button class="btn sm" data-action="new-acc">＋ Add</button></div></div>
    <button class="btn primary" style="width:100%;margin-bottom:12px" data-action="edit-balances">${st(ICON.adjust)}Edit balances</button>
    <section class="card"><div class="list" data-sortable="accounts">${D.accounts.map(a => { const b = accBalance(a), f = liveFormula(a); return `
      <div class="row sort-item" data-sort-id="${a.id}"><button class="row-btn" data-action="edit-acc" data-id="${a.id}"><span class="emo">${st(ICON.account)}</span><span class="row-main"><span class="row-title" style="display:block">${esc(a.name)}</span>${f ? `<span class="row-sub" style="display:block">= ${esc(f)}</span>` : ''}</span><span class="amt ${b < 0 ? 'neg' : ''}">${VND(b)}</span></button><span class="drag" data-drag role="button" tabindex="0" aria-label="Hold and drag to move ${esc(a.name)}. Arrow keys also move it.">≡</span></div>`; }).join('') || '<p class="empty-txt">No accounts yet.</p>'}</div></section>
    ${D.accounts.length > 1 ? '<p class="fine" style="margin-top:-6px">Hold ≡ and drag to change the order.</p>' : ''}
    <div class="section-title"><h2>Savings funds</h2><button class="btn sm primary" data-action="new-fund">＋ New fund</button></div>
    ${funds.map(f => { const b = fundBalance(f), p = f.target ? Math.min(100, b / f.target * 100) : 0; return `
      <section class="card">
        <button class="fund-top" data-action="edit-fund" data-id="${f.id}" style="width:100%;text-align:left">
          <span class="emo">${st(f.icon)}</span>
          <span class="row-main"><span class="row-title" style="display:block">${esc(f.name)}${f.id === D.settings.mainFundId ? ' <span class="tag">Main</span>' : ''}</span><span class="fund-amt" style="display:block">${VND(b)}</span><span class="row-sub" style="display:block">${f.target ? `${Math.round(b / f.target * 100)}% of ${VND(f.target)}` : 'No target set'}</span></span>
        </button>
        ${f.target ? `<div class="meter lg"><i style="width:${p}%"></i></div>` : ''}
        <div class="fund-actions"><button class="btn sm primary" data-action="fund-in" data-id="${f.id}">＋ Put in</button><button class="btn sm" data-action="fund-out" data-id="${f.id}">− Take out</button></div>
      </section>`; }).join('') || `<button class="card empty" data-action="new-fund">${st(ICON.goal)}Create a savings fund</button>`}
    <p class="fine">Funds set aside money that stays in your accounts. “Usable” is what's left after the funds.</p>`;
  }

  function vDreams() {
    const m = S.dreamMode;
    const seg = `<div class="seg">${[['dreams', 'Dreams'], ['wish', 'Wishlist'], ['journal', 'Journal']].map(([k, l]) => `<button class="${m === k ? 'on' : ''}" data-action="dmode" data-mode="${k}">${l}</button>`).join('')}</div>`;
    let body = '';
    if (m === 'dreams' || m === 'wish') {
      const kind = m === 'dreams' ? 'dream' : 'wish';
      const items = D.dreams.filter(d => d.kind === kind).sort((a, b) => (a.done - b.done) || (a.created || 0) - (b.created || 0));
      const done = items.filter(d => d.done).length;
      const progress = d => {
        const f = fund(d.fundId);
        if (!f) return '';
        const b = fundBalance(f), goal = d.cost || f.target;
        return goal ? `<div class="meter"><i style="width:${Math.min(100, b / goal * 100)}%"></i></div><p class="hint" style="margin-top:6px">${st(f.icon)} ${esc(f.name)}: ${VND(b)} of ${VND(goal)}</p>` : '';
      };
      if (kind === 'dream') {
        body = items.map(d => `
          <section class="card dream ${d.done ? 'done' : ''}">
            <div class="dream-top"><span>${d.tag ? `<span class="tag">${esc(d.tag)}</span>` : ''}</span><button class="check ${d.done ? 'on' : ''}" data-action="toggle-done" data-id="${d.id}" aria-label="Mark done">✓</button></div>
            <button class="dream-body" data-action="edit-dream" data-id="${d.id}"><h3>${esc(d.title)}</h3>${d.plan ? `<p>${esc(d.plan)}</p>` : ''}${d.cost ? `<p style="margin-top:6px">Est. ${VND(d.cost)}${d.when ? ' · ' + esc(d.when) : ''}</p>` : d.when ? `<p style="margin-top:6px">${esc(d.when)}</p>` : ''}${progress(d)}</button>
          </section>`).join('');
      } else {
        body = items.length ? `<section class="card"><div class="list">${items.map(d => `
          <div class="row ${d.done ? 'done' : ''}"><button class="check ${d.done ? 'on' : ''}" data-action="toggle-done" data-id="${d.id}" aria-label="Mark done">✓</button>
          <button class="row-main" data-action="edit-dream" data-id="${d.id}" style="text-align:left"><span class="row-title wrap" style="display:block">${esc(d.title)}</span>${d.tag || d.cost ? `<span class="row-sub" style="display:block">${esc([d.tag, d.cost ? 'Est. ' + VND(d.cost) : ''].filter(Boolean).join(' · '))}</span>` : ''}</button></div>`).join('')}</div></section>` : '';
      }
      if (!items.length) body = `<button class="card empty" data-action="new-dream" data-kind="${kind}">${st(kind === 'dream' ? ICON.dream : ICON.goal)}${kind === 'dream' ? 'Write down your first dream' : 'Add places to go and things to do'}</button>`;
      body = `<div class="section-title"><span class="muted small">${items.length ? `${done} of ${items.length} done` : ''}</span><button class="btn sm primary" data-action="new-dream" data-kind="${kind}">＋ Add</button></div>` + body;
    } else {
      const items = D.journal.slice().sort((a, b) => b.date.localeCompare(a.date) || (b.created || 0) - (a.created || 0));
      body = `<div class="section-title"><span class="muted small">${items.length} entr${items.length === 1 ? 'y' : 'ies'}</span><button class="btn sm primary" data-action="new-journal">＋ New entry</button></div>` +
        (items.map(j => `<button class="card journal" data-action="edit-journal" data-id="${j.id}"><span class="j-date">${dfmt(parseISO(j.date), { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' })}</span>${j.title ? `<h3 style="margin-top:4px">${esc(j.title)}</h3>` : ''}<p>${esc(j.text)}</p></button>`).join('') || `<button class="card empty" data-action="new-journal">${st(ICON.journal)}Notes, wishes and thoughts go here</button>`);
    }
    return `<header class="top"><div><p class="eyebrow">Dreams & notes</p><h1>${m === 'dreams' ? 'Dreams' : m === 'wish' ? 'Wishlist' : 'Journal'}</h1></div></header>${seg}${body}`;
  }

  const view = document.getElementById('view');
  function render() {
    const trip = S.page && S.page !== 'trips' ? D.trips.find(t => t.id === S.page) : null;
    if (S.page && S.page !== 'trips' && !trip) S.page = 'trips';
    view.innerHTML = S.page === 'trips' ? vTrips() : trip ? vTrip(trip) : ({ home: vHome, activity: vActivity, money: vMoney, dreams: vDreams })[S.tab]();
    document.querySelectorAll('.tabbar [data-tab]').forEach(b => {
      b.classList.toggle('on', b.dataset.tab === S.tab);
      if (b.dataset.tab === S.tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
  }

  /* ---------- sheets ---------- */
  const sheetRoot = document.getElementById('sheet-root');
  let sheetClosing = false; // a second tap while the sheet slides away must not save twice
  function openSheet(title, body, mount) {
    sheetClosing = false;
    sheetRoot.innerHTML = `<div class="backdrop" data-action="close-sheet"></div><div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="grabber"></div><div class="sheet-head"><h2>${esc(title)}</h2><button class="icon-btn" data-action="close-sheet" aria-label="Close">✕</button></div><div class="sheet-body">${body}</div></div>`;
    document.body.classList.add('locked');
    requestAnimationFrame(() => requestAnimationFrame(() => sheetRoot.classList.add('open')));
    if (mount) mount(sheetRoot.querySelector('.sheet-body'));
    // Add/Save lives in the pinned title bar, so it is reachable without scrolling. It presses the form's own (hidden) button.
    const submit = sheetRoot.querySelector('.sheet-body button[type=submit]');
    if (submit) {
      const head = sheetRoot.querySelector('.sheet-head');
      head.classList.add('has-submit');
      head.prepend(head.querySelector('.icon-btn'));
      head.insertAdjacentHTML('beforeend', `<button class="btn primary head-submit" data-action="submit-sheet">${esc(submit.textContent)}</button>`);
    }
  }
  function closeSheet() {
    sheetClosing = true;
    sheetRoot.classList.remove('open');
    document.body.classList.remove('locked');
    setTimeout(() => { if (sheetClosing) sheetRoot.innerHTML = ''; }, 280);
    render();
  }
  const accOptions = (sel, none) => (none ? `<option value="" ${!sel ? 'selected' : ''}>No account (doesn't change balances)</option>` : '') + D.accounts.map(a => `<option value="${a.id}" ${a.id === sel ? 'selected' : ''}>${esc(a.name)} · ${VND(accBalance(a))}</option>`).join('');
  const amountHint = (inp, hint, def) => inp.addEventListener('input', () => { const v = parseAmount(inp.value); hint.textContent = inp.value && !isNaN(v) ? VND(v) : (inp.value ? 'Not a valid amount' : def); });
  const KEYS = ['+', '−', '×', '÷', '(', ')', '000'];
  const keybar = () => `<div class="keybar" role="group" aria-label="Math keys">${KEYS.map(k => `<button type="button" data-key="${k}" tabindex="-1" aria-label="${{ '+': 'plus', '−': 'minus', '×': 'times', '÷': 'divide', '(': 'open bracket', ')': 'close bracket', '000': 'three zeros' }[k]}">${k}</button>`).join('')}</div>`;
  // live "= result" under an amount field that may hold a formula
  const calcHint = (inp, hint, def, onlyMath) => {
    const upd = () => { const v = parseAmount(inp.value); hint.textContent = !inp.value.trim() ? def : isNaN(v) ? 'Not a valid amount' : hasMath(inp.value) ? '= ' + VND(v) : onlyMath || fmtIn(v) === inp.value.trim() ? '' : VND(v); };
    inp.addEventListener('input', upd); upd();
  };
  // set an account to a typed balance (number or formula); keeps the formula so it can be shown later
  function setBalance(a, raw, note) {
    const v = raw.trim() ? parseAmount(raw) : 0;
    if (isNaN(v)) return null;
    const changed = addAdjust(a.id, v - accBalance(a), [note, hasMath(raw) ? '= ' + prettyExpr(raw) : ''].filter(Boolean).join(' · '));
    if (hasMath(raw)) a.formula = { expr: prettyExpr(raw), value: v }; else if (changed || (a.formula && a.formula.value !== v)) delete a.formula;
    return changed;
  }
  // a saved formula is shown only while the balance still equals its result
  const liveFormula = a => a.formula && a.formula.value === accBalance(a) ? a.formula.expr : '';
  const delBtn = isNew => !isNew ? `<button type="button" class="btn danger" data-del>Delete</button>` : '';

  function txSheet(t, type) {
    if (!D.accounts.length) { toast('Add an account first'); return; }
    if (t && t.type === 'adjust') return adjustSheet(t);
    const isNew = !t;
    const d = t ? { ...t } : {
      type: type || 'expense', amount: NaN, date: iso(new Date()), categoryId: null,
      accountId: D.accounts.some(a => a.id === S.lastAcc) ? S.lastAcc : D.accounts[0].id, toAccountId: '', note: ''
    };
    // Income is not entered by hand (update balances instead); only old income entries can still be edited.
    const types = [['expense', 'Cost'], ['transfer', 'Transfer']].concat(d.type === 'income' ? [['income', 'Income']] : []);
    openSheet(isNew ? 'New entry' : 'Edit entry', '', draw);
    function draw(body) {
      const kind = d.type === 'income' ? 'income' : 'expense';
      const cats = D.categories.filter(c => c.kind === kind && (!c.hidden || c.id === d.categoryId));
      const def = '';
      body.innerHTML = `<form class="form" novalidate>
        <div class="seg">${types.map(([v, l]) => `<label><input type="radio" name="type" value="${v}" ${d.type === v ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>
        <div class="amount-box ${d.type}"><input name="amount" data-calc inputmode="decimal" autocomplete="off" placeholder="0" aria-label="Amount" value="${fmtIn(d.amount)}"><span class="cur">vnđ</span></div>
        <p class="hint center calc-hint" style="margin-top:0"></p>
        ${d.type !== 'transfer' ? `<div class="cat-grid" role="radiogroup" aria-label="Category">${cats.map(c => `<label class="chip"><input type="radio" name="categoryId" value="${c.id}" ${d.categoryId === c.id ? 'checked' : ''}><span>${st(c.icon)}${esc(c.name)}</span></label>`).join('')}</div>` : '<div style="height:14px"></div>'}
        <div class="fields">
          <label class="field"><span>${d.type === 'income' ? 'Into account' : 'From account'}</span><select name="accountId">${accOptions(d.accountId, d.type !== 'transfer')}</select></label>
          ${d.type === 'transfer' ? `<label class="field"><span>To account</span><select name="toAccountId"><option value="">Choose…</option>${accOptions(d.toAccountId)}</select></label>` : ''}
          <label class="field"><span>Date</span><input type="date" name="date" value="${d.date}"></label>
          <label class="field"><span>Note</span><input name="note" value="${esc(d.note)}" placeholder="Optional" maxlength="160"></label>
        </div>
        <div class="actions">${delBtn(isNew)}<button class="btn primary" type="submit">${isNew ? 'Add' : 'Save'}</button></div>
      </form>`;
      const f = body.querySelector('form');
      const amt = f.elements.amount;
      calcHint(amt, amt.parentElement.nextElementSibling, def);
      const read = () => {
        const fd = new FormData(f);
        d.amount = parseAmount(fd.get('amount'));
        d.categoryId = fd.get('categoryId') || d.categoryId;
        d.accountId = fd.get('accountId') ?? d.accountId;
        d.toAccountId = fd.get('toAccountId') ?? d.toAccountId;
        d.date = fd.get('date') || d.date;
        d.note = (fd.get('note') || '').trim();
      };
      f.querySelectorAll('input[name=type]').forEach(r => r.addEventListener('change', () => { read(); d.type = r.value; draw(body); }));
      f.addEventListener('submit', ev => {
        ev.preventDefault(); read();
        if (isNaN(d.amount) || !d.amount || (d.type !== 'expense' && d.amount < 0)) return toast('Enter an amount');
        if (d.type !== 'transfer') {
          const c = cat(d.categoryId);
          if (!c || c.kind !== (d.type === 'income' ? 'income' : 'expense')) return toast('Pick a category');
          d.toAccountId = '';
        } else {
          if (!d.accountId) return toast('Pick the “from” account');
          if (!d.toAccountId || d.toAccountId === d.accountId) return toast('Pick a different “to” account');
          d.categoryId = null;
        }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date)) return toast('Pick a date');
        if (isNew) { d.id = uid(); d.created = Date.now(); D.transactions.push(d); }
        else Object.assign(D.transactions.find(x => x.id === d.id), d);
        S.lastAcc = d.accountId;
        save(); closeSheet(); toast(isNew ? 'Added' : 'Saved');
      });
      const del = f.querySelector('[data-del]');
      if (del) del.addEventListener('click', () => {
        if (!confirm('Delete this entry?')) return;
        D.transactions = D.transactions.filter(x => x.id !== d.id);
        save(); closeSheet(); toast('Deleted');
      });
      if (isNew && d.type !== 'transfer' && isNaN(d.amount)) setTimeout(() => amt.focus(), 60);
    }
  }

  function addAdjust(accountId, diff, note) {
    if (!diff) return false;
    D.transactions.push({ id: uid(), type: 'adjust', amount: diff, date: iso(new Date()), accountId, toAccountId: '', categoryId: null, note: note || '', created: Date.now() });
    return true;
  }
  function adjustSheet(t) {
    openSheet('Balance update', `<div class="fields">
      <div class="row" style="border:0"><span class="emo">${st(ICON.adjust)}</span><span class="row-main"><span class="row-title" style="display:block">${esc(acc(t.accountId).name)}</span><span class="row-sub" style="display:block">${dayLabel(t.date)}${t.note ? ' · ' + esc(t.note) : ''}</span></span><span class="amt">${t.amount >= 0 ? '+' : ''}${VND(t.amount)}</span></div>
      <p class="hint">Recorded when the balance was edited. Deleting it puts the account back to its earlier balance.</p></div>
      <div class="actions"><button type="button" class="btn danger" data-del>Delete</button><button type="button" class="btn" data-action="close-sheet">Close</button></div>`, body => {
      body.querySelector('[data-del]').addEventListener('click', () => {
        if (!confirm('Delete this balance update?')) return;
        D.transactions = D.transactions.filter(x => x.id !== t.id);
        save(); closeSheet(); toast('Deleted');
      });
    });
  }
  function balancesSheet() {
    if (!D.accounts.length) { toast('Add an account first'); return; }
    openSheet('Edit balances', `<form class="form" novalidate>
      <p class="hint" style="margin:0 2px 14px">Type what each account has now. You can type a formula like Excel, e.g. <b>7710449 − 1500000 + 1150000</b> or <b>800k × 6</b>. The difference is saved as a balance update.</p>
      ${D.accounts.map(a => { const f = liveFormula(a); return `<div class="bal-row"><span class="emo">${st(ICON.account)}</span><div class="field"><span>${esc(a.name)} · now ${VND(accBalance(a))}</span><input name="${a.id}" data-calc inputmode="decimal" autocomplete="off" value="${esc(f || fmtIn(accBalance(a)))}" aria-label="${esc(a.name)} balance"><p class="hint calc-hint" style="margin:4px 2px 0"></p></div></div>`; }).join('')}
      <label class="field"><span>Note (optional)</span><input name="__note" placeholder="e.g. Salary, bank interest" maxlength="160"></label>
      <div class="actions"><button class="btn primary" type="submit">Save</button></div>
    </form>`, body => {
      const form = body.querySelector('form');
      body.querySelectorAll('[data-calc]').forEach(inp => calcHint(inp, inp.nextElementSibling, '', true));
      form.addEventListener('submit', ev => {
        ev.preventDefault();
        const note = form.elements.__note.value.trim();
        for (const a of D.accounts) if (isNaN(form.elements[a.id].value.trim() ? parseAmount(form.elements[a.id].value) : 0)) return toast(`${a.name}: not a valid amount`);
        let n = 0;
        for (const a of D.accounts) {
          const raw = form.elements[a.id].value;
          if (!hasMath(raw) && liveFormula(a) && parseAmount(raw) === accBalance(a)) continue;
          if (hasMath(raw) && liveFormula(a) === prettyExpr(raw)) continue;
          if (setBalance(a, raw, note)) n++;
        }
        save(); closeSheet(); toast(n ? `Updated ${n} account${n > 1 ? 's' : ''}` : 'Saved');
      });
    });
  }

  function moveSheet(f, sign) {
    const bal = fundBalance(f);
    const def = sign > 0 ? `Usable now: ${VND(totals().usable)}` : `In this fund: ${VND(bal)}`;
    openSheet(`${sign > 0 ? 'Put into' : 'Take out of'} ${f.name}`, `<form class="form" novalidate>
      <div class="amount-box"><input name="amount" inputmode="decimal" autocomplete="off" placeholder="0" aria-label="Amount"><span class="cur">vnđ</span></div>
      <p class="hint center" style="margin-top:0">${def}</p>
      <div class="fields" style="margin-top:14px">
        <label class="field"><span>Date</span><input type="date" name="date" value="${iso(new Date())}"></label>
        <label class="field"><span>Note</span><input name="note" placeholder="Optional" maxlength="160"></label>
      </div>
      <div class="actions"><button class="btn primary" type="submit">${sign > 0 ? 'Put in' : 'Take out'}</button></div></form>`, body => {
      const form = body.querySelector('form'), amt = form.elements.amount;
      amountHint(amt, amt.parentElement.nextElementSibling, def);
      setTimeout(() => amt.focus(), 60);
      form.addEventListener('submit', ev => {
        ev.preventDefault();
        const a = parseAmount(amt.value);
        if (!(a > 0)) return toast('Enter an amount');
        if (sign < 0 && a > bal) return toast(`Only ${VND(bal)} in this fund`);
        if (sign > 0 && a > totals().usable && !confirm(`That's more than your usable money (${VND(totals().usable)}). Continue?`)) return;
        D.fundMoves.push({ id: uid(), fundId: f.id, amount: sign * a, date: form.elements.date.value || iso(new Date()), note: form.elements.note.value.trim(), created: Date.now() });
        save(); closeSheet(); toast(sign > 0 ? 'Saved into fund' : 'Taken out');
      });
    });
  }

  function fundSheet(f) {
    const isNew = !f;
    const d = f ? { ...f } : { name: '', icon: 's31', target: 0, note: '' };
    const moves = isNew ? [] : D.fundMoves.filter(m => m.fundId === f.id).sort((a, b) => b.date.localeCompare(a.date) || (b.created || 0) - (a.created || 0));
    openSheet(isNew ? 'New savings fund' : 'Edit fund', `<form class="form" novalidate>
      <div class="fields">
        <label class="field"><span>Name</span><input name="name" value="${esc(d.name)}" placeholder="e.g. Travel fund, Ước mơ" maxlength="60"></label>
        <label class="field"><span>Target (optional)</span><input name="target" inputmode="decimal" value="${fmtIn(d.target || NaN)}" placeholder="e.g. 50tr"></label>
        <p class="hint calc-hint" style="margin:-4px 2px 0"></p>
        <label class="field"><span>Note</span><input name="note" value="${esc(d.note)}" placeholder="What is it for?" maxlength="160"></label>
        <div class="field"><span>Icon</span>${picker('icon', d.icon)}</div>
        <label class="check-line"><input type="checkbox" name="main" ${D.settings.mainFundId === d.id && !isNew ? 'checked' : ''}> Show as main goal on Home</label>
      </div>
      <div class="actions">${delBtn(isNew)}<button class="btn primary" type="submit">${isNew ? 'Create' : 'Save'}</button></div>
      ${!isNew ? `<div class="section-title" style="margin-top:22px"><h2>History</h2><span class="muted small">Balance ${VND(fundBalance(f))}</span></div>
      <div class="list">${moves.map(m => `<div class="row"><span class="emo">${st(m.amount > 0 ? ICON.fundIn : ICON.fundOut)}</span><span class="row-main"><span class="row-title" style="display:block">${m.amount > 0 ? '+' : '−'}${VND(Math.abs(m.amount))}</span><span class="row-sub" style="display:block">${dayLabel(m.date)}${m.note ? ' · ' + esc(m.note) : ''}</span></span><button type="button" class="icon-btn" data-action="del-move" data-id="${m.id}" aria-label="Remove">✕</button></div>`).join('') || '<p class="empty-txt">No money moved yet.</p>'}</div>` : ''}
    </form>`, body => {
      const form = body.querySelector('form');
      calcHint(form.elements.target, form.elements.target.parentElement.nextElementSibling, '');
      form.addEventListener('submit', ev => {
        ev.preventDefault();
        const name = form.elements.name.value.trim();
        if (!name) return toast('Give the fund a name');
        const tg = form.elements.target.value.trim() ? parseAmount(form.elements.target.value) : 0;
        if (isNaN(tg) || tg < 0) return toast('Target is not a valid amount');
        const icon = (form.querySelector('input[name=icon]:checked') || {}).value || d.icon;
        const v = { name, icon, target: tg, note: form.elements.note.value.trim() };
        let id;
        if (isNew) { id = uid(); D.funds.push({ id, created: Date.now(), ...v }); }
        else { id = f.id; Object.assign(fund(id), v); }
        if (form.elements.main.checked) D.settings.mainFundId = id;
        else if (D.settings.mainFundId === id) D.settings.mainFundId = null;
        save(); closeSheet(); toast(isNew ? 'Fund created' : 'Saved');
      });
      const del = form.querySelector('[data-del]');
      if (del) del.addEventListener('click', () => {
        if (!confirm(`Delete “${f.name}” and its history? The money stays in your accounts and becomes usable again.`)) return;
        D.funds = D.funds.filter(x => x.id !== f.id);
        D.fundMoves = D.fundMoves.filter(m => m.fundId !== f.id);
        D.dreams.forEach(x => { if (x.fundId === f.id) x.fundId = null; });
        if (D.settings.mainFundId === f.id) D.settings.mainFundId = null;
        save(); closeSheet(); toast('Fund deleted');
      });
    });
  }

  function accSheet(a) {
    const isNew = !a;
    const used = !isNew && D.transactions.some(t => t.accountId === a.id || t.toAccountId === a.id);
    openSheet(isNew ? 'New account' : 'Edit account', `<form class="form" novalidate>
      <div class="fields">
        <label class="field"><span>Name</span><input name="name" value="${esc(a ? a.name : '')}" placeholder="e.g. TCB, Momo, Cash" maxlength="40"></label>
        <div class="field"><span>Current balance</span><input name="bal" data-calc inputmode="decimal" value="${a ? esc(liveFormula(a) || fmtIn(accBalance(a))) : ''}" placeholder="0" aria-label="Current balance"><p class="hint calc-hint" style="margin:4px 2px 0"></p></div>
        <p class="hint" style="margin:-4px 2px 0">${a ? 'Change it to match your real balance. Formulas like 7710449 − 1500000 work. The difference is saved as a balance update.' : 'What is in this account today. Use - for debt. Formulas work too.'}</p>
      </div>
      <div class="actions">${delBtn(isNew)}<button class="btn primary" type="submit">${isNew ? 'Add' : 'Save'}</button></div>
    </form>`, body => {
      const form = body.querySelector('form');
      calcHint(form.elements.bal, form.elements.bal.nextElementSibling, '', true);
      if (isNew) setTimeout(() => form.elements.name.focus(), 60);
      form.addEventListener('submit', ev => {
        ev.preventDefault();
        const name = form.elements.name.value.trim();
        if (!name) return toast('Give the account a name');
        const bal = form.elements.bal.value.trim() ? parseAmount(form.elements.bal.value) : 0;
        if (isNaN(bal)) return toast('Balance is not a valid amount');
        const raw = form.elements.bal.value;
        if (isNew) D.accounts.push({ id: uid(), name, initial: bal, created: Date.now(), ...(hasMath(raw) ? { formula: { expr: prettyExpr(raw), value: bal } } : {}) });
        else {
          const acct = D.accounts.find(x => x.id === a.id);
          acct.name = name;
          const same = hasMath(raw) ? liveFormula(acct) === prettyExpr(raw) : bal === accBalance(acct);
          if (!same) setBalance(acct, raw, '');
        }
        save(); closeSheet(); toast('Saved');
      });
      const del = form.querySelector('[data-del]');
      if (del) del.addEventListener('click', () => {
        if (used) return toast('This account has entries, so it can’t be deleted');
        if (!confirm(`Delete account “${a.name}”?`)) return;
        D.accounts = D.accounts.filter(x => x.id !== a.id);
        save(); closeSheet(); toast('Account deleted');
      });
    });
  }

  function dreamSheet(item, kind) {
    const isNew = !item;
    const d = item ? { ...item } : { kind: kind || 'dream', tag: '', title: '', plan: '', cost: 0, when: '', fundId: null, done: false };
    openSheet(isNew ? (d.kind === 'dream' ? 'New dream' : 'New wish') : 'Edit', `<form class="form" novalidate>
      <div class="seg">${[['dream', 'Dream'], ['wish', 'Wishlist']].map(([v, l]) => `<label><input type="radio" name="kind" value="${v}" ${d.kind === v ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>
      <div class="fields">
        <label class="field"><span>Title</span><input name="title" value="${esc(d.title)}" placeholder="e.g. Được đi Hà Giang" maxlength="120"></label>
        <label class="field"><span>Label</span><input name="tag" value="${esc(d.tag)}" placeholder="e.g. Ước mơ tuổi 26, Cực Bắc, Travel" maxlength="40"></label>
        <label class="field"><span>Plan & notes</span><textarea name="plan" placeholder="When, with whom, what you need…">${esc(d.plan)}</textarea></label>
        <label class="field"><span>Estimated cost</span><input name="cost" inputmode="decimal" value="${fmtIn(d.cost || NaN)}" placeholder="e.g. 5tr"></label>
        <p class="hint calc-hint" style="margin:-4px 2px 0"></p>
        <label class="field"><span>When</span><input name="when" value="${esc(d.when)}" placeholder="e.g. 12/2027" maxlength="30"></label>
        <label class="field"><span>Save for it with fund</span><select name="fundId"><option value="">No fund</option>${D.funds.map(f => `<option value="${f.id}" ${f.id === d.fundId ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</select></label>
        <label class="check-line"><input type="checkbox" name="done" ${d.done ? 'checked' : ''}> Done ✨</label>
      </div>
      <div class="actions">${delBtn(isNew)}<button class="btn primary" type="submit">${isNew ? 'Add' : 'Save'}</button></div>
    </form>`, body => {
      const form = body.querySelector('form');
      calcHint(form.elements.cost, form.elements.cost.parentElement.nextElementSibling, '');
      if (isNew) setTimeout(() => form.elements.title.focus(), 60);
      form.addEventListener('submit', ev => {
        ev.preventDefault();
        const e = form.elements;
        const title = e.title.value.trim();
        if (!title) return toast('Add a title');
        const cost = e.cost.value.trim() ? parseAmount(e.cost.value) : 0;
        if (isNaN(cost) || cost < 0) return toast('Cost is not a valid amount');
        const v = { kind: form.querySelector('input[name=kind]:checked').value, title, tag: e.tag.value.trim(), plan: e.plan.value.trim(), cost, when: e.when.value.trim(), fundId: e.fundId.value || null, done: e.done.checked };
        if (v.done && !d.done) v.doneDate = iso(new Date());
        if (isNew) D.dreams.push({ id: uid(), created: Date.now(), ...v });
        else Object.assign(D.dreams.find(x => x.id === d.id), v);
        S.dreamMode = v.kind === 'dream' ? 'dreams' : 'wish';
        save(); closeSheet(); toast('Saved');
      });
      const del = form.querySelector('[data-del]');
      if (del) del.addEventListener('click', () => {
        if (!confirm(`Delete “${d.title}”?`)) return;
        D.dreams = D.dreams.filter(x => x.id !== d.id);
        save(); closeSheet(); toast('Deleted');
      });
    });
  }

  /* ---------- trips: "Are you travelling?" ---------- */
  const SERVICES = [['food', 'Food & drinks', 's02'], ['transport', 'Transport', 's22'], ['stay', 'Stay', 's23'], ['tickets', 'Tickets & fun', 's11'], ['shopping', 'Shopping', 's03'], ['other', 'Other', 's10']];
  const service = id => SERVICES.find(x => x[0] === id) || SERVICES[SERVICES.length - 1];
  const buddyName = t => t.buddy || 'Buddy';
  const payerLabel = (t, p) => p === 'buddy' ? buddyName(t) : p === 'both' ? 'Both (½ each)' : 'Me';
  function tripTotals(t) {
    let me = 0, buddy = 0;
    for (const e of t.entries) {
      if (e.payer === 'buddy') buddy += e.amount;
      else if (e.payer === 'both') { me += e.amount / 2; buddy += e.amount / 2; }
      else me += e.amount;
    }
    return { me, buddy, total: me + buddy };
  }
  const dayDate = (t, n) => n === 0 ? 'Before the trip' : t.start ? dfmt(addDays(parseISO(t.start), n - 1), { weekday: 'short', day: 'numeric', month: 'short' }) : '';
  const tripDates = t => t.start ? `${dfmt(parseISO(t.start), { day: 'numeric', month: 'short' })} – ${dfmt(addDays(parseISO(t.start), t.days - 1), { day: 'numeric', month: 'short', year: 'numeric' })} · ${t.days} day${t.days > 1 ? 's' : ''}` : `${t.days} day${t.days > 1 ? 's' : ''}`;
  function settleLine(t, x) {
    const diff = Math.round(x.me - x.total / 2);
    if (!x.total) return '';
    if (Math.abs(diff) < 1) return 'You are even. Nobody owes anything.';
    return diff > 0 ? `If you split equally, ${esc(buddyName(t))} owes you <b>${VND(diff)}</b>.` : `If you split equally, you owe ${esc(buddyName(t))} <b>${VND(-diff)}</b>.`;
  }
  function travelCard() {
    const n = D.trips.length;
    const latest = D.trips.slice().sort((a, b) => (b.created || 0) - (a.created || 0))[0];
    return `<button class="card travel-card" data-action="open-trips">${st('s22', 'st travel-st')}<span class="row-main"><span class="row-title" style="display:block;font-size:17px">Are you travelling?</span><span class="row-sub" style="display:block;white-space:normal">${n ? `${n} trip${n > 1 ? 's' : ''} · latest: ${esc(latest.name)}` : 'Note trip costs and who paid, you or your buddy'}</span></span><span class="chev" aria-hidden="true">›</span></button>`;
  }
  const backBar = (label) => `<button class="back" data-action="trips-back">‹ ${esc(label)}</button>`;
  function vTrips() {
    const trips = D.trips.slice().sort((a, b) => (b.start || '').localeCompare(a.start || '') || (b.created || 0) - (a.created || 0));
    return `${backBar('Home')}
    <header class="top"><div><p class="eyebrow">Are you travelling?</p><h1>Trips</h1></div><button class="btn sm primary" data-action="new-trip">＋ New trip</button></header>
    ${trips.map(t => { const x = tripTotals(t); return `
      <button class="card trip-card" data-action="open-trip" data-id="${t.id}">
        <span class="emo">${st('s22')}</span>
        <span class="row-main"><span class="row-title" style="display:block;white-space:normal">${esc(t.name)}</span><span class="row-sub" style="display:block">${tripDates(t)}</span>
        <span class="row-sub" style="display:block">You ${VND(x.me)} · ${esc(buddyName(t))} ${VND(x.buddy)}</span></span>
        <span class="amt">${VND(x.total)}</span>
      </button>`; }).join('') || `<button class="card empty" data-action="new-trip">${st('s22')}Add your first destination</button>`}`;
  }
  // which trip day is today: 0 before the first day, null once it is over or when there is no date
  function tripToday(t) {
    if (!t.start) return null;
    const n = Math.round((today0() - parseISO(t.start)) / 864e5) + 1;
    return n < 1 ? 0 : n <= t.days ? n : null;
  }
  // open days are remembered per trip while the app is running
  function openDays(t) {
    if (!S.openDays[t.id]) { const n = tripToday(t); S.openDays[t.id] = new Set(n === null ? [] : [n]); }
    return S.openDays[t.id];
  }
  function vTrip(t) {
    const x = tripTotals(t);
    const bySvc = {};
    for (const e of t.entries) bySvc[e.service] = (bySvc[e.service] || 0) + e.amount;
    const days = [];
    const open = openDays(t), now = tripToday(t);
    for (let n = 0; n <= t.days; n++) {
      const es = t.entries.filter(e => e.day === n).sort((a, b) => (a.created || 0) - (b.created || 0));
      const dx = tripTotals({ entries: es }), isOpen = open.has(n);
      days.push(`<section class="card day-card">
        <div class="day-bar">
          <button class="day-toggle" data-action="toggle-day" data-day="${n}" aria-expanded="${isOpen}" aria-controls="day-${n}">
            <span class="day-chev" aria-hidden="true">›</span>
            <span class="row-main"><span class="day-name">Day ${n} <span class="muted small">${dayDate(t, n)}</span>${n > 0 && n === now ? ' <span class="tag">Today</span>' : ''}</span>
            <span class="row-sub" style="display:block">${es.length ? `${VND(dx.total)} · ${es.length} cost${es.length > 1 ? 's' : ''}` : 'No costs yet'}</span></span>
          </button>
          <button class="day-add" data-action="new-trip-cost" data-day="${n}" aria-label="Add cost to day ${n}">＋</button>
        </div>
        <div class="day-body" id="day-${n}" ${isOpen ? '' : 'hidden'}>${es.length ? `<div class="list">${es.map(e => { const sv = service(e.service); return `
          <button class="row trip-row" data-action="edit-trip-cost" data-id="${e.id}">
            <span class="emo">${st(sv[2])}</span>
            <span class="row-main"><span class="row-title" style="display:block;white-space:normal">${esc(e.desc || sv[1])}</span><span class="row-sub" style="display:block">${esc(sv[1])}</span></span>
            <span class="trip-amt"><span class="amt">${VND(e.amount)}</span><span class="payer ${e.payer || 'me'}">${esc(payerLabel(t, e.payer))}</span></span>
          </button>`; }).join('')}</div>` : `<p class="empty-txt">${n === 0 ? 'Tickets, bookings and shopping you pay for before you go.' : 'Tap ＋ to add a cost.'}</p>`}</div>
      </section>`);
    }
    return `${backBar('Trips')}
    <header class="top"><div><p class="eyebrow">${tripDates(t)}</p><h1 style="overflow-wrap:anywhere">${esc(t.name)}</h1></div><button class="icon-btn" data-action="edit-trip" data-id="${t.id}" aria-label="Edit trip">✎</button></header>
    <section class="card">
      <div class="stats">
        <div class="stat"><p class="label">You paid</p><p class="v">${VND(x.me)}</p></div>
        <div class="stat"><p class="label">${esc(buddyName(t))} paid</p><p class="v">${VND(x.buddy)}</p></div>
        <div class="stat"><p class="label"><b>Total (both)</b></p><p class="v pos">${VND(x.total)}</p></div>
      </div>
      ${x.total ? `<p class="hint">${settleLine(t, x)}</p>` : ''}
      ${Object.keys(bySvc).length ? `<details class="svc"><summary>By service</summary>${Object.entries(bySvc).sort((a, b) => b[1] - a[1]).map(([k, v]) => { const sv = service(k), p = v / x.total * 100; return `<div class="cat-row"><span class="emo">${st(sv[2])}</span><div class="cat-main"><div class="cat-top"><span>${esc(sv[1])}</span><span class="muted">${VND(v)} · ${Math.round(p)}%</span></div><div class="meter"><i style="width:${p}%"></i></div></div></div>`; }).join('')}</details>` : ''}
    </section>
    ${days.join('')}
    <button class="btn" style="width:100%;margin-bottom:14px" data-action="add-trip-day" data-id="${t.id}">＋ Add day ${t.days + 1}</button>`;
  }
  function tripSheet(t) {
    const isNew = !t;
    const d = t ? { ...t } : { name: '', start: '', days: 3, buddy: '' };
    const maxUsed = t ? Math.max(0, ...t.entries.map(e => e.day)) : 0;
    openSheet(isNew ? 'New trip' : 'Edit trip', `<form class="form" novalidate>
      <div class="fields">
        <label class="field"><span>Destination</span><input name="name" value="${esc(d.name)}" placeholder="e.g. Hà Giang, Đà Lạt" maxlength="80"></label>
        <label class="field"><span>First day (optional)</span><input type="date" name="start" value="${d.start}"></label>
        <label class="field"><span>Number of days</span><input name="days" type="number" inputmode="numeric" min="${Math.max(1, maxUsed)}" max="60" value="${d.days}"></label>
        <label class="field"><span>Buddy's name</span><input name="buddy" value="${esc(d.buddy)}" placeholder="Buddy" maxlength="30"></label>
      </div>
      <div class="actions">${delBtn(isNew)}<button class="btn primary" type="submit">${isNew ? 'Create' : 'Save'}</button></div>
    </form>`, body => {
      const form = body.querySelector('form'), e = form.elements;
      if (isNew) setTimeout(() => e.name.focus(), 60);
      form.addEventListener('submit', ev => {
        ev.preventDefault();
        const name = e.name.value.trim();
        if (!name) return toast('Type the destination');
        const days = Math.round(+e.days.value);
        if (!(days >= 1 && days <= 60)) return toast('Days must be 1 to 60');
        if (days < maxUsed) return toast(`Day ${maxUsed} has costs. Move or delete them first`);
        const v = { name, start: e.start.value || '', days, buddy: e.buddy.value.trim() };
        if (isNew) { const id = uid(); D.trips.push({ id, created: Date.now(), entries: [], ...v }); S.page = id; }
        else Object.assign(D.trips.find(x => x.id === t.id), v);
        save(); closeSheet(); scrollTo(0, 0); toast(isNew ? 'Trip created' : 'Saved');
      });
      const del = form.querySelector('[data-del]');
      if (del) del.addEventListener('click', () => {
        if (!confirm(`Delete the trip “${t.name}” and its ${t.entries.length} cost${t.entries.length === 1 ? '' : 's'}?`)) return;
        D.trips = D.trips.filter(x => x.id !== t.id); S.page = 'trips';
        save(); closeSheet(); toast('Trip deleted');
      });
    });
  }
  function tripCostSheet(t, entry, day) {
    const isNew = !entry;
    const d = entry ? { ...entry } : { day: day ?? 1, service: 'food', desc: '', amount: NaN, payer: S.lastPayer || 'me' };
    const def = '';
    openSheet(isNew ? `Add cost · Day ${d.day}` : 'Edit cost', `<form class="form" novalidate>
      <div class="seg">${[['me', 'I paid'], ['buddy', buddyName(t) + ' paid'], ['both', 'Half each']].map(([v, l]) => `<label><input type="radio" name="payer" value="${v}" ${d.payer === v ? 'checked' : ''}><span>${esc(l)}</span></label>`).join('')}</div>
      <div class="amount-box"><input name="amount" data-calc inputmode="decimal" autocomplete="off" placeholder="0" aria-label="Amount" value="${fmtIn(d.amount)}"><span class="cur">vnđ</span></div>
      <p class="hint center calc-hint" style="margin-top:0"></p>
      <div class="cat-grid" role="radiogroup" aria-label="Service">${SERVICES.map(([id, name, ic]) => `<label class="chip"><input type="radio" name="service" value="${id}" ${d.service === id ? 'checked' : ''}><span>${st(ic)}${esc(name)}</span></label>`).join('')}</div>
      <div class="fields">
        <label class="field"><span>Description</span><input name="desc" value="${esc(d.desc)}" placeholder="e.g. Phở bò, xe khách, homestay" maxlength="120"></label>
        <label class="field"><span>Day</span><select name="day">${Array.from({ length: t.days + 1 }, (_, n) => `<option value="${n}" ${d.day === n ? 'selected' : ''}>Day ${n}${dayDate(t, n) ? ' · ' + dayDate(t, n) : ''}</option>`).join('')}</select></label>
      </div>
      <div class="actions">${delBtn(isNew)}<button class="btn primary" type="submit">${isNew ? 'Add' : 'Save'}</button></div>
    </form>`, body => {
      const form = body.querySelector('form'), e = form.elements;
      calcHint(e.amount, e.amount.parentElement.nextElementSibling, def);
      if (isNew) setTimeout(() => e.amount.focus(), 60);
      form.addEventListener('submit', ev => {
        ev.preventDefault();
        const amount = parseAmount(e.amount.value);
        if (!(amount > 0)) return toast('Enter an amount');
        const v = { amount, payer: form.querySelector('input[name=payer]:checked').value, service: (form.querySelector('input[name=service]:checked') || {}).value || 'other', desc: e.desc.value.trim(), day: +e.day.value };
        const trip = D.trips.find(x => x.id === t.id);
        if (isNew) trip.entries.push({ id: uid(), created: Date.now(), ...v });
        else Object.assign(trip.entries.find(x => x.id === d.id), v);
        S.lastPayer = v.payer;
        openDays(trip).add(v.day);
        save(); closeSheet(); toast(isNew ? 'Added' : 'Saved');
      });
      const del = form.querySelector('[data-del]');
      if (del) del.addEventListener('click', () => {
        if (!confirm('Delete this cost?')) return;
        const trip = D.trips.find(x => x.id === t.id);
        trip.entries = trip.entries.filter(x => x.id !== d.id);
        save(); closeSheet(); toast('Deleted');
      });
    });
  }

  function journalSheet(j) {
    const isNew = !j;
    const d = j ? { ...j } : { date: iso(new Date()), title: '', text: '' };
    openSheet(isNew ? 'New entry' : 'Edit entry', `<form class="form" novalidate>
      <div class="fields">
        <label class="field"><span>Date</span><input type="date" name="date" value="${d.date}"></label>
        <label class="field"><span>Title (optional)</span><input name="title" value="${esc(d.title)}" maxlength="100"></label>
        <label class="field"><span>Note</span><textarea name="text" rows="8" style="min-height:180px" placeholder="Wishes, plans, thoughts…">${esc(d.text)}</textarea></label>
      </div>
      <div class="actions">${delBtn(isNew)}<button class="btn primary" type="submit">Save</button></div>
    </form>`, body => {
      const form = body.querySelector('form');
      if (isNew) setTimeout(() => form.elements.text.focus(), 60);
      form.addEventListener('submit', ev => {
        ev.preventDefault();
        const e = form.elements;
        const text = e.text.value.trim();
        if (!text && !e.title.value.trim()) return toast('Write something first');
        const v = { date: e.date.value || iso(new Date()), title: e.title.value.trim(), text };
        if (isNew) D.journal.push({ id: uid(), created: Date.now(), ...v });
        else Object.assign(D.journal.find(x => x.id === d.id), v);
        save(); closeSheet(); toast('Saved');
      });
      const del = form.querySelector('[data-del]');
      if (del) del.addEventListener('click', () => {
        if (!confirm('Delete this journal entry?')) return;
        D.journal = D.journal.filter(x => x.id !== d.id);
        save(); closeSheet(); toast('Deleted');
      });
    });
  }

  function catIconSheet(c) {
    openSheet(`Icon for ${c.name}`, `<form class="form">${picker('icon', c.icon)}</form>`, body => {
      body.querySelectorAll('input[name=icon]').forEach(r => r.addEventListener('change', () => { c.icon = r.value; save(); settingsSheet(); }));
    });
  }

  function settingsSheet() {
    const lb = D.meta.lastBackup ? dfmt(new Date(D.meta.lastBackup), { day: 'numeric', month: 'short', year: 'numeric' }) : 'never';
    const catRow = c => `<div class="cat-edit"><button type="button" class="icon-pick" data-action="cat-icon" data-id="${c.id}" aria-label="Change icon for ${esc(c.name)}">${st(c.icon)}</button><input type="text" data-cat="${c.id}" data-field="name" value="${esc(c.name)}" maxlength="40" aria-label="Name"><label><input type="checkbox" data-cat="${c.id}" data-field="hidden" ${c.hidden ? 'checked' : ''}>Hide</label></div>`;
    openSheet('Settings', `
      <div class="set-group"><h3>You</h3><div class="fields">
        <label class="field"><span>Your name</span><input data-setting="name" value="${esc(D.settings.name)}" placeholder="For the greeting" maxlength="30"></label>
      </div></div>
      <div class="set-group"><h3>Cost categories</h3><p class="fine" style="margin:0 2px 10px">Tap a Shiba to change its icon.</p>${D.categories.filter(c => c.kind === 'expense').map(catRow).join('')}
        <button class="btn sm" data-action="add-cat">＋ Add category</button></div>
      <div class="set-group"><h3>Backup</h3><div class="btn-list">
        <button class="btn" data-action="export">${st(ICON.exportI)}Export backup (.json)</button>
        <button class="btn" data-action="import">${st(ICON.importI)}Import backup or past data (.json)</button>
        <button class="btn" data-action="csv">${st(ICON.csv)}Export entries for Excel (.csv)</button>
      </div><p class="fine">Last backup: ${lb}. Your data is stored only on this device, so export a backup now and then and keep it in Files, iCloud or Drive.</p></div>
      <div class="set-group"><h3>Danger zone</h3><button class="btn danger" style="width:100%" data-action="reset">Erase all data</button></div>
      <p class="fine center">Version ${APP_VERSION}</p>`);
  }

  /* ---------- backup ---------- */
  async function download(name, text, mime) {
    const blob = new Blob([text], { type: mime });
    try {
      const file = new File([blob], name, { type: mime });
      if (matchMedia('(pointer:coarse)').matches && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: name });
        return true;
      }
    } catch (e) { if (e && e.name === 'AbortError') return false; }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    return true;
  }
  async function exportJSON() {
    const ok = await download(`vi-backup-${iso(new Date())}.json`, JSON.stringify(D, null, 1), 'application/json');
    if (ok) { D.meta.lastBackup = Date.now(); save(); render(); toast('Backup exported'); }
  }
  function exportCSV() {
    const q = v => { const s = String(v ?? ''); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const label = { expense: 'cost', transfer: 'transfer', adjust: 'balance update', income: 'income' };
    const rows = [['Date', 'Type', 'Amount (vnđ)', 'Category', 'Account', 'To account / Fund', 'Note']];
    for (const t of sortTx(D.transactions).reverse()) rows.push([t.date, label[t.type] || t.type, t.amount, cat(t.categoryId)?.name || '', accName(t.accountId), t.type === 'transfer' ? acc(t.toAccountId).name : '', t.note]);
    for (const m of D.fundMoves.slice().sort((a, b) => a.date.localeCompare(b.date))) rows.push([m.date, m.amount > 0 ? 'fund in' : 'fund out', Math.abs(m.amount), '', '', fund(m.fundId)?.name || '', m.note]);
    download(`vi-entries-${iso(new Date())}.csv`, '﻿' + rows.map(r => r.map(q).join(',')).join('\r\n'), 'text/csv');
  }
  // Adds past entries without touching anything already on the phone. Safe to import twice.
  function mergeHistory(o) {
    const have = new Set(D.transactions.map(t => t.id));
    const add = o.transactions.filter(t => t && t.id && !have.has(t.id) && /^\d{4}-\d{2}-\d{2}$/.test(t.date) && typeof t.amount === 'number');
    if (!add.length) return toast('These past entries are already in the app');
    if (!confirm(`Add ${add.length} past entries (${VND(sum(add))} in total)? Your current data stays as it is, and account balances don't change.`)) return;
    for (const c of o.categories || []) if (c && c.id && !cat(c.id)) D.categories.push({ ...c });
    for (const t of add) D.transactions.push({ type: 'expense', toAccountId: '', note: '', ...t, accountId: t.accountId || '' });
    for (const [k, r] of Object.entries(o.months || {})) {
      const cur = D.months[k] = D.months[k] || {};
      if (r.highlights) {
        const parts = (cur.highlights || '').split(' · ').filter(Boolean);
        for (const h of r.highlights.split(' · ')) if (!parts.includes(h)) parts.push(h);
        cur.highlights = parts.join(' · ');
      }
    }
    save(); closeSheet(); toast(`Added ${add.length} past entries`);
  }
  const fileInput = document.getElementById('import-file');
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files[0];
    fileInput.value = '';
    if (!file) return;
    try {
      const o = JSON.parse(await file.text());
      if (o && o.kind === 'shiba-wallet-history' && Array.isArray(o.transactions)) return mergeHistory(o);
      if (!o || !Array.isArray(o.accounts) || !Array.isArray(o.transactions)) throw new Error('bad');
      const hasData = D.transactions.length || D.funds.length || D.dreams.length || D.journal.length;
      if (hasData && !confirm('Replace all data on this device with this backup?')) return;
      D = migrate(o); save(); closeSheet(); toast('Backup imported');
    } catch (e) { toast('That file is not a valid backup'); }
  });

  /* ---------- events ---------- */
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-action]');
    if (!el || el.disabled) return;
    const a = el.dataset.action, id = el.dataset.id;
    switch (a) {
      case 'tab': if (sheetRoot.innerHTML) closeSheet(); S.page = null; S.tab = el.dataset.tab; render(); scrollTo(0, 0); break;
      case 'open-trips': S.page = 'trips'; render(); scrollTo(0, 0); break;
      case 'open-trip': S.page = id; render(); scrollTo(0, 0); break;
      case 'trips-back': S.page = S.page && S.page !== 'trips' ? 'trips' : null; render(); scrollTo(0, 0); break;
      case 'new-trip': tripSheet(null); break;
      case 'edit-trip': tripSheet(D.trips.find(t => t.id === id)); break;
      case 'add-trip-day': { const t = D.trips.find(x => x.id === id); if (t && t.days < 60) { t.days++; save(); render(); toast(`Day ${t.days} added`); } break; }
      case 'toggle-day': {
        const t = D.trips.find(x => x.id === S.page); if (!t) break;
        const n = +el.dataset.day, set = openDays(t), show = !set.has(n);
        if (show) set.add(n); else set.delete(n);
        el.setAttribute('aria-expanded', show);
        document.getElementById('day-' + n).hidden = !show;
        break;
      }
      case 'new-trip-cost': { const t = D.trips.find(x => x.id === S.page); if (t) tripCostSheet(t, null, +el.dataset.day); break; }
      case 'edit-trip-cost': { const t = D.trips.find(x => x.id === S.page); const en = t && t.entries.find(x => x.id === id); if (en) tripCostSheet(t, en); break; }
      case 'add': txSheet(null); break;
      case 'edit-tx': txSheet(D.transactions.find(t => t.id === id)); break;
      case 'transfer':
        if (D.accounts.length < 2) { toast('Add a second account first'); break; }
        txSheet(null, 'transfer'); break;
      case 'edit-balances': balancesSheet(); break;
      case 'bar': {
        const card = el.closest('.card');
        card.querySelectorAll('.col.sel').forEach(c => c.classList.remove('sel'));
        el.classList.add('sel');
        card.querySelector('.chart-cap').textContent = el.dataset.cap;
        break;
      }
      case 'mode': S.actMode = el.dataset.mode; render(); break;
      case 'prev': S[S.actMode === 'week' ? 'weekOff' : 'monthOff']--; render(); break;
      case 'next': { const k = S.actMode === 'week' ? 'weekOff' : 'monthOff'; S[k] = Math.min(0, S[k] + 1); render(); break; }
      case 'today': S[S.actMode === 'week' ? 'weekOff' : 'monthOff'] = 0; render(); break;
      case 'goto-month': S.actMode = 'month'; S.monthOff = +el.dataset.off; render(); scrollTo(0, 0); break;
      case 'mood': {
        const k = el.dataset.key, v = +el.dataset.val;
        D.months[k] = D.months[k] || {};
        D.months[k].mood = D.months[k].mood === v ? 0 : v;
        save(); render(); break;
      }
      case 'settings': settingsSheet(); break;
      case 'new-fund': fundSheet(null); break;
      case 'edit-fund': fundSheet(fund(id)); break;
      case 'fund-in': moveSheet(fund(id), 1); break;
      case 'fund-out': moveSheet(fund(id), -1); break;
      case 'del-move': {
        const m = D.fundMoves.find(x => x.id === id);
        if (!m || !confirm(`Remove this ${m.amount > 0 ? 'deposit' : 'withdrawal'} of ${VND(Math.abs(m.amount))}?`)) break;
        D.fundMoves = D.fundMoves.filter(x => x.id !== id); save(); fundSheet(fund(m.fundId)); break;
      }
      case 'new-acc': accSheet(null); break;
      case 'edit-acc': accSheet(D.accounts.find(x => x.id === id)); break;
      case 'dmode': S.dreamMode = el.dataset.mode; render(); break;
      case 'new-dream': dreamSheet(null, el.dataset.kind); break;
      case 'edit-dream': dreamSheet(D.dreams.find(x => x.id === id)); break;
      case 'toggle-done': {
        const d = D.dreams.find(x => x.id === id);
        if (d) { d.done = !d.done; d.doneDate = d.done ? iso(new Date()) : null; save(); render(); if (d.done) toast('Done! ✨'); }
        break;
      }
      case 'new-journal': journalSheet(null); break;
      case 'edit-journal': journalSheet(D.journal.find(x => x.id === id)); break;
      case 'cat-icon': { const c = cat(id); if (c) catIconSheet(c); break; }
      case 'add-cat': D.categories.push({ id: uid(), name: 'New category', icon: 's00', kind: 'expense' }); save(); settingsSheet(); break;
      case 'export': exportJSON(); break;
      case 'import': fileInput.click(); break;
      case 'csv': exportCSV(); break;
      case 'reset':
        if (!confirm('Erase ALL data on this device? This cannot be undone.')) break;
        if (!confirm('Really erase everything? Export a backup first if you might need it.')) break;
        D = fresh(); save(); closeSheet(); toast('All data erased'); break;
      case 'submit-sheet': if (!sheetClosing) sheetRoot.querySelector('.sheet-body button[type=submit]')?.click(); break;
      case 'close-sheet': closeSheet(); break;
    }
  });

  /* math keys: keep the keyboard open and type into the focused amount field */
  let calcTarget = null;
  document.addEventListener('focusin', e => {
    if (!e.target.matches || !e.target.matches('[data-calc]')) return;
    calcTarget = e.target;
    let bar = document.querySelector('.sheet .keybar');
    if (!bar) { const t = document.createElement('div'); t.innerHTML = keybar(); bar = t.firstChild; }
    (e.target.closest('.bal-row') || e.target.closest('.amount-box') || e.target.closest('.field')).insertAdjacentElement('beforebegin', bar);
  });
  function keyPress(e) {
    const k = e.target.closest && e.target.closest('[data-key]');
    if (!k) return;
    e.preventDefault();
    const inp = calcTarget;
    if (!inp || !document.body.contains(inp)) return;
    const ins = k.dataset.key;
    const a = inp.selectionStart ?? inp.value.length, b = inp.selectionEnd ?? inp.value.length;
    inp.setRangeText(ins, a, b, 'end');
    inp.focus();
    inp.dispatchEvent(new Event('input', { bubbles: true }));
  }
  document.addEventListener('touchstart', keyPress, { passive: false });
  document.addEventListener('mousedown', keyPress);

  /* hold ≡ and drag to reorder */
  let drag = null;
  document.addEventListener('pointerdown', e => {
    const h = e.target.closest && e.target.closest('[data-drag]');
    if (!h) return;
    e.preventDefault();
    const list = h.closest('[data-sortable]');
    const items = [...list.querySelectorAll('[data-sort-id]')];
    const el = h.closest('[data-sort-id]');
    const from = items.indexOf(el);
    drag = { kind: list.dataset.sortable, items, el, from, to: from, y0: e.clientY, rects: items.map(i => i.getBoundingClientRect()) };
    el.classList.add('dragging');
    list.classList.add('sorting');
    try { h.setPointerCapture(e.pointerId); } catch (_) {}
  });
  document.addEventListener('pointermove', e => {
    if (!drag) return;
    e.preventDefault();
    const { rects, from, items, el } = drag;
    const min = rects[0].top - rects[from].top, max = rects[rects.length - 1].top - rects[from].top;
    const dy = Math.max(min, Math.min(max, e.clientY - drag.y0));
    el.style.transform = `translateY(${dy}px)`;
    const mid = rects[from].top + rects[from].height / 2 + dy;
    let to = from;
    rects.forEach((r, i) => { const c = r.top + r.height / 2; if (i < from && mid < c) to = Math.min(to, i); if (i > from && mid > c) to = Math.max(to, i); });
    drag.to = to;
    const step = rects[from].height;
    items.forEach((it, i) => { if (it === el) return; const sh = from < to && i > from && i <= to ? -step : from > to && i >= to && i < from ? step : 0; it.style.transform = sh ? `translateY(${sh}px)` : ''; });
  }, { passive: false });
  function endDrag() {
    if (!drag) return;
    const { kind, from, to } = drag;
    drag = null;
    if (from !== to) { const arr = D[kind]; const [m] = arr.splice(from, 1); arr.splice(to, 0, m); save(); }
    render();
  }
  document.addEventListener('pointerup', endDrag);
  document.addEventListener('pointercancel', endDrag);
  // keyboard: arrow keys on the ≡ handle move the account
  document.addEventListener('keydown', e => {
    const h = e.target.closest && e.target.closest('[data-drag]');
    if (!h || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    e.preventDefault();
    const list = h.closest('[data-sortable]'), id = h.closest('[data-sort-id]').dataset.sortId;
    const arr = D[list.dataset.sortable], i = arr.findIndex(x => x.id === id), j = i + (e.key === 'ArrowUp' ? -1 : 1);
    if (j < 0 || j >= arr.length) return;
    [arr[i], arr[j]] = [arr[j], arr[i]]; save(); render();
    document.querySelector(`[data-sort-id="${id}"] [data-drag]`)?.focus();
  });

  function onField(e) {
    const t = e.target;
    if (t.dataset.bind) {
      const [store, key, field] = t.dataset.bind.split('|');
      D[store][key] = D[store][key] || {};
      D[store][key][field] = t.value;
      saveSoon();
    } else if (t.dataset.cat) {
      const c = cat(t.dataset.cat);
      if (!c) return;
      c[t.dataset.field] = t.type === 'checkbox' ? t.checked : t.value;
      saveSoon();
    } else if (t.dataset.setting && e.type === 'change') {
      D.settings[t.dataset.setting] = t.value.trim();
      save();
    }
  }
  document.addEventListener('input', onField);
  document.addEventListener('change', onField);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && sheetRoot.innerHTML) closeSheet(); });
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });

  /* ---------- start ---------- */
  render();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    // When a new version has been downloaded, switch to it, but never while something is being typed.
    const hadVersion = !!navigator.serviceWorker.controller;
    let updateReady = false;
    const busy = () => sheetRoot.classList.contains('open') || /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '');
    const applyUpdate = () => { if (!updateReady || busy()) return; updateReady = false; flush(); location.reload(); };
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadVersion) { updateReady = true; applyUpdate(); } });
    // Look for updates only after the app is on screen, so opening it never waits for the network.
    const start = () => navigator.serviceWorker.register('sw.js').then(reg => {
      setTimeout(() => { if (navigator.serviceWorker.controller) navigator.serviceWorker.controller.postMessage('refresh'); }, 3000);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState !== 'visible') return;
        applyUpdate();
        reg.update().catch(() => {});
      });
    }).catch(() => {});
    window.addEventListener('load', () => setTimeout(start, hadVersion ? 1000 : 0));
  }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

  let tt;
  function toast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg; el.classList.add('show');
    clearTimeout(tt); tt = setTimeout(() => el.classList.remove('show'), 1900);
  }
})();
