/* De Kluis – gedeelde verbinding met de server (Google Apps Script).
   - inloggen (wachtwoord → sessie, 30 dagen bewaard op dit apparaat)
   - Store: houdt documenten bij, haalt elke paar seconden wijzigingen op en slaat wijzigingen automatisch op */
(function () {
  'use strict';
  const TK = 'kluis_sessie';
  const api = {};
  api.sessie = () => { try { return JSON.parse(localStorage.getItem(TK) || 'null'); } catch (e) { return null; } };
  api.rol = () => (api.sessie() || {}).rol || '';
  const bewaar = s => { try { s ? localStorage.setItem(TK, JSON.stringify(s)) : localStorage.removeItem(TK); } catch (e) {} };

  api.call = async function (action, body) {
    const url = window.KLUIS_API;
    const s = api.sessie();
    const payload = Object.assign({ action, token: s && s.token }, body || {});
    let j;
    if (window.KLUIS_DEMO) j = await window.KLUIS_DEMO(JSON.parse(JSON.stringify(payload)));
    else {
      if (!url || !/^https:\/\/script\.google\.com\//.test(url)) throw Object.assign(new Error('De link naar de server is nog niet ingesteld in config.js.'), { code: 'config' });
      let r;
      try { r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload) }); }
      catch (e) { throw Object.assign(new Error('Geen verbinding met de server. Controleer je internet.'), { code: 'net' }); }
      j = await r.json();
    }
    if (!j.ok && j.error === 'auth') { bewaar(null); api.vraagLogin(); throw Object.assign(new Error('Je bent uitgelogd.'), { code: 'auth' }); }
    if (!j.ok) throw new Error(j.error || 'Onbekende fout');
    return j;
  };
  api.uitloggen = async () => { try { await api.call('logout'); } catch (e) {} bewaar(null); location.reload(); };

  /* ---------- inlogscherm ---------- */
  let wacht = null;
  api.vraagLogin = function (tekst) {
    if (document.getElementById('klogin')) return;
    const d = document.createElement('div'); d.id = 'klogin';
    d.innerHTML = `<style>#klogin{position:fixed;inset:0;z-index:100;display:grid;place-items:center;padding:16px;background:radial-gradient(circle at 50% 30%,#5e1621,#2a0a10);font:16px/1.5 'Inter Tight',system-ui,sans-serif}
#klogin form{width:min(380px,100%);background:#fff;color:#1d1416;border-radius:18px;padding:28px;display:grid;gap:14px;box-shadow:0 30px 80px -20px rgba(0,0,0,.7)}
#klogin h1{font:650 30px/1.1 Fraunces,Georgia,serif;margin:0}#klogin p{margin:0;color:#6e6163;font-size:15px}
#klogin input{min-height:48px;padding:10px 14px;border:1px solid #d9cfd0;border-radius:10px;font:inherit;font-size:16px}
#klogin button{min-height:48px;border:0;border-radius:10px;background:#4a1019;color:#fff;font:inherit;font-weight:600;cursor:pointer}
#klogin .e{color:#b3261e;font-size:14px;font-weight:600}#klogin .e:empty{display:none}</style>
<form><h1>De Kluis</h1><p>${tekst || 'Quaestor Commissie · Sociëteit Minerva'}</p>
<input type="password" id="kpw" placeholder="Wachtwoord" autocomplete="current-password" aria-label="Wachtwoord" required>
<span class="e" id="kerr"></span><button type="submit">Openen</button></form>`;
    document.body.appendChild(d);
    const f = d.querySelector('form'); setTimeout(() => d.querySelector('#kpw').focus(), 50);
    f.addEventListener('submit', async e => {
      e.preventDefault(); const b = f.querySelector('button'); b.disabled = true; b.textContent = 'Bezig…'; d.querySelector('#kerr').textContent = '';
      try { const j = await api.call('login', { pw: d.querySelector('#kpw').value }); bewaar({ token: j.token, rol: j.rol }); d.remove(); if (wacht) { const w = wacht; wacht = null; w(j.rol); } else location.reload(); }
      catch (x) { d.querySelector('#kerr').textContent = x.message; b.disabled = false; b.textContent = 'Openen'; }
    });
  };
  api.ingelogd = () => new Promise(res => { const s = api.sessie(); if (s && s.token) res(s.rol); else { wacht = res; api.vraagLogin(); } });

  /* ---------- Store ---------- */
  api.Store = function (prefix, opts) {
    const prefixes = Array.isArray(prefix) ? prefix : [prefix];
    opts = opts || {};
    const st = { docs: new Map(), rev: 0, geladen: false, fout: '' };
    const subs = []; const W = {}; const dirty = {};
    let timer = null, bezig = false;
    st.on = fn => subs.push(fn);
    const meld = (paden) => subs.forEach(fn => { try { fn(paden); } catch (e) { console.error(e); } });
    st.get = pad => st.docs.get(pad);
    st.list = pre => [...st.docs.entries()].filter(([k]) => k.indexOf(pre) === 0).map(([k, v]) => Object.assign({}, v, { _pad: k, _id: k.slice(pre.length) }));
    const isDirty = pad => { const w = W[pad]; return (w && (w.busy || w.timer)) || (dirty[pad] && Date.now() - dirty[pad] < 4000); };
    st.isDirty = isDirty;

    async function poll() {
      if (bezig) return; bezig = true;
      try {
        const j = await api.call('changes', { prefixes, since: st.rev });
        const paden = [];
        j.docs.forEach(d => { if (isDirty(d.pad)) return; if (d.weg) st.docs.delete(d.pad); else st.docs.set(d.pad, d.data); paden.push(d.pad); });
        st.rev = j.rev; st.fout = '';
        if (!st.geladen) { st.geladen = true; meld(['*']); } else if (paden.length) meld(paden);
      } catch (e) { st.fout = e.message; meld(['!']); }
      bezig = false;
    }
    function plan() { clearTimeout(timer); timer = setTimeout(async () => { if (!document.hidden) await poll(); plan(); }, opts.interval || 5000); }
    document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(); });
    st.start = async () => { await poll(); plan(); };
    st.nu = poll;

    // automatisch opslaan: per document één schrijfactie tegelijk, met korte vertraging
    st.set = (pad, data, delay) => {
      if (data === null) st.docs.delete(pad); else st.docs.set(pad, data);
      const w = W[pad] || (W[pad] = { busy: false, again: false, timer: null });
      dirty[pad] = Date.now(); clearTimeout(w.timer);
      w.timer = setTimeout(() => { w.timer = null; flush(pad); }, delay == null ? 600 : delay);
      opslagStatus();
    };
    st.del = pad => st.set(pad, null, 0);
    st.batch = async ops => { const j = await api.call('write', { ops }); ops.forEach(o => o.op === 'del' ? st.docs.delete(o.pad) : st.docs.set(o.pad, o.data)); return j; };
    async function flush(pad) {
      const w = W[pad]; if (w.busy) { w.again = true; return; }
      w.busy = true; opslagStatus();
      const data = st.docs.has(pad) ? st.docs.get(pad) : null;
      try { await api.call('write', { ops: [data === null ? { op: 'del', pad } : { op: 'set', pad, data }] }); st.fout = ''; }
      catch (e) {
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
  window.Kluis = api;
})();
