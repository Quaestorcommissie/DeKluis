/* De Kluis – gedeelde verbinding met de server (Google Apps Script).
   - inloggen (wachtwoord → sessie, 30 dagen bewaard op dit apparaat)
   - Store: houdt documenten bij, haalt elke paar seconden wijzigingen op en slaat wijzigingen automatisch op */
(function () {
  'use strict';
  const TK = 'kluis_sessie';
  const api = {};
  api.sessie = () => { try { return JSON.parse(localStorage.getItem(TK) || 'null'); } catch (e) { return null; } };
  api.rol = () => (api.sessie() || {}).rol || '';
  /* waar hoort een rol thuis? beheer = Quaestor, avond = bedienden, zaal = Quaestor Collo, admin = administratie (bellen) */
  api.thuis = rol => ({ avond: 'reunistenavond.html', zaal: 'mq.html', admin: 'bellen.html' })[rol] || 'index.html';
  const bewaar = s => { try { s ? localStorage.setItem(TK, JSON.stringify(s)) : localStorage.removeItem(TK); } catch (e) {} };

  /* ---------- dit apparaat ----------
     Elk apparaat heeft een eigen geheime code, die blijft staan na uitloggen. Staat de apparaatkoppeling aan, dan laat de
     server de Quaestor, de Quaestor Collo en de administratie alleen binnen op een apparaat dat de Quaestor heeft
     goedgekeurd. De server bewaart van de code alleen een afdruk. De naam is alleen bedoeld om het apparaat te herkennen. */
  let apGeh = '';
  const apparaat = () => {
    if (apGeh) return apGeh;
    try { const c = localStorage.getItem('kluis_apparaat'); if (c && /^[0-9a-f]{32}$/.test(c)) return (apGeh = c); } catch (e) {}
    const a = new Uint8Array(16); crypto.getRandomValues(a); apGeh = Array.from(a, x => ('0' + x.toString(16)).slice(-2)).join('');
    try { localStorage.setItem('kluis_apparaat', apGeh); } catch (e) {}
    return apGeh;
  };
  const apNaam = () => {
    const u = navigator.userAgent || '';
    const b = /Edg\//.test(u) ? 'Edge' : /OPR\//.test(u) ? 'Opera' : /Firefox\/|FxiOS/.test(u) ? 'Firefox' : /CriOS|Chrome\//.test(u) ? 'Chrome' : /Safari\//.test(u) ? 'Safari' : 'Browser';
    const s = /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : /Android/.test(u) ? 'Android' : /Windows/.test(u) ? 'Windows' : /Macintosh|Mac OS X/.test(u) ? 'Mac' : /CrOS/.test(u) ? 'Chromebook' : /Linux/.test(u) ? 'Linux' : 'onbekend systeem';
    return b + ' op ' + s;
  };
  api.apparaatNaam = apNaam;
  let apGemeld = false;   // een sessie van vóór de koppeling meldt dit apparaat één keer per geopende pagina

  api.call = async function (action, body) {
    const url = window.KLUIS_API;
    const s = api.sessie();
    const payload = Object.assign({ action, token: s && s.token }, body || {});
    if (action === 'login' || (s && s.token && !s.ap && !apGemeld)) { payload.apparaat = apparaat(); payload.naam = apNaam(); if (action !== 'login') apGemeld = true; }
    let j;
    if (window.KLUIS_DEMO) j = await window.KLUIS_DEMO(JSON.parse(JSON.stringify(payload)));
    else {
      if (!url || !/^https:\/\/script\.google\.com\//.test(url)) throw Object.assign(new Error('De link naar de server is nog niet ingesteld in config.js.'), { code: 'config' });
      let r;
      try { r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload) }); }
      catch (e) { throw Object.assign(new Error('Geen verbinding met de server. Controleer je internet.'), { code: 'net' }); }
      j = await r.json();
    }
    if (!j.ok && j.error === 'auth') { bewaar(null); kopie.wis(); api.vraagLogin(); throw Object.assign(new Error('Je bent uitgelogd.'), { code: 'auth' }); }
    if (!j.ok && j.error === 'apparaat') throw Object.assign(new Error(j.bericht || 'Dit apparaat is nog niet goedgekeurd.'), { code: 'apparaat' });
    if (j.ok && j.apOk && action !== 'login') { const n = api.sessie(); if (n && n.token && !n.ap) bewaar(Object.assign({}, n, { ap: 1 })); }
    if (!j.ok && j.error === 'conflict') throw Object.assign(new Error('Iemand anders heeft dit zojuist gewijzigd.'), { code: 'conflict', paden: j.paden || [] });
    if (!j.ok) throw new Error(j.error || 'Onbekende fout');
    return j;
  };
  api.uitloggen = async () => {
    try { await api.call('logout'); } catch (e) {}
    /* de Quaestor Collo logt in één keer ook uit bij de eigen pasbetalingen */
    try { const b = JSON.parse(localStorage.getItem('bonnen_sessie') || 'null'); if (b && b.rol === 'mede') { if (window.Bonnen) { try { await window.Bonnen.call('logout'); } catch (e) {} } localStorage.removeItem('bonnen_sessie'); } } catch (e) {}
    bewaar(null); kopie.wis(); location.reload();
  };

  /* ---------- inlogscherm ---------- */
  let wacht = null;
  api.vraagLogin = function (tekst) {
    if (document.getElementById('klogin')) return;
    const d = document.createElement('div'); d.id = 'klogin';
    d.innerHTML = `<style>#klogin{position:fixed;inset:0;z-index:100;display:grid;place-items:center;padding:16px;background:#f6f0e4 linear-gradient(180deg,#8a1002,#5e0a01) top/100% 132px no-repeat;font:16px/1.5 'Outfit',system-ui,sans-serif;color:#2a1411}
#klogin form{width:min(380px,100%);background:#fffaf1;border:1px solid rgba(176,138,74,.55);color:#241512;border-radius:16px;padding:30px 28px 28px;display:grid;gap:14px;box-shadow:0 40px 90px -30px rgba(60,20,12,.5);text-align:center}
#klogin img{width:84px;height:84px;margin:0 auto 4px}
#klogin h1{font:400 30px/1.1 'Marcellus','Outfit',serif;margin:0}#klogin p{margin:0;color:#7a625c;font-size:14px}
#klogin input{min-height:48px;padding:10px 14px;border:1px solid rgba(42,20,17,.15);border-radius:12px;font:inherit;font-size:16px;background:#fff;text-align:left}
#klogin input:focus{outline:none;border-color:rgba(138,16,2,.45);box-shadow:0 0 0 3px rgba(138,16,2,.1)}
#klogin button{min-height:48px;border:0;border-radius:12px;background:#8a1002;color:#fff7e8;font:inherit;font-weight:500;cursor:pointer}
#klogin .e{color:#b3230f;font-size:14px;font-weight:500}#klogin .e:empty{display:none}
#klogin .w{display:grid;gap:6px;text-align:left;padding:12px 14px;border-radius:12px;background:rgba(176,138,74,.14);border:1px solid rgba(176,138,74,.5);font-size:14px;color:#4d3f3a}#klogin .w[hidden]{display:none}#klogin .w b{color:#241512}#klogin .w small{color:#7a625c}</style>
<form><img src="zegel.svg" alt=""><h1>De Kluis</h1><p>${tekst || 'Quaestor Commissie · Sociëteit Minerva'}</p>
<input type="password" id="kpw" placeholder="Wachtwoord" autocomplete="current-password" aria-label="Wachtwoord" required>
<span class="e" id="kerr"></span><div class="w" id="kwacht" hidden role="status"><b>Wacht op goedkeuring</b><span id="kwt"></span><small id="kwn"></small></div><button type="submit">Openen</button></form>`;
    document.body.appendChild(d);
    const f = d.querySelector('form'); setTimeout(() => d.querySelector('#kpw').focus(), 50);
    /* Wacht dit apparaat op goedkeuring, dan probeert de pagina het elke 15 seconden opnieuw (hooguit 10 minuten),
       met het wachtwoord van de laatste keer dat op Openen is gedrukt. */
    let wT = null, wN = 0, pwVast = '';
    const poging = async auto => {
      const b = f.querySelector('button'), er = d.querySelector('#kerr'), wb = d.querySelector('#kwacht');
      clearTimeout(wT);
      if (!auto) { b.disabled = true; b.textContent = 'Bezig…'; er.textContent = ''; }
      try { const pw = pwVast, j = await api.call('login', { pw }); bewaar({ token: j.token, rol: j.rol, ap: j.apOk ? 1 : 0 });
        /* Quaestor Collo: met hetzelfde wachtwoord meteen ook bij de eigen pasbetalingen (Bonnenbak), zodat één keer inloggen genoeg is */
        if (j.rol === 'zaal' && window.Bonnen && window.Bonnen.probeer) { try { await window.Bonnen.probeer(pw); } catch (e) {} }
        d.remove(); if (wacht) { const w = wacht; wacht = null; w(j.rol); } else location.reload(); }
      catch (x) {
        if (!document.getElementById('klogin')) return;
        if (x.code === 'apparaat') { wb.hidden = false; d.querySelector('#kwt').textContent = x.message; d.querySelector('#kwn').textContent = 'Dit apparaat: ' + apNaam();
          er.textContent = ''; b.disabled = false; b.textContent = 'Nu opnieuw proberen'; if (++wN <= 40) wT = setTimeout(() => poging(true), 15000); }
        else if (auto && x.code === 'net') { if (++wN <= 40) wT = setTimeout(() => poging(true), 15000); }
        else { wb.hidden = true; wN = 0; er.textContent = x.message; b.disabled = false; b.textContent = 'Openen'; }
      }
    };
    f.addEventListener('submit', e => { e.preventDefault(); wN = 0; pwVast = d.querySelector('#kpw').value; poging(false); });
  };
  api.ingelogd = () => new Promise(res => { const s = api.sessie(); if (s && s.token) res(s.rol); else { wacht = res; api.vraagLogin(); } });

  /* ---------- lokale kopie (IndexedDB) ----------
     De laatst bekende gegevens staan op dit apparaat, zodat een scherm meteen gevuld is.
     Daarna haalt De Kluis alleen op wat sindsdien veranderd is. Bij uitloggen wordt alles gewist. */
  const DBN = 'kluis_kopie';
  const idb = () => new Promise((res, rej) => { try { const r = indexedDB.open(DBN, 1); r.onupgradeneeded = () => r.result.createObjectStore('s'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); } catch (e) { rej(e); } });
  const kopie = {
    async lees(k) { try { const db = await idb(); return await new Promise(res => { const q = db.transaction('s').objectStore('s').get(k); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); }); } catch (e) { return null; } },
    async schrijf(k, v) { try { const db = await idb(); db.transaction('s', 'readwrite').objectStore('s').put(v, k); } catch (e) {} },
    wis() { try { indexedDB.deleteDatabase(DBN); ['kluis_bus', 'kluis_bontel', 'kluis_verder', 'kluis_werk', 'kluis_prefill'].forEach(k => localStorage.removeItem(k)); sessionStorage.removeItem('kluis_ongedaan'); sessionStorage.removeItem('kluis_belmeld'); } catch (e) {} }
  };
  api.wisKopie = kopie.wis;

  /* ---------- Ongedaan maken ----------
     Na een handeling blijft 15 seconden een melding staan met de knop 'Ongedaan maken'. De melding overleeft het verversen van
     de pagina. Terugzetten gebeurt alleen als het document nog precies is zoals deze handeling het achterliet: wat iemand anders
     intussen heeft gewijzigd, wordt nooit overschreven. */
  const OK = 'kluis_ongedaan';
  let ongEl = null, ongT = 0;
  const ongWeg = () => { if (ongEl) { ongEl.remove(); ongEl = null; } clearTimeout(ongT); try { sessionStorage.removeItem(OK); } catch (e) {} };
  function ongToon(st, u) {
    if (ongEl) ongEl.remove();
    const rest = u.tot - Date.now(); if (rest <= 300) { ongWeg(); return; }
    ongEl = document.createElement('div'); ongEl.className = 'ongedaan'; ongEl.setAttribute('role', 'status');
    ongEl.innerHTML = '<span></span><button type="button">Ongedaan maken</button><i></i>';
    ongEl.querySelector('span').textContent = u.tekst; ongEl.querySelector('i').style.animationDuration = rest + 'ms';
    ongEl.querySelector('button').onclick = async () => {
      ongEl.querySelector('button').disabled = true;
      const r = await st.zetTerug(u); ongWeg();
      api.meld(r === 'ok' ? 'Teruggezet.' : r === 'anders' ? 'Niet teruggezet: dit is intussen door iemand anders gewijzigd.' : 'Terugzetten lukte niet: ' + r);
    };
    document.body.appendChild(ongEl); clearTimeout(ongT); ongT = setTimeout(ongWeg, rest);
  }
  api.meld = t => { const e = document.getElementById('toast'); if (e) { e.textContent = t; e.classList.add('on'); clearTimeout(api.meld.t); api.meld.t = setTimeout(() => e.classList.remove('on'), 3200); } };

  /* ---------- Store ---------- */
  api.Store = function (prefix, opts) {
    const prefixes = Array.isArray(prefix) ? prefix : [prefix];
    opts = opts || {};
    const st = { docs: new Map(), rev: 0, geladen: false, vers: false, fout: '', revs: new Map() };
    const veilig = pad => (opts.veilig || []).some(p => pad.indexOf(p) === 0);   // documenten waar twee mensen tegelijk aan werken
    const bases = new Map();                                                      // laatst bekende versie van de server, voor samenvoegen
    const leeg = v => (v === undefined || v === '' ? null : v);   // een veld dat nog niet bestond telt als leeg, niet als gewijzigd
    const gelijk = (a, b) => JSON.stringify(leeg(a)) === JSON.stringify(leeg(b));
    /* Twee mensen wijzigden hetzelfde document. Zaten de wijzigingen in verschillende velden, dan worden ze samengevoegd.
       Alleen als beiden hetzelfde veld anders invulden is het een echte botsing; dan beslist de gebruiker. */
    function voegSamen(basis, mijn, ander) {
      if (!basis || !mijn || !ander || Array.isArray(mijn) || Array.isArray(ander)) return { uit: null, bots: ['*'] };
      const uit = {}, bots = [];
      new Set(Object.keys(basis).concat(Object.keys(mijn), Object.keys(ander))).forEach(k => {
        if (k[0] === '_') { if (k in ander) uit[k] = ander[k]; return; }
        const ikW = !gelijk(mijn[k], basis[k]), zijW = !gelijk(ander[k], basis[k]);
        let v;
        if (ikW && zijW && (opts.stil || []).includes(k)) v = ander[k];   // velden zonder betekenis voor de gebruiker (volgorde): de ander wint stil
        else if (ikW && zijW && !gelijk(mijn[k], ander[k])) {
          /* lijst van gelijke lengte (de wijnregels van een groep): per regel samenvoegen */
          const b = basis[k], m = mijn[k], a = ander[k];
          if (Array.isArray(b) && Array.isArray(m) && Array.isArray(a) && b.length === m.length && b.length === a.length) {
            let klem = false; v = b.map((x, n) => { const iw = !gelijk(m[n], x), zw = !gelijk(a[n], x); if (iw && zw && !gelijk(m[n], a[n])) klem = true; return iw ? m[n] : a[n]; });
            if (klem) { bots.push(k); v = a; }
          } else { bots.push(k); v = a; }
        } else v = ikW ? mijn[k] : ander[k];
        if (v !== undefined) uit[k] = v;
      });
      return { uit, bots };
    }
    const KK = (api.rol() || '?') + '|' + prefixes.slice().sort().join(',');
    let kopieTimer = null;
    const bewaarKopie = () => { clearTimeout(kopieTimer); kopieTimer = setTimeout(() => kopie.schrijf(KK, { rev: st.rev, docs: [...st.docs.entries()], t: Date.now() }), 400); };
    const subs = []; const W = {}; const dirty = {};
    let timer = null, bezig = false;
    st.on = fn => subs.push(fn);
    const meld = (paden) => subs.forEach(fn => { try { fn(paden); } catch (e) { console.error(e); } });
    st.meldAlles = () => meld(['*']);
    /* handeling die ongedaan gemaakt kan worden: st.metUndo('Afspraak op betaald gezet', () => { st.set(...); }) */
    let undo = null;
    st.metUndo = (tekst, fn) => {
      undo = { tekst, items: [], tot: Date.now() + 15000 }; try { fn(); } finally { const u = undo; undo = null;
        if (u.items.length) { try { sessionStorage.setItem(OK, JSON.stringify(u)); } catch (e) {} ongToon(st, u); } }
    };
    /* Terugzetten gebeurt met versiecontrole op de server: is het document na deze handeling door iemand anders gewijzigd,
       dan weigert de server en blijft de wijziging van de ander staan. */
    st.zetTerug = async u => {
      const paden = u.items.map(x => x.pad);
      for (let k = 0; k < 50 && paden.some(p => W[p] && (W[p].busy || W[p].timer)); k++) await new Promise(r => setTimeout(r, 100));   // eerst klaar met opslaan
      if (u.items.some(x => JSON.stringify(st.docs.has(x.pad) ? st.docs.get(x.pad) : null) !== JSON.stringify(x.na))) { try { await poll(); } catch (e) {} return 'anders'; }
      const ops = u.items.slice().reverse().map(x => Object.assign(x.voor === null ? { op: 'del', pad: x.pad } : { op: 'set', pad: x.pad, data: x.voor }, st.revs.has(x.pad) ? { basis: st.revs.get(x.pad) } : {}));
      try {
        const j = await api.call('write', { ops });
        u.items.forEach(x => { if (x.voor === null) st.docs.delete(x.pad); else st.docs.set(x.pad, x.voor); st.revs.set(x.pad, j.rev); dirty[x.pad] = Date.now(); });
        bewaarKopie(); meld(['*']); return 'ok';
      } catch (e) { if (e.code === 'conflict') { paden.forEach(p => { delete dirty[p]; }); try { await poll(); } catch (x) {} meld(['*']); return 'anders'; } return e.message; }
    };
    const pasOng = () => { try { const u = JSON.parse(sessionStorage.getItem(OK) || 'null'); if (u && u.tot > Date.now() && u.items.every(x => prefixes.some(p => x.pad.indexOf(p) === 0))) ongToon(st, u); else if (u && u.tot <= Date.now()) sessionStorage.removeItem(OK); } catch (e) {} };
    st.get = pad => st.docs.get(pad);
    st.list = pre => [...st.docs.entries()].filter(([k]) => k.indexOf(pre) === 0).map(([k, v]) => Object.assign({}, v, { _pad: k, _id: k.slice(pre.length) }));
    const isDirty = pad => { const w = W[pad]; return (w && (w.busy || w.timer)) || (dirty[pad] && Date.now() - dirty[pad] < 4000); };
    st.isDirty = isDirty;

    async function poll() {
      if (bezig) return; bezig = true;
      try {
        let j = await api.call('changes', { prefixes, since: st.rev });
        if (j.rev < st.rev) { st.docs.clear(); st.rev = 0; j = await api.call('changes', { prefixes, since: 0 }); } // server opnieuw opgezet
        const paden = [];
        let gemist = 0;   // een document dat hier net is bewerkt wordt nu overgeslagen; het wordt de volgende keer opnieuw opgehaald
        j.docs.forEach(d => { if (isDirty(d.pad)) { if (!gemist || d.rev < gemist) gemist = d.rev; return; } st.revs.set(d.pad, d.rev); if (veilig(d.pad)) bases.set(d.pad, d.weg ? null : JSON.stringify(d.data)); if (d.weg) st.docs.delete(d.pad); else st.docs.set(d.pad, d.data); paden.push(d.pad); });
        const eersteVers = !st.vers; st.rev = gemist ? Math.min(j.rev, gemist - 1) : j.rev; st.fout = ''; st.vers = true;
        if (paden.length || eersteVers) bewaarKopie();
        if (!st.geladen) { st.geladen = true; meld(['*']); } else if (paden.length || eersteVers) meld(paden.length ? paden : ['vers']);
        if (eersteVers) pasOng();
      } catch (e) { st.fout = e.message; meld(['!']); }
      bezig = false;
    }
    function plan() { clearTimeout(timer); timer = setTimeout(async () => { if (!document.hidden) await poll(); plan(); }, opts.interval || 5000); }
    document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(); });
    // eerst de lokale kopie tonen (meteen), daarna verversen bij de server
    st.start = async () => {
      const k = opts.geenKopie ? null : await kopie.lees(KK);
      if (k && k.rev && Array.isArray(k.docs) && !st.geladen) { k.docs.forEach(([p, d]) => st.docs.set(p, d)); st.rev = k.rev; st.geladen = true; st.uitKopie = k.t; meld(['*']); poll().then(plan); return; }
      await poll(); plan();
    };
    st.nu = poll;

    // automatisch opslaan: per document één schrijfactie tegelijk, met korte vertraging
    st.set = (pad, data, delay) => {
      if (undo) { const v = st.docs.get(pad); undo.items.push({ pad, voor: v == null ? null : JSON.parse(JSON.stringify(v)), na: data === null ? null : JSON.parse(JSON.stringify(data)) }); }
      if (data === null) st.docs.delete(pad); else st.docs.set(pad, data);
      bewaarKopie();
      const w = W[pad] || (W[pad] = { busy: false, again: false, timer: null });
      dirty[pad] = Date.now(); clearTimeout(w.timer);
      w.timer = setTimeout(() => { w.timer = null; flush(pad); }, delay == null ? 600 : delay);
      opslagStatus();
    };
    st.del = pad => st.set(pad, null, 0);
    st.batch = async ops => { const j = await api.call('write', { ops }); ops.forEach(o => o.op === 'del' ? st.docs.delete(o.pad) : st.docs.set(o.pad, o.data)); bewaarKopie(); return j; };
    async function flush(pad) {
      const w = W[pad]; if (w.busy) { w.again = true; return; }
      w.busy = true; opslagStatus();
      const data = st.docs.has(pad) ? st.docs.get(pad) : null;
      try {
        const op = data === null ? { op: 'del', pad } : { op: 'set', pad, data };
        if (veilig(pad) && st.revs.has(pad)) op.basis = st.revs.get(pad);      // de server weigert als iemand anders intussen heeft opgeslagen
        const j = await api.call('write', { ops: [op] }); st.fout = ''; if (j && j.rev) st.revs.set(pad, j.rev);
        if (veilig(pad)) bases.set(pad, data === null ? null : JSON.stringify(data));
      }
      catch (e) {
        if (e.code === 'conflict') {
          /* niets overschrijven: de versie van de ander ophalen en het scherm laten weten wat er is gebeurd */
          const basis = bases.has(pad) && bases.get(pad) ? JSON.parse(bases.get(pad)) : null;
          const mijn = st.docs.has(pad) ? st.docs.get(pad) : data;   // ook wat er tijdens het opslaan nog is getypt
          w.busy = false; w.again = false; w.retry = false; clearTimeout(w.timer); w.timer = null; delete dirty[pad]; st.fout = '';
          await poll(); const ander = st.docs.has(pad) ? st.docs.get(pad) : null;
          const m = voegSamen(basis, mijn, ander);
          if (m.uit && !m.bots.length) { st.set(pad, m.uit, 0); if (opts.onSamengevoegd) opts.onSamengevoegd(pad, ander); meld([pad]); return; }
          opslagStatus(); if (opts.onConflict) opts.onConflict(pad, mijn, ander, m.bots, m.uit); meld([pad]); return;
        }
        st.fout = e.message; if (opts.onFout && !w.retry) opts.onFout(e);
        w.busy = false;
        if (e.code === 'net') { w.retry = true; w.timer = setTimeout(() => { w.timer = null; flush(pad); }, 6000); opslagStatus(); return; }
      }
      w.retry = false; w.busy = false; dirty[pad] = Date.now();
      if (w.again) { w.again = false; flush(pad); }
      opslagStatus();
    }
    function opslagStatus() {
      const open = Object.values(W).some(w => w.busy || w.timer);
      if (opts.onStatus) opts.onStatus(open ? 'opslaan' : (st.fout ? 'fout' : 'ok'));
    }
    window.addEventListener('beforeunload', e => { if (Object.values(W).some(w => w.busy || w.timer)) { e.preventDefault(); e.returnValue = ''; } });
    return st;
  };

  api.download = (naam, data, type) => {
    const blob = data instanceof Blob ? data : new Blob([data], { type: type || 'application/octet-stream' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = naam;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  };
  /* bibliotheken pas laden als ze echt nodig zijn (scheelt ± 2 MB bij het openen) */
  const LIBS = { XLSX: 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js', ExcelJS: 'https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js' };
  const bezigLib = {};
  api.lib = naam => window[naam] ? Promise.resolve(window[naam]) : (bezigLib[naam] = bezigLib[naam] || new Promise(res => {
    const sc = document.createElement('script'); sc.src = LIBS[naam]; sc.async = true;
    sc.onload = () => res(window[naam] || null); sc.onerror = () => { delete bezigLib[naam]; res(null); };
    document.head.appendChild(sc); }));
  api.libLater = naam => { const f = () => api.lib(naam); ('requestIdleCallback' in window) ? requestIdleCallback(f, { timeout: 4000 }) : setTimeout(f, 2500); };
  window.Kluis = api;
})();
