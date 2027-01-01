/* poles.js (31 Dec 2026): the council's poles and three helpers talk in plain Thai between sittings.
   - ลุงแนว (trend), น้องพุ่ง (momentum), ยามระวัง (risk) and the other poles explain what the price is doing now,
     the 6-hour watch, the take-profit point and the market, with the real numbers.
   - ประธาน tells the next sitting and what the last one decided, เหรัญญิก sums up the money with a clearly
     labelled estimate, ช่างตรวจ reads the latest settings back and points at values that look off, น้าเก็บเล็ก tells DCA.
   - "เพิ่งเกิด" keeps a short log in this browser: a price crossing the line, the watch nearly done, profit near the
     take-profit point, the market turning, a buy or a sale, a sitting ending, a settings change.
   Read-only: it reads a JSON copy of the page's data from window.BOT_VIEW.snap() and writes only to its own card and to
   its own localStorage keys. It never calls the database, Bitkub or any other site, and never changes settings, orders
   or the bot. If this file is missing or fails, the page and the bot work exactly as before. */
(function () {
  'use strict';
  const V = window.BOT_VIEW;
  if (!V || typeof V.snap !== 'function') return;
  const F = V.fmt || {};
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = v => (F.money ? F.money(Number(v) || 0) : '฿' + (Number(v) || 0).toFixed(2));
  const signed = v => (F.signed ? F.signed(Number(v) || 0) : (v >= 0 ? '+' : '') + money(v));
  const px = v => '฿' + (F.pshort ? F.pshort(Number(v) || 0) : String(v));
  const pct = (v, d = 1) => (v >= 0 ? '+' : '') + Number(v).toFixed(d) + '%';
  const apct = (v, d = 1) => Math.abs(Number(v)).toFixed(d) + '%';
  const base = s => String(s || '').split('_')[0];
  const hr = h => (h < 1 ? `${Math.max(1, Math.round(h * 60))} นาที` : `${(Math.round(h * 10) / 10).toString()} ชม.`);
  const bkk = ms => new Date(ms + 7 * 3600e3);
  const hm = ms => { const d = bkk(ms); return String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0') + ' น.'; };
  const dayOf = ms => bkk(ms).toISOString().slice(0, 10);
  const when = ms => { if (!ms) return ''; const d = bkk(ms); return dayOf(ms) === dayOf(Date.now()) ? hm(ms) : `${d.getUTCDate()}/${d.getUTCMonth() + 1} ${hm(ms)}`; };
  const hash = s => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  /* the same choice all day for the same subject, so a line does not change words on every refresh */
  const pick = (k, a) => a[hash(k + '|' + dayOf(Date.now())) % a.length];

  const PN = V.poles || {};
  const P = (k, n, r, ic, col) => ({ n: PN[k]?.[0] || n, r: PN[k]?.[1] || r, ic: PN[k]?.[2] || ic, col: PN[k]?.[3] || col });
  const CAST = {
    trend: P('trend', 'ลุงแนว', 'ขั้วแนวโน้ม', '🧭', '#4f7cff'),
    mom: P('mom', 'น้องพุ่ง', 'ขั้วโมเมนตัม', '🚀', '#f59e0b'),
    timing: P('timing', 'พี่จังหวะ', 'ขั้วจังหวะ', '⏱️', '#a855f7'),
    risk: P('risk', 'ยามระวัง', 'ขั้วระวังภัย', '🛡️', '#14b8a6'),
    flow: P('flow', 'เซียนกระแส', 'ขั้วกระแสเงิน', '🌊', '#0ea5c6'),
    chair: { n: 'ประธาน', r: 'ประธานสภา', ic: '🔔', col: '#64748b' },
    cash: { n: 'เหรัญญิก', r: 'ดูแลบัญชีเงิน', ic: '💰', col: '#16a34a' },
    check: { n: 'ช่างตรวจ', r: 'ตรวจค่าตั้ง', ic: '🔧', col: '#78716c' },
    dca: { n: 'น้าเก็บเล็ก', r: 'ดูแล DCA', ic: '🐷', col: '#d97706' }
  };
  const ORDER = ['check', 'cash', 'trend', 'mom', 'risk', 'chair', 'dca', 'timing', 'flow'];

  /* ---------- helpers on the snapshot ---------- */
  const sitName = st => { const id = String(st?.id || ''); return /ด่วน$/.test(id) ? id.slice(11, 16) + ' น. (รอบด่วน)' : id.slice(11, 13) + ':15 น.'; };
  const isViewSit = st => !!st && (st.urgent || /ด่วน$/.test(String(st.id))) && (st.mode ? st.mode !== 'act' : !st.trade);
  const lastSit = c => (c?.sittings || []).find(x => !isViewSit(x)) || (c?.sittings || [])[0] || null;
  const decs = st => (st?.decisions || []).filter(x => !x.scout);
  const nowPx = (s, sym, fb) => Number(s.px?.[sym]?.v) || Number(fb) || 0;
  const tradeTimes = c => { const t = Number(c?.tradeHours ?? 24); return t === 24 ? ['07:15'] : t === 12 ? ['07:15', '19:15'] : null; };
  const nextTradeTxt = c => {
    const t = tradeTimes(c); if (!t) return 'ทุกรอบประชุม';
    const d = bkk(Date.now()), m = d.getUTCHours() * 60 + d.getUTCMinutes();
    const nx = t.map(x => { const [a, b] = x.split(':').map(Number); return a * 60 + b; }).find(x => x > m);
    return nx == null ? `พรุ่งนี้ ${t[0]} น.` : `${String(Math.floor(nx / 60)).padStart(2, '0')}:${String(nx % 60).padStart(2, '0')} น.`;
  };
  /* council coins the bot holds, with the take-profit point, the same sum as tpLine in index.html */
  function councilHold(s) {
    const cfg = s.cfg || {}, out = [];
    for (const [sym, h] of Object.entries(s.det?.holdings || {})) {
      const q = Number(h.qty) || 0, cost = Number(h.cost) || 0; if (!(q > 0) || !(cost > 0)) continue;
      const avg = cost / q, p = nowPx(s, sym, Number(h.value) / q), st = (s.tp || {})[sym];
      const done = st && Number(st.scale) < 1;
      const tg = Math.max(avg, Number(st?.base_px || 0)) * (1 + Number(cfg.cTpPct || 0) / 100);
      out.push({ sym, c: base(sym), q, cost, avg, p, val: q * p, gain: (p / avg - 1) * 100, tg, need: p > 0 ? (tg / p - 1) * 100 : null, done, st });
    }
    return out;
  }
  function dcaMonth(s) {
    const m = dayOf(Date.now()).slice(0, 7);
    return (s.orders || []).filter(o => o.sg === 'dca' && o.side === 'buy' && o.status === 'filled' && o.at && dayOf(o.ft || o.at).slice(0, 7) === m).reduce((a, o) => a + (Number(o.thb) || 0), 0);
  }
  function drawdown(s) {
    const cap = Number(s.capital) || 0, pr = (Number(s.equity) || 0) - cap;
    const pk = Math.max(pr, ...(s.daily || []).map(r => Number(r.peak_profit_thb)).filter(Number.isFinite));
    return cap + pk > 0 ? Math.max(0, (pk - pr) / (cap + pk) * 100) : 0;
  }

  /* ---------- what each one says now ---------- */
  function sayNow(s) {
    const out = [], cfg = s.cfg || {}, c = s.council, live = !!c && c.engine === 'council';
    const st = lastSit(c), D = decs(st), W = Array.isArray(s.watch) ? s.watch : [];
    const shadow = c && !live ? ' (ตอนนี้สภายังประชุมเป็นเงา ผลนี้ไม่ใช้เงิน)' : '';
    const add = (who, text, o = {}) => out.push({ who, text, list: o.list || [], tone: o.tone || '', prio: o.prio ?? 2, tag: o.tag || '', foot: o.foot || '' });

    /* treasurer: the money now and an estimate */
    {
      const e = Number(s.equity) || 0, cap = Number(s.capital) || 0, pr = e - cap, det = s.det || {};
      const coins = Number(det.coin_value) > 0 ? Number(det.coin_value) : (s.held || []).reduce((a, x) => a + (Number(x.val) || 0), 0);
      const cash = Math.max(0, e - coins);
      const list = [`เงินบาท ${money(cash)} · ในเหรียญ ${money(coins)}`];
      const tv = Number(det.trend_value || 0), tc = Math.max(0, Number(det.trend_cash || 0));
      if (c && tv + tc > 0) list.push(`ส่วนของสภา ${money(tv + tc)}: อยู่ในเหรียญ ${money(tv)} รอซื้อ ${money(tc)}`);
      const H = councilHold(s);
      if (H.length && cfg.cTpOn && s.tpCols && live) {
        const part = Number(cfg.cTpPart || 0) / 100;
        const up = H.filter(h => !h.done);
        if (up.length) {
          const sell = up.reduce((a, h) => a + h.q * part * h.tg * (1 - 0.0025), 0);
          const lock = up.reduce((a, h) => a + h.q * part * (h.tg * (1 - 0.0025) - h.avg), 0);
          const val = e + up.reduce((a, h) => a + h.q * (h.tg - h.p), 0);
          list.push(`ถ้า ${up.map(h => h.c).join(', ')} ขึ้นถึงจุดขายทำกำไร (+${cfg.cTpPct}% จากต้นทุน) บอทจะขาย ${cfg.cTpPart}% ได้เงินกลับราว ${money(sell)} ล็อกกำไรราว ${signed(lock)} และพอร์ตรวมจะเป็นราว ${money(val)} (${signed(val - cap)} จากเงินที่ใส่)`);
        }
      }
      const own = W.filter(r => r.own && r.dn > 0 && r.px > 0);
      if (own.length) {
        const drop = own.reduce((a, r) => { const h = H.find(x => x.sym === r.sym); return a + (h ? h.q : 0) * Math.min(0, r.dn - r.px); }, 0);
        if (drop < -0.005) list.push(`ถ้าทุกเหรียญที่สภาถือลงไปถึงจุดเริ่มนับขาย (เส้น −${cfg.trendBuf}%) พอร์ตจะเหลือราว ${money(e + drop)} (${signed(drop)} จากตอนนี้) แล้วบอทยังรอครบเวลาเฝ้าก่อนขาย`);
      }
      const head = `เงินรวมตอนนี้ ${money(e)} จากเงินที่ใส่ ${money(cap)} ${pr >= 0 ? 'กำไร' : 'ขาดทุน'} ${signed(pr)} (${cap ? pct(pr / cap * 100, 2) : '0%'}) วันนี้ ${signed(s.today || 0)}`;
      add('cash', head, { list, tag: 'เงิน', prio: 2, foot: list.length > 2 ? 'ตัวเลขถ้าขึ้นหรือลงเป็นการคำนวณจากราคาเป้า ไม่ใช่คำสัญญา ราคาอาจไม่ไปถึงเลย และยังไม่รวมค่าธรรมเนียมรอบซื้อคืน' : '' });
    }

    /* settings checker: read the latest settings back and point at what looks off */
    {
      const n = (cfg.trendSyms || '').split(',').filter(Boolean).length || 1;
      const trade = tradeTimes(c);
      const line = [c ? `สภาดูแล ${money(cfg.gridCap)}` : `สูตรหลัก ${money(cfg.gridCap)}`, `${n} เหรียญ`, `เส้น ${cfg.trendMa} วัน`, `กันหลอก ${cfg.trendBuf}%`];
      if (c) line.push(`${c.poles || 3} ขั้ว ซื้อ ${c.needBuy} ขาย ${c.needSell} เสียง`, c.confirm ? `เฝ้าราคา ${c.confirm} ชม.` : 'ไม่เฝ้าราคา', `ซื้อขายรอบ ${trade ? trade.join(' และ ') + ' น.' : 'ทุกรอบ'}`);
      line.push(cfg.cTpOn ? `ขายทำกำไร ${cfg.cTpPart}% ที่ +${cfg.cTpPct}%` : 'ขายทำกำไรปิด', `DCA ${money(cfg.dcaMonth)}/เดือน ทุก ${cfg.dcaEvery} วัน ครั้งละ ${money(cfg.dcaBase)}`, cfg.mode === 'live' ? 'เงินจริง' : 'โหมดจำลอง');
      const warn = [], note = [];
      const cap = Number(s.capital) || 0, w = s.wallet, wOk = s.live && w && w.ok !== false && Number(w.total_thb) > 0 && (!w.at || Date.now() - Date.parse(w.at) < 3 * 3600e3);
      if (Number(cfg.dcaBase) * 0.5 <= 10) warn.push(`ยอด DCA ครั้งละ ${money(cfg.dcaBase)} ถ้าบอทปรับลงครึ่งหนึ่งจะเหลือ ${money(cfg.dcaBase * 0.5)} ไม่ถึงขั้นต่ำของ Bitkub (เกิน 10 บาท) ควรตั้งเกิน 20 บาท (ตั้งค่า > DCA)`);
      const per = Math.round(30 / Math.max(1, Number(cfg.dcaEvery) || 1));
      if (per * Number(cfg.dcaBase) > Number(cfg.dcaMonth)) warn.push(`DCA ซื้อราว ${per} ครั้งต่อเดือน ครั้งละ ${money(cfg.dcaBase)} รวม ${money(per * cfg.dcaBase)} เกินงบเดือน ${money(cfg.dcaMonth)} งบจะหมดก่อนสิ้นเดือน (ตั้งค่า > DCA)`);
      if (Number(cfg.gridCap) + Number(cfg.dcaMonth) > cap + 0.5) warn.push(`เงินสภา ${money(cfg.gridCap)} รวมงบ DCA ${money(cfg.dcaMonth)} เป็น ${money(Number(cfg.gridCap) + Number(cfg.dcaMonth))} มากกว่าเงินที่ใส่ ${money(cap)} (ตั้งค่า > เงินและความเสี่ยง)`);
      const perCoin = Number(cfg.gridCap) / Math.max(5, n);
      if (c && perCoin * 0.3 < 11) note.push(`เงินสภาต่อเหรียญราว ${money(perCoin)} ตอนตลาดแย่สภาลงเงินเหลือ 30% คือราว ${money(perCoin * 0.3)} ต่ำกว่าขั้นต่ำ 10 บาท ไม้นั้นอาจไม่ถูกส่ง`);
      if (Number(cfg.maxOrder) < 11) warn.push(`เพดานต่อไม้ ${money(cfg.maxOrder)} ต่ำกว่าขั้นต่ำ Bitkub บอทจะส่งคำสั่งไม่ได้ (ตั้งค่า > เงินและความเสี่ยง)`);
      if (s.killed) warn.push('บอทหยุดซื้อขายอยู่ ถ้าไม่ได้ตั้งใจ เปิดได้ที่ปุ่มหยุดบอทด้านบน');
      if (c && !live && cfg.cTpOn) note.push('ขายทำกำไรของสภาเปิดอยู่ แต่สภายังไม่ได้คุมเงิน จุดขายนี้จึงยังไม่ทำงาน');
      if (s.live && cfg.mode !== 'live') note.push('ตอนนี้ยังเป็นโหมดจำลอง บอทยังไม่ใช้เงินจริง');
      if (wOk) {
        const real = Number(w.total_thb), gap = real - (Number(s.equity) || 0);
        if (cfg.mode === 'live' && Math.abs(gap) > Math.max(20, real * 0.03)) warn.push(`ยอดจริงใน Bitkub ${money(real)} ต่างจากที่บอทนับ ${money(s.equity)} อยู่ ${signed(gap)} ถ้าไม่ได้ฝากหรือถอนเอง ลองดูการ์ดตรวจยอดในแท็บพร้อมเทรดจริง`);
        if (cfg.mode === 'live' && cap > real * 1.25 + 20) warn.push(`เงินที่ใส่ที่บอทนับ ${money(cap)} สูงกว่ายอดจริงใน Bitkub ${money(real)} มาก อาจบันทึกเงินเติมซ้ำ หรือทุนเริ่มต้นสูงไป (ตั้งค่า > เงินและความเสี่ยง และการ์ดเงินที่ใส่ในหน้าภาพรวม)`);
        if (cfg.mode === 'live') {
          const have = {}; (w.rows || []).forEach(r => { have[String(r.coin).toUpperCase()] = (Number(r.available) || 0) + (Number(r.reserved) || 0); });
          const book = {}; (s.held || []).forEach(x => { book[x.c] = (book[x.c] || 0) + (Number(x.q) || 0); });
          const wAt = Date.parse(w.at) || 0;
          // a coin traded after the last balance read is not compared: the bot reads Bitkub again right after a fill
          const after = {}; (s.orders || []).forEach(o => { if (!o.paper && o.status === 'filled' && Number(o.at) > wAt - 60e3) after[String(o.c).toUpperCase()] = true; });
          const wait = [];
          for (const [k, q] of Object.entries(book)) { const r = have[k] || 0; if (q > r * 1.02 + 1e-9 && (q - r) * nowPx(s, k + '_THB', 0) > 1) { if (after[k]) { wait.push(k); continue; } warn.push(`บัญชีบอทคิดว่าถือ ${k} ${+q.toPrecision(5)} แต่ใน Bitkub มี ${+r.toPrecision(5)} (อ่านยอดเมื่อ ${hm(wAt)}) ถ้าคุณไม่ได้ขายหรือถอน ${k} เองที่ Bitkub ให้หยุดบอทแล้วเทียบยอดในแอป Bitkub`); } }
          if (wait.length) note.push(`${wait.join(' ')} เพิ่งซื้อขายหลังอ่านยอด Bitkub ครั้งล่าสุด (${hm(wAt)}) ยังเทียบไม่ได้ บอทจะอ่านยอดใหม่ภายในไม่กี่นาที`);
          const tc = Math.max(0, Number(s.det?.trend_cash || 0)), thb = Number(w.thb_available);
          if (live && Number.isFinite(thb) && tc > thb + 5) warn.push(`สภาคิดว่ามีเงินบาทรอซื้อ ${money(tc)} แต่ใน Bitkub ว่างอยู่ ${money(thb)} ถ้าสภาเคาะซื้อจะซื้อได้ไม่ครบ`);
        }
      }
      const dep = (s.flows || []).filter(f => f.kind === 'deposit');
      for (let i = 0; i < dep.length; i++) for (let j = i + 1; j < dep.length; j++) {
        if (Math.abs(Number(dep[i].thb) - Number(dep[j].thb)) < 0.01 && Math.abs(Date.parse(dep[i].at) - Date.parse(dep[j].at)) < 2 * 864e5) { warn.push(`บันทึกเงินเติม ${money(dep[i].thb)} ไว้ 2 ครั้งในวันใกล้กัน ถ้าเติมจริงครั้งเดียว ให้ลบรายการที่ซ้ำในการ์ดเงินที่ใส่ หน้าภาพรวม`); i = dep.length; break; }
      }
      if (dep.some(f => Math.abs(Number(f.thb) - Number(cfg.total)) < 0.01 && Number(cfg.total) > 0)) note.push(`มีเงินเติม ${money(cfg.total)} เท่ากับทุนเริ่มต้นพอดี ถ้าเป็นก้อนเดียวกัน เงินที่ใส่จะถูกนับ 2 รอบ`);
      const head = `ตั้งค่าล่าสุดเป็นแบบนี้ครับ ${line.join(' · ')}`;
      const tail = warn.length ? `มี ${warn.length} ข้อที่ดูไม่ตรง ลองเช็กดูครับ` : pick('ok', ['ช่างไล่ดูแล้ว ตัวเลขเข้ากันดี ถ้าตรงกับที่ตั้งใจก็ไม่ต้องแก้อะไร', 'ค่าทั้งหมดเข้ากันดี ถ้าไม่ตรงกับที่ตั้งใจ แก้ได้ในหน้าตั้งค่า']);
      add('check', head + ' ' + tail, { list: [...warn.map(t => '⚠ ' + t), ...note], tone: warn.length ? 'warn' : '', prio: warn.length ? 1 : 3, tag: 'ค่าตั้ง' });
    }

    /* trend pole: the line and the watch, coin by coin (the ones that matter most) */
    if (c && W.length) {
      const conf = Number(c.confirm) || 0;
      const rank = r => (r.h != null ? 0 : r.side === 'sell' ? Math.abs(r.px / r.dn - 1) : Math.abs(r.up / r.px - 1)) + (r.h != null ? 0 : 1);
      const top = [...W].filter(r => r.px > 0).sort((a, b) => rank(a) - rank(b)).slice(0, 2);
      for (const r0 of top) {
        const r = conf ? r0 : { ...r0, h: null, left: null };
        const cn = base(r.sym), gap = (r.px / r.ma - 1) * 100;
        let t, tone = '', prio = 2;
        if (r.side === 'buy') {
          if (r.h != null && r.block) t = `${cn} ยืนเหนือเส้น ${cfg.trendMa} วันมา ${hr(r.h)} แล้ว แต่ยังไม่ซื้อ เพราะ${r.block} ลุงขอรอให้ทุกอย่างพร้อมก่อน`;
          else if (r.h != null && r.left > 0) { t = `${cn} ยืนเหนือเส้นมา ${hr(r.h)} ถ้ายืนได้อีก ${hr(r.left)} (ราว ${hm(Date.now() + r.left * 3600e3)}) บอทจะซื้อ ลุงให้รอครบ ${conf} ชม. เพราะขึ้นแป๊บเดียวแล้วร่วงกลับก็มีบ่อย`; if (r.left <= 1) { tone = 'good'; prio = 1; } }
          else if (r.h != null) { t = `${cn} ยืนเหนือเส้นครบ ${conf} ชม. แล้ว ถ้าราคายังอยู่เหนือเส้น บอทจะซื้อในนาทีถัดไป`; tone = 'good'; prio = 1; }
          else if (r.px > r.up) t = `${cn} เพิ่งขึ้นเหนือจุดซื้อ ${px(r.up)} ลุงเริ่มนับเวลาในนาทีถัดไป`;
          else t = `${cn} ยังต่ำกว่าจุดซื้อ ${px(r.up)} (เส้น ${px(r.ma)} +${cfg.trendBuf}%) อีก ${apct(r.up / r.px * 100 - 100)} ตอนนี้ ${px(r.px)} ${gap >= 0 ? 'เหนือ' : 'ใต้'}เส้น ${apct(gap)} ${pick('tb' + cn, ['ลุงยังไม่รีบ ทางยังไม่ชัด', 'ใจเย็นไว้ ให้ราคาพิสูจน์ตัวเองก่อน'])}${r.block ? ` และ${r.block}` : ''}`;
        } else {
          if (r.h != null && r.left > 0) { t = `${cn} ที่ถืออยู่หลุดใต้เส้นมา ${hr(r.h)} ถ้ายังอยู่ใต้อีก ${hr(r.left)} (ราว ${hm(Date.now() + r.left * 3600e3)}) บอทจะขาย ลุงไม่อยากขายเพราะตกใจแค่แป๊บเดียว จึงรอให้ครบ ${conf} ชม.`; tone = 'warn'; prio = r.left <= 1 ? 1 : 2; }
          else if (r.h != null) { t = `${cn} อยู่ใต้เส้นครบ ${conf} ชม. แล้ว ถ้ายังอยู่ใต้ บอทจะขายในนาทีถัดไป`; tone = 'warn'; prio = 1; }
          else { const g = (r.px / r.dn - 1) * 100; t = g < 3 ? `${cn} ที่ถืออยู่ ใกล้จุดเริ่มนับขาย ${px(r.dn)} แล้ว เหลืออีก ${apct(g)} ถ้าหลุด ลุงจะเริ่มนับ ${conf} ชม.` : `${cn} ที่ถืออยู่ ${px(r.px)} ยังสูงกว่าจุดเริ่มนับขาย ${px(r.dn)} อยู่ ${apct(g)} ${pick('ts' + cn, ['ทางยังขึ้น ลุงถือต่อสบายใจ', 'เส้นยังรับอยู่ ลุงว่าถือไปก่อน'])}`; if (g < 3) tone = 'warn'; }
        }
        add('trend', t + (r0 === top[0] ? shadow : ''), { tone, prio, tag: 'เส้นและเวลาเฝ้า' });
      }
    }

    /* momentum pole: profit against the take-profit point, and the biggest mover since the sitting */
    if (c) {
      const H = councilHold(s), list = [];
      let t = '', tone = '', prio = 2;
      if (H.length && cfg.cTpOn && s.tpCols) {
        const live2 = live ? '' : ' (สภายังไม่คุมเงิน จุดนี้ยังไม่ทำงาน)';
        const open = H.filter(h => !h.done).sort((a, b) => (a.need ?? 1e9) - (b.need ?? 1e9));
        const h = open[0];
        if (h && h.need != null && h.need <= 0) { t = `${h.c} ถึงจุดขายทำกำไรแล้ว! ${pct(h.gain)} จากต้นทุน บอทจะขาย ${cfg.cTpPart}% ในนาทีถัดๆ ไป แล้วเก็บที่เหลือวิ่งต่อ${live2}`; tone = 'good'; prio = 1; }
        else if (h) { t = `${h.c} ตอนนี้ ${pct(h.gain)} จากต้นทุน จุดขายทำกำไรอยู่ที่ ${px(h.tg)} (+${cfg.cTpPct}%) อีก ${apct(h.need)} ${h.need < 5 ? 'ใกล้มากแล้ว น้องลุ้นอยู่!' : h.need < 12 ? 'มาครึ่งทางแล้ว ไปต่อ!' : 'ยังอีกไกล ใจเย็นๆ ก่อน'}${live2}`; if (h.need < 5) { tone = 'good'; prio = 1; } }
        open.slice(1).forEach(x => list.push(`${x.c} ${pct(x.gain)} อีก ${x.need != null ? apct(Math.max(0, x.need)) : '-'} ถึงจุดขาย ${px(x.tg)}`));
        H.filter(x => x.done).forEach(x => list.push(`${x.c} ขายทำกำไรไปแล้ว ${Math.round((1 - Number(x.st.scale)) * 100)}%${Number(cfg.cTpDip) > 0 && x.st.sold_px ? ` ถ้าราคาย่อถึง ${px(Number(x.st.sold_px) * (1 - cfg.cTpDip / 100))} บอทซื้อคืน` : ''}`));
      } else if (H.length && !cfg.cTpOn) t = 'ขายทำกำไรของสภาปิดอยู่ เหรียญที่ถือจะขายเมื่อหลุดเส้นอย่างเดียว';
      const mv = D.map(x => ({ c: base(x.symbol), d: Number(x.close) > 0 ? (nowPx(s, x.symbol, 0) / Number(x.close) - 1) * 100 : null })).filter(x => x.d != null && nowPx(s, x.c + '_THB', 0) > 0).sort((a, b) => Math.abs(b.d) - Math.abs(a.d))[0];
      if (mv && Math.abs(mv.d) >= 1) list.push(`ตั้งแต่ประชุมรอบ ${sitName(st)} ${mv.c} ขยับแรงสุด ${pct(mv.d)} ${mv.d > 0 ? 'แรงส่งมา!' : 'แรงส่งหายไปหน่อย'}`);
      const mr = D.map(x => (x.votes || []).find(v => v.pole === 'mom')).find(Boolean);
      if (!t && mr) { const d0 = D.find(x => (x.votes || []).includes(mr)); t = `รอบ ${sitName(st)} น้องโหวต ${mr.vote === 'buy' ? 'ซื้อ' : mr.vote === 'sell' ? 'ขาย' : 'รอดู'} ${base(d0?.symbol)} เพราะ ${mr.why}`; }
      if (t || list.length) add('mom', t || 'ยังไม่มีเหรียญที่สภาถือ น้องรอแรงส่งรอบหน้า!', { list, tone, prio, tag: 'กำไร' });
    }

    /* risk pole: market, today's loss, drawdown, the brake, Bitkub calls, the bot's heartbeat */
    {
      const list = [], warn = [];
      const dw = D.find(x => x.watch)?.watch, btc = D.find(x => x.symbol === 'BTC_THB');
      if (btc && Number(btc.ma) > 0) { const b = nowPx(s, 'BTC_THB', btc.close), g = (b / Number(btc.ma) - 1) * 100; list.push(`BTC ${g >= 0 ? 'อยู่เหนือ' : 'อยู่ใต้'}เส้น ${apct(g)} ${g >= 0 ? 'ตลาดรวมยังพอไหว' : 'ตลาดรวมเริ่มอ่อน'}`); }
      if (dw?.pause && c?.chair !== 'off') warn.push(`ตอนประชุมรอบ ${sitName(st)} ตลาดรวมแย่ (BTC หลุดเส้นและเหรียญส่วนใหญ่อยู่ใต้เส้น) ประธานจึงพักการซื้อจนกว่าตลาดจะดีขึ้น ยามว่าถือเงินบาทรอดีแล้ว`);
      if (dw && Number(dw.mkt) > 0 && Number(dw.mkt) < 1 && c?.mktVol) list.push(`ตอนนี้สภาลงเงิน ${Math.round(Number(dw.mkt) * 100)}% ของขนาดปกติ เพราะตลาดรวมยังไม่แข็ง`);
      const cap = Number(s.capital) || 0, lim = cap * Number(cfg.dailyLoss || 0) / 100, used = Math.max(0, -(Number(s.today) || 0));
      if (lim > 0) { const u = used / lim * 100; (u >= 50 ? warn : list).push(`ขาดทุนวันนี้ ${money(used)} จากเพดาน ${money(lim)} (${Math.round(u)}%)${u >= 100 ? ' ถึงเพดานแล้ว บอทหยุดซื้อเอง' : u >= 50 ? ' ยามขอเตือนไว้ก่อน' : ''}`); }
      const dd = drawdown(s); if (dd > 0.05) (dd >= Number(cfg.maxDD) * 0.6 ? warn : list).push(`ลงจากจุดสูงสุด ${dd.toFixed(1)}% จากเพดาน ${cfg.maxDD}%`);
      if (s.brake?.on) warn.push('เบรกพอร์ตเปิดอยู่ บอทไม่ซื้อเพิ่มจนกว่าจะปลด');
      if ((s.apiBad || []).length) warn.push(`เรียก Bitkub ไม่สำเร็จ ${(s.apiBad || []).length} จุด ดูการ์ดการเชื่อมต่อในแท็บพร้อมเทรดจริง`);
      const tick = (s.runs || []).find(x => x.fn === 'bot-tick'), age = tick ? (Date.now() - Date.parse(tick.started_at)) / 60e3 : null;
      if (s.live && age != null && age > 10 && !s.killed) warn.push(`บอทไม่ได้รันมา ${Math.round(age)} นาที ปกติรันทุกนาที ลองดูแท็บระบบบอท`);
      if (s.check?.warnings?.length && cfg.mode === 'live') warn.push('ยอดจริงใน Bitkub ไม่ตรงกับที่บอทคิด ดูการ์ดตรวจยอดในแท็บพร้อมเทรดจริง');
      const t = warn.length ? warn[0] : pick('rk', ['ยามเฝ้าอยู่ ตอนนี้ยังไม่มีอะไรน่าห่วง', 'รอบนี้ยังเรียบร้อยดี ยามยังเฝ้าต่อ']);
      add('risk', t, { list: [...warn.slice(1).map(x => '⚠ ' + x), ...list], tone: warn.length ? 'warn' : '', prio: warn.length ? 1 : 3, tag: 'ความเสี่ยง' });
    }

    /* the chair: next sitting, what the last one decided */
    if (c) {
      const ns = s.nextSit, list = [];
      const isTrade = tradeTimes(c) ? tradeTimes(c).includes(String(ns?.h).padStart(2, '0') + ':15') : true;
      let t = ns ? `ประชุมรอบถัดไป ${String(ns.h).padStart(2, '0')}:15 น. (อีก ${Math.floor(ns.mins / 60)} ชม. ${ns.mins % 60} นาที) ${isTrade ? 'เป็นรอบซื้อขาย' : `เป็นรอบดูอย่างเดียว รอบซื้อขายถัดไปคือ ${nextTradeTxt(c)}`}` : '';
      if (live && c.confirm) t += ` ระหว่างนี้ถ้าราคายืนเหนือหรือใต้เส้นครบ ${c.confirm} ชม. บอทซื้อขายเองได้`;
      if (!live) t += ' ตอนนี้สภาประชุมเป็นเงา ยังไม่ใช้เงิน';
      if (st) {
        const by = k => D.filter(x => k.includes(x.verdict)).map(x => base(x.symbol));
        const parts = [[['buy', 'add'], 'เคาะซื้อ'], [['sell'], 'เคาะขาย'], [['keep'], 'ถือต่อ'], [['wait'], 'ยังไม่ซื้อ']].map(([k, n]) => by(k).length ? `${n} ${by(k).join(', ')}` : '').filter(Boolean);
        list.push(`รอบ ${sitName(st)} มติ: ${parts.join(' · ') || 'ไม่มีเหรียญให้โหวต'}`);
      }
      if (s.meet) { t = `${s.meet.t} ${s.meet.s}`; }
      add('chair', t, { list, prio: s.meet ? 1 : 3, tag: 'ประชุม' });
    }

    /* the DCA saver */
    {
      const used = dcaMonth(s), left = Math.max(0, Number(cfg.dcaMonth) - used);
      const dh = (s.dcaHold || []).filter(h => Number(h.q) > 0), cost = dh.reduce((a, h) => a + Number(h.cost || 0), 0), val = dh.reduce((a, h) => a + Number(h.val || 0), 0);
      const list = [`เดือนนี้ใช้ไป ${money(used)} จากงบ ${money(cfg.dcaMonth)} เหลือ ${money(left)}`];
      if (dh.length) list.push(`DCA ถือ ${dh.map(h => h.c).join(', ')} ต้นทุน ${money(cost)} ตอนนี้ ${money(val)} (${signed(val - cost)})`);
      if (cfg.dcaRec && s.pocket != null && s.pocket > 0.005) list.push(`เงินที่ DCA ขายทำกำไรได้ ${money(s.pocket)} รอเอาไปซื้อรอบถัดไป`);
      if (Number(cfg.dcaTpPct) > 0) list.push(`ขายบางส่วน ${cfg.dcaSellShare}% เมื่อราคาสูงกว่าราคาเฉลี่ยที่ซื้อไว้ ${cfg.dcaTpPct}%`);
      add('dca', `ซื้อสะสมรอบหน้า ${s.nextDca || '-'} 09:00 น. ครั้งละราว ${money(cfg.dcaBase)} ถ้าราคาต่ำกว่าค่าเฉลี่ย ${cfg.ma} วัน น้าจะซื้อมากขึ้น (สูงสุด 2 เท่า) ${pick('dc', ['ค่อยๆ เก็บ ไม่ต้องรีบ', 'เก็บทีละนิด นานไปก็เยอะเอง'])}`, { list, prio: 3, tag: 'DCA' });
    }
    return out.sort((a, b) => a.prio - b.prio || ORDER.indexOf(a.who) - ORDER.indexOf(b.who));
  }

  /* ---------- what just happened: compare with the last look, kept in this browser ---------- */
  const LKEY = 'bitkub-bot-poles-v1', UKEY = 'bitkub-bot-poles-ui';
  const load = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } };
  const CFGK = { gridCap: ['เงินสภา', v => money(v)], trendMa: ['เส้น', v => v + ' วัน'], trendBuf: ['กันหลอก', v => v + '%'], engine: ['ผู้คุมเงิน', v => ({ line: 'เส้นเดียว', lines: 'สภาเส้น', council: 'สภาบอท', council3: 'สภา 3 ขั้ว' }[v] || v)], cTpOn: ['ขายทำกำไร', v => v ? 'เปิด' : 'ปิด'], cTpPct: ['จุดขายทำกำไร', v => '+' + v + '%'], cTpPart: ['สัดส่วนขายทำกำไร', v => v + '%'], dcaMonth: ['งบ DCA', v => money(v)], dcaEvery: ['DCA ทุก', v => v + ' วัน'], dcaBase: ['DCA ครั้งละ', v => money(v)], mode: ['โหมด', v => v === 'live' ? 'เงินจริง' : 'จำลอง'], needBuy: ['เสียงซื้อ', v => v], needSell: ['เสียงขาย', v => v], confirm: ['เฝ้าราคา', v => v + ' ชม.'], tradeHours: ['รอบซื้อขาย', v => v === 24 ? '07:15' : v === 12 ? '07:15, 19:15' : 'ทุกรอบ'] };

  function events(s, mem, first) {
    const ev = [], now = Date.now(), cfg = s.cfg || {}, c = s.council, live = !!c && c.engine === 'council';
    const prev = mem.prev || {}, next = {};
    const E = (who, text, t, tone = '', key = '') => ev.push({ who, text, t: t || now, tone, key });
    /* line crossings and the watch clock */
    for (const r of (Array.isArray(s.watch) ? s.watch : [])) {
      if (!(r.px > 0)) continue;
      const cn = base(r.sym), zone = r.px > r.up ? 'up' : r.px < r.dn ? 'dn' : 'band', k = 'w:' + r.sym;
      next[k] = zone + (r.own ? '+' : '');
      const was = prev[k]?.replace('+', ''), since = r.h != null && c?.confirm ? now - r.h * 3600e3 : now;
      if (first) { if (r.h != null && c?.confirm) E('trend', r.side === 'buy' ? `${cn} ขึ้นเหนือจุดซื้อ ${px(r.up)} ลุงเริ่มนับเวลาเฝ้าราคา` : `${cn} หลุดใต้จุดเริ่มนับขาย ${px(r.dn)} ลุงเริ่มนับเวลาก่อนขาย`, since, r.side === 'buy' ? '' : 'warn', k + since); }
      else if (was && was !== zone) {
        if (zone === 'up') E('trend', `${cn} เพิ่งขึ้นเหนือเส้น ${cfg.trendMa} วัน +${cfg.trendBuf}% (${px(r.up)}) ราคาตอนนี้ ${px(r.px)} ${r.own ? 'ของที่ถืออยู่ปลอดภัยขึ้น' : `ลุงเริ่มนับเวลา ถ้ายืนได้ครบ ${c?.confirm || 0} ชม. บอทจะซื้อ${r.block ? ` (แต่ตอนนี้${r.block})` : ''}`}`, since, 'good', k);
        else if (zone === 'dn') E('trend', `${cn} หลุดใต้เส้น −${cfg.trendBuf}% (${px(r.dn)}) ราคาตอนนี้ ${px(r.px)} ${r.own ? `ลุงเริ่มนับเวลา ถ้ายังอยู่ใต้ครบ ${c?.confirm || 0} ชม. บอทจะขาย` : 'ยังไม่ได้ถือ ไม่ต้องทำอะไร'}`, since, r.own ? 'warn' : '', k);
        else E('trend', was === 'up' ? `${cn} ถอยกลับมาใกล้เส้นแล้ว (${px(r.px)}) ${r.own ? '' : 'นาฬิกาเฝ้าซื้อเริ่มนับใหม่'}` : `${cn} ดีดกลับขึ้นมาใกล้เส้นแล้ว (${px(r.px)}) ${r.own ? 'นาฬิกาขายหยุดนับ ลุงโล่งใจ' : ''}`, now, '', k);
      }
      const lk = 'l:' + r.sym, lb = r.left == null ? '' : r.left <= 0 ? 'due' : r.left <= 1 ? 'soon' : '';
      next[lk] = lb;
      if (!first && lb && prev[lk] !== lb && !r.block) E(r.side === 'buy' ? 'trend' : 'risk', lb === 'due' ? `${cn} ครบเวลาเฝ้า ${c?.confirm} ชม. แล้ว บอทจะ${r.side === 'buy' ? 'ซื้อ' : 'ขาย'}ในนาทีถัดไปถ้าราคายังอยู่${r.side === 'buy' ? 'เหนือ' : 'ใต้'}เส้น` : `${cn} เหลืออีกไม่ถึงชั่วโมงก็ครบ ${c?.confirm} ชม. (ราว ${hm(now + r.left * 3600e3)}) ถ้ายังอยู่${r.side === 'buy' ? 'เหนือ' : 'ใต้'}เส้น บอทจะ${r.side === 'buy' ? 'ซื้อ' : 'ขาย'}${live ? '' : ' (แบบเงา)'}`, now, r.side === 'buy' ? 'good' : 'warn', lk);
    }
    /* take-profit point */
    if (cfg.cTpOn && s.tpCols) for (const h of councilHold(s)) {
      const k = 'tp:' + h.sym, b = h.done ? 'done' : h.need != null && h.need <= 0 ? 'hit' : h.need != null && h.need < 5 ? 'near' : '';
      next[k] = b;
      if (!first && b && prev[k] !== b && (b !== 'near' || prev[k] !== 'hit')) E('mom', b === 'hit' ? `${h.c} แตะจุดขายทำกำไร ${px(h.tg)} แล้ว! (${pct(h.gain)} จากต้นทุน) บอทจะขาย ${cfg.cTpPart}%` : b === 'near' ? `${h.c} ใกล้จุดขายทำกำไรแล้ว อีก ${apct(h.need)} (${px(h.tg)}) น้องลุ้นอยู่!` : `${h.c} ขายทำกำไรไปส่วนหนึ่งแล้ว ที่เหลือเก็บไว้วิ่งต่อ`, now, 'good', k);
    }
    /* market, brake, stop, Bitkub calls */
    const dw = decs(lastSit(c)).find(x => x.watch)?.watch;
    const flag = (k, v, on, off, who = 'risk') => { next[k] = v ? 1 : 0; if (!first && prev[k] != null && !!prev[k] !== !!v) E(who, v ? on : off, now, v ? 'warn' : 'good', k); else if (first && v) E(who, on, now, 'warn', k); };
    if (c) flag('mkt', dw?.pause && c.chair !== 'off', 'ประชุมล่าสุดเห็นว่าตลาดรวมแย่ (BTC หลุดเส้นและเหรียญส่วนใหญ่อยู่ใต้เส้น) ประธานพักการซื้อ ยามว่าถือเงินบาทรอก่อน', 'ตลาดรวมกลับมาดีขึ้นแล้ว ประธานเลิกพักการซื้อ');
    flag('brake', s.brake?.on, 'เบรกพอร์ตเปิดแล้ว บอทหยุดซื้อเพิ่ม', 'ปลดเบรกพอร์ตแล้ว บอทกลับมาซื้อได้ตามกติกา');
    flag('kill', s.killed, 'บอทหยุดซื้อขายอยู่', 'บอทกลับมาซื้อขายแล้ว', 'chair');
    flag('api', (s.apiBad || []).length > 0, 'เรียก Bitkub ไม่สำเร็จบางจุด ยามจะเฝ้าดูต่อ ดูการ์ดการเชื่อมต่อในแท็บพร้อมเทรดจริง', 'การเชื่อมต่อ Bitkub กลับมาปกติแล้ว');
    {
      const cap = Number(s.capital) || 0, lim = cap * Number(cfg.dailyLoss || 0) / 100, u = lim > 0 ? Math.max(0, -(Number(s.today) || 0)) / lim * 100 : 0;
      const b = u >= 100 ? 3 : u >= 80 ? 2 : u >= 50 ? 1 : 0; next.loss = b + '|' + dayOf(now);
      const pb = String(prev.loss || '').split('|'); if (!first && b > 0 && (pb[1] !== dayOf(now) || Number(pb[0]) < b)) E('risk', `ขาดทุนวันนี้ใช้เพดานไป ${Math.round(u)}% แล้ว (${money(Math.max(0, -(s.today || 0)))} จาก ${money(lim)})${b === 3 ? ' บอทหยุดซื้อเองจนถึงพรุ่งนี้' : ' ยามขอเตือนไว้ก่อน'}`, now, 'warn', 'loss');
    }
    /* a sitting ended */
    {
      const st = (c?.sittings || [])[0];
      if (st) {
        next.sit = st.id;
        if ((first || prev.sit !== st.id) && Date.now() - Date.parse(st.at) < 26 * 3600e3) {
          const D = decs(st), by = k => D.filter(x => k.includes(x.verdict)).map(x => base(x.symbol));
          const parts = [[['buy', 'add'], 'เคาะซื้อ'], [['sell'], 'เคาะขาย'], [['keep'], 'ถือต่อ'], [['wait'], 'ยังไม่ซื้อ']].map(([k, n]) => by(k).length ? `${n} ${by(k).join(', ')}` : '').filter(Boolean);
          const top = D.find(x => x.verdict === 'buy' || x.verdict === 'add' || x.verdict === 'sell') || D[0];
          E('chair', `ประชุมรอบ ${sitName(st)} จบแล้ว ${parts.join(' · ') || 'ไม่มีเหรียญให้โหวต'}${top?.chair ? ` · ${base(top.symbol)}: ${top.chair}` : ''}${st.trade ? '' : ' (รอบนี้ไม่ซื้อขาย)'}`, Date.parse(st.at), '', 'sit:' + st.id);
        }
      }
    }
    /* buys and sales */
    const seen = new Set(mem.seen || []), seenNext = [];
    for (const o of (s.orders || []).slice(0, 40)) {
      const id = String(o.id ?? [o.c, o.side, o.thb, o.p, o.sg].join(':')); seenNext.push(id);
      if (seen.has(id) && seen.has(id + '|' + o.status)) continue;
      const t = o.ft || o.at, fresh = Date.now() - t < (first ? 24 : 72) * 3600e3;
      seenNext.push(id + '|' + o.status);
      if (!fresh) continue;
      if (o.status === 'filled') {
        if (seen.has(id + '|filled')) continue;
        const tp = /ทำกำไร/.test(o.why || ''), back = /ซื้อคืน/.test(o.why || '');
        const who = o.sg === 'dca' ? 'dca' : tp || back ? 'mom' : 'chair';
        const what = `${o.side === 'buy' ? 'ซื้อ' : 'ขาย'} ${o.c} ${money(o.thb)}${o.p > 0 ? ` ที่ราคา ${px(o.p)}` : ''}`;
        const why = String(o.why || '').split(' · ')[0].slice(0, 140);
        E(who, `${o.sg === 'dca' ? 'น้า' : tp ? 'ขายทำกำไรแล้ว! ' : back ? 'ซื้อคืนส่วนที่ขายทำกำไร ' : 'สภา'}${what}${why ? ` เหตุผล: ${why}` : ''}${o.paper ? ' (จำลอง)' : ''}`, t, tp ? 'good' : '', 'o:' + id);
      } else if (['error', 'rejected'].includes(o.status) && !seen.has(id + '|' + o.status)) E('risk', `คำสั่ง${o.side === 'buy' ? 'ซื้อ' : 'ขาย'} ${o.c} ${money(o.thb)} ไม่สำเร็จ (${o.st || o.status}) ยามบันทึกไว้แล้ว ดูรายละเอียดในหน้ารายการซื้อขาย`, t, 'warn', 'o:' + id);
    }
    /* settings changed */
    {
      const cur = {}; for (const k of Object.keys(CFGK)) cur[k] = ['needBuy', 'needSell', 'confirm', 'tradeHours'].includes(k) ? c?.[k] ?? null : cfg[k] ?? null;
      next.cfg = cur;
      if (!first && prev.cfg) {
        const d = Object.keys(CFGK).filter(k => prev.cfg[k] != null && cur[k] != null && String(prev.cfg[k]) !== String(cur[k])).map(k => `${CFGK[k][0]} ${CFGK[k][1](prev.cfg[k])} → ${CFGK[k][1](cur[k])}`);
        if (d.length) E('check', `ค่าตั้งเปลี่ยนแล้ว: ${d.join(' · ')} ถ้าไม่ได้ตั้งใจเปลี่ยน แก้กลับได้ในหน้าตั้งค่า`, now, '', 'cfg');
      }
    }
    if (first) E('chair', 'ต่อจากนี้ขั้วสภาจะเล่าเรื่องระหว่างรอบตรงนี้ เช่น ราคาข้ามเส้น ใกล้ครบเวลาเฝ้า ใกล้จุดขายทำกำไร ตลาดรวมเปลี่ยน หรือมีการซื้อขาย', now, '', 'hello');
    return { ev, next, seen: [...new Set(seenNext)].slice(-200) };
  }

  /* ---------- the card ---------- */
  const OPEN = new Set();
  let busy = false, lastHtml = '';
  function bubble(m, time) {
    const p = CAST[m.who] || CAST.chair;
    const tone = m.tone === 'warn' ? '<span class="tag sell">ควรดู</span>' : m.tone === 'good' ? '<span class="tag buy">ข่าวดี</span>' : '';
    const list = (m.list || []).length ? `<ul class="pl-ul">${m.list.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '';
    return `<div class="fmsg${m.dim ? ' dim' : ''}"><span class="pav" style="background:${esc(p.col)}" aria-hidden="true">${esc(p.ic)}</span><div class="fb"><b>${esc(p.n)}</b> <span class="small pl-r">${esc(p.r)}${m.tag ? ' · ' + esc(m.tag) : ''}${time ? ' · ' + esc(time) : ''}</span> ${tone}<span>${esc(m.text)}</span>${list}${m.foot ? `<span class="small pl-f">${esc(m.foot)}</span>` : ''}</div></div>`;
  }
  function css() {
    if (document.getElementById('pl-css')) return;
    const st = document.createElement('style'); st.id = 'pl-css';
    st.textContent = `#polesCard .pl-h{font-size:12px;color:var(--mute);margin:12px 0 6px;font-weight:600}
#polesCard .pl-list{display:flex;flex-direction:column;gap:10px}
#polesCard .pl-ul{margin:6px 0 0;padding-left:18px;font-size:13px}
#polesCard .pl-ul li{margin:2px 0}
#polesCard .fmsg .fb .pl-r{display:inline;margin:0}
#polesCard .fmsg .fb .pl-f{display:block;margin-top:6px}
#polesCard .fmsg .fb>span:not(.small):not(.tag){display:block;margin-top:2px}
#polesCard .pl-top{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
#polesCard .pl-chip{min-height:30px;font-size:13px;padding:2px 10px;border-radius:99px}
#polesCard .pl-chip.on{background:color-mix(in srgb,var(--acc) 18%,transparent);border-color:var(--acc);color:var(--acc)}
#polesCard details>summary{cursor:pointer;color:var(--acc);font-size:13px;margin-top:8px}
#polesCard.pl-min .pl-body{display:none}
@media (max-width:600px){#polesCard .fmsg .fb{max-width:calc(100% - 40px)}}`;
    document.head.appendChild(st);
  }
  function run() {
    if (busy) return; busy = true;
    try {
      const el = document.getElementById('polesCard'); if (!el) return;
      const s = V.snap(); if (!s || !s.loggedIn) { el.hidden = true; return; }
      css();
      const mode = s.live ? 'live' : 'demo';
      let mem = load(LKEY); if (!mem || mem.v !== 1 || mem.mode !== mode) mem = { v: 1, mode, prev: null, seen: [], log: [] };
      const first = !mem.prev;
      const r = events(s, mem, first);
      const log = mem.log || [];
      for (const e of r.ev) { if (e.key && log.some(x => x.key === e.key && Math.abs(x.t - e.t) < 30 * 60e3 && x.text === e.text)) continue; if (e.key && e.key.startsWith('o:') && log.some(x => x.key === e.key)) continue; if (e.key && e.key.startsWith('sit:') && log.some(x => x.key === e.key)) continue; log.push(e); }
      log.sort((a, b) => b.t - a.t);
      mem.log = log.filter(x => Date.now() - x.t < 3 * 864e5).slice(0, 40); mem.prev = r.next; mem.seen = r.seen;
      save(LKEY, mem);
      const ui = load(UKEY) || {}; const min = !!ui.min, quiet = !!ui.quiet;
      const now = sayNow(s), shown = quiet ? now.filter(m => m.prio === 1) : now;
      const nWarn = now.filter(m => m.tone === 'warn').length;
      const head = now.slice(0, 3);
      const nowA = (quiet ? shown : head), nowB = quiet ? [] : now.slice(3);
      const ev = quiet ? mem.log.filter(e => e.tone) : mem.log;
      const evA = ev.slice(0, 5), evB = ev.slice(5);
      const det = (k, label, inner) => inner ? `<details data-k="${k}"${OPEN.has(k) ? ' open' : ''}><summary>${esc(label)}</summary><div class="pl-list" style="margin-top:8px">${inner}</div></details>` : '';
      const sum = nWarn ? `มี ${nWarn} เรื่องที่ควรดู` : 'ยังไม่มีเรื่องน่าห่วง';
      const html = `<header><h3>สภาคุยระหว่างรอบ</h3><span class="small">${esc(sum)} · ${esc(hm(Date.now()))}${s.live ? '' : ' · ข้อมูลจำลอง'}</span></header>
<div class="pl-top"><button type="button" class="pl-chip${quiet ? '' : ' on'}" data-pl="all">ฟังทุกคน</button><button type="button" class="pl-chip${quiet ? ' on' : ''}" data-pl="quiet">เฉพาะเรื่องที่ควรดู</button><button type="button" class="ghost pl-chip" data-pl="min" aria-expanded="${!min}">${min ? 'เปิดดู' : 'ย่อ'}</button></div>
<div class="pl-body"><div class="pl-h">ตอนนี้</div><div class="pl-list">${nowA.map(m => bubble(m)).join('') || '<p class="why">ไม่มีเรื่องที่ควรดูตอนนี้ กด ฟังทุกคน เพื่อฟังทั้งหมด</p>'}</div>${det('more', `ฟังอีก ${nowB.length} คน`, nowB.map(m => bubble(m)).join(''))}
<div class="pl-h">เพิ่งเกิด</div><div class="pl-list" aria-live="polite">${evA.map(e => bubble(e, when(e.t))).join('') || '<p class="why">ยังไม่มีเรื่องใหม่</p>'}</div>${det('evmore', `เรื่องก่อนหน้า ${evB.length} เรื่อง`, evB.map(e => bubble({ ...e, dim: true }, when(e.t))).join(''))}
<p class="small" style="margin:10px 0 0">ขั้วพูดจากข้อมูลที่หน้านี้โหลดมาแล้วเท่านั้น ไม่แตะการซื้อขายหรือค่าตั้ง เรื่องที่เพิ่งเกิดเก็บไว้ในเครื่องนี้ ถ้าปิดหน้าไว้ ขั้วจะเล่าสิ่งที่เปลี่ยนไปเมื่อเปิดครั้งถัดไป</p></div>`;
      el.classList.toggle('pl-min', min);
      if (html !== lastHtml) { el.innerHTML = html; lastHtml = html; }
      el.hidden = false;
    } catch (e) {
      try { console.warn('poles.js', e); } catch (e2) { }
    } finally { busy = false; }
  }
  document.addEventListener('click', e => {
    const b = e.target.closest?.('#polesCard [data-pl]'); if (!b) return;
    const ui = load(UKEY) || {}; const k = b.dataset.pl;
    if (k === 'min') ui.min = !ui.min; else ui.quiet = k === 'quiet';
    save(UKEY, ui); lastHtml = ''; run();
  });
  document.addEventListener('toggle', e => { const k = e.target?.dataset?.k; if (k && e.target.closest?.('#polesCard')) { if (e.target.open) OPEN.add(k); else OPEN.delete(k); } }, true);
  window.Poles = Object.freeze({ render: run });
  setInterval(() => { if (!document.hidden) run(); }, 60e3);
  run();
})();
