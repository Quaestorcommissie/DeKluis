/* Bonnenbak – verbinding met de eigen server (Google Apps Script), inloggen, gedeelde hulpjes.
   Proefmodus: zet ?demo achter de link. Dan draait alles in je browser met voorbeeldbonnen en wordt er niets opgeslagen. */
(function () {
  'use strict';
  const B = {};
  B.demo = /[?&]demo\b/.test(location.search);
  const TK = B.demo ? 'bonnen_demo_sessie' : 'bonnen_sessie';
  B.sessie = () => { try { return JSON.parse(localStorage.getItem(TK) || 'null'); } catch (e) { return null; } };
  B.rol = () => (B.sessie() || {}).rol || '';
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
  let apGemeld = false;

  B.call = async function (action, body) {
    const s = B.sessie();
    const payload = Object.assign({ action, token: s && s.token }, body || {});
    if (!B.demo && (action === 'login' || (s && s.token && !s.ap && !apGemeld))) { payload.apparaat = apparaat(); payload.naam = apNaam(); if (action !== 'login') apGemeld = true; }
    let j;
    if (B.demo) j = await demo(JSON.parse(JSON.stringify(payload)));
    else {
      const url = window.BONNEN_API;
      if (!url || !/^https:\/\/script\.google\.com\//.test(url)) throw Object.assign(new Error('De link naar de Bonnenbak-server staat nog niet in bonnen-config.js.'), { code: 'config' });
      let r;
      try { r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload) }); }
      catch (e) { throw Object.assign(new Error('Geen verbinding. Controleer je internet en probeer het opnieuw.'), { code: 'net' }); }
      try { j = await r.json(); } catch (e) { throw Object.assign(new Error('De server gaf geen geldig antwoord.'), { code: 'net' }); }
    }
    if (!j.ok && j.error === 'auth') { bewaar(null); if (action !== 'telling') B.vraagLogin(); throw Object.assign(new Error('Je bent uitgelogd.'), { code: 'auth' }); }
    if (!j.ok && j.error === 'apparaat') throw Object.assign(new Error(j.bericht || 'Dit apparaat is nog niet goedgekeurd.'), { code: 'apparaat' });
    if (!j.ok) throw new Error(j.error || 'Onbekende fout');
    if (j.apOk && action !== 'login') { const n = B.sessie(); if (n && n.token && !n.ap) bewaar(Object.assign({}, n, { ap: 1 })); }
    return j;
  };
  B.uitloggen = async () => { try { await B.call('logout'); } catch (e) {} bewaar(null); location.reload(); };

  /* ---------- inlogscherm (zelfde stijl als De Kluis) ---------- */
  let wacht = null;
  B.vraagLogin = function (tekst) {
    if (document.getElementById('blogin')) return;
    const d = document.createElement('div'); d.id = 'blogin';
    d.innerHTML = `<style>#blogin{position:fixed;inset:0;z-index:100;display:grid;place-items:center;padding:16px;background:#f6f0e4 linear-gradient(180deg,#8a1002,#5e0a01) top/100% 132px no-repeat;font:16px/1.5 'Outfit',system-ui,sans-serif;color:#2a1411}
#blogin form{width:min(380px,100%);background:#fffaf1;border:1px solid rgba(176,138,74,.55);border-radius:16px;padding:30px 28px 28px;display:grid;gap:14px;box-shadow:0 40px 90px -30px rgba(60,20,12,.5);text-align:center}
#blogin .munt{width:84px;height:84px;margin:0 auto 4px;border-radius:50%;display:grid;place-items:center;background:radial-gradient(circle at 35% 30%,#f6dc9c,#c99a4b 55%,#9a6f2a);box-shadow:inset 0 0 0 5px rgba(255,240,200,.45),inset 0 -6px 12px rgba(90,50,10,.35),0 14px 30px -14px rgba(90,50,10,.6);color:#6b4612;font:600 38px/1 'Outfit',system-ui;animation:bMunt 3.2s ease-in-out infinite}
@keyframes bMunt{0%,100%{transform:rotateY(0)}50%{transform:rotateY(180deg)}}
#blogin h1{font-weight:600;font-size:28px;letter-spacing:-.02em;line-height:1.1;margin:0}#blogin p{margin:0;color:#7a625c;font-size:14px}
#blogin input{min-height:50px;padding:10px 14px;border:1px solid rgba(42,20,17,.15);border-radius:12px;font:inherit;font-size:17px;background:#fff;text-align:left}
#blogin input:focus{outline:none;border-color:rgba(138,16,2,.45);box-shadow:0 0 0 3px rgba(138,16,2,.1)}
#blogin button{min-height:50px;border:0;border-radius:12px;background:#8a1002;color:#fff7e8;font:inherit;font-weight:500;cursor:pointer}
#blogin .e{color:#b3230f;font-size:14px;font-weight:500}#blogin .e:empty{display:none}
#blogin .w{display:grid;gap:6px;text-align:left;padding:12px 14px;border-radius:12px;background:rgba(176,138,74,.14);border:1px solid rgba(176,138,74,.5);font-size:14px;color:#4d3f3a}#blogin .w[hidden]{display:none}#blogin .w b{color:#241512}#blogin .w small{color:#7a625c}
@media (prefers-reduced-motion:reduce){#blogin .munt{animation:none}}</style>
<form><div class="munt" aria-hidden="true">€</div><h1>Bonnenbak</h1><p>${tekst || 'Sociëteit Minerva · voorgeschoten bonnen'}</p>
<input type="password" id="bpw" placeholder="Wachtwoord" autocomplete="current-password" aria-label="Wachtwoord" required>
<span class="e" id="berr"></span><div class="w" id="bwacht" hidden role="status"><b>Wacht op goedkeuring</b><span id="bwt"></span><small id="bwn"></small></div><button type="submit">Openen</button></form>`;
    document.body.appendChild(d);
    const f = d.querySelector('form'); setTimeout(() => d.querySelector('#bpw').focus(), 50);
    /* Wacht dit apparaat op goedkeuring, dan probeert de pagina het elke 15 seconden opnieuw (hooguit 10 minuten). */
    let wT = null, wN = 0, pwVast = '';
    const poging = async auto => {
      const b = f.querySelector('button'), er = d.querySelector('#berr'), wb = d.querySelector('#bwacht');
      clearTimeout(wT);
      if (!auto) { b.disabled = true; b.textContent = 'Bezig…'; er.textContent = ''; }
      try { const j = await B.call('login', { pw: pwVast }); bewaar({ token: j.token, rol: j.rol, ap: j.apOk ? 1 : 0 }); d.remove(); if (wacht) { const w = wacht; wacht = null; w(j.rol); } else location.reload(); }
      catch (x) {
        if (!document.getElementById('blogin')) return;
        if (x.code === 'apparaat') { wb.hidden = false; d.querySelector('#bwt').textContent = x.message; d.querySelector('#bwn').textContent = 'Dit apparaat: ' + apNaam();
          er.textContent = ''; b.disabled = false; b.textContent = 'Nu opnieuw proberen'; if (++wN <= 40) wT = setTimeout(() => poging(true), 15000); }
        else if (auto && x.code === 'net') { if (++wN <= 40) wT = setTimeout(() => poging(true), 15000); }
        else { wb.hidden = true; wN = 0; er.textContent = x.message; b.disabled = false; b.textContent = 'Openen'; }
      }
    };
    f.addEventListener('submit', e => { e.preventDefault(); wN = 0; pwVast = d.querySelector('#bpw').value; poging(false); });
  };
  /* Stil proberen met een wachtwoord dat net is ingevuld (Quaestor Collo: zelfde wachtwoord als De Kluis).
     Lukt het niet, dan gebeurt er niets en vraagt de Bonnenbak later zelf om het wachtwoord. */
  B.probeer = async function (pw) {
    if (B.demo || B.sessie() || !window.BONNEN_API || !/^https:\/\/script\.google\.com\//.test(window.BONNEN_API)) return false;
    try { const r = await fetch(window.BONNEN_API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'login', pw, apparaat: apparaat(), naam: apNaam() }) }); const j = await r.json();
      if (j && j.ok && j.token) { bewaar({ token: j.token, rol: j.rol, ap: j.apOk ? 1 : 0 }); return true; } } catch (e) {}
    return false;
  };
  B.ingelogd = (tekst) => new Promise(res => { const s = B.sessie(); if (s && s.token) res(s.rol); else { wacht = res; B.vraagLogin(tekst); } });

  /* ---------- opmaak ---------- */
  B.eur = n => { const v = Math.round(Number(n || 0) * 100) / 100; const [h, c] = Math.abs(v).toFixed(2).split('.'); return (v < 0 ? '-' : '') + '€' + h.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + c; };
  B.leesBedrag = t => { t = String(t || '').replace(/[€\s]/g, ''); if (!t) return NaN; if (/,\d{1,2}$/.test(t)) t = t.replace(/\./g, '').replace(',', '.'); else if (/\.\d{3}$/.test(t) && !/\.\d{1,2}$/.test(t)) t = t.replace(/\./g, ''); t = t.replace(',', '.'); return /^\d+(\.\d{1,2})?$/.test(t) ? Number(t) : NaN; };
  B.esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MND = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
  B.datum = iso => { const d = new Date(iso); return isNaN(d) ? '' : d.getDate() + ' ' + MND[d.getMonth()]; };
  B.datumKort = iso => { const d = new Date(iso); return isNaN(d) ? '' : d.getDate() + ' ' + MND[d.getMonth()].slice(0, 3); };
  B.dagenGeleden = iso => Math.floor((Date.now() - new Date(iso).getTime()) / 864e5);

  /* ---------- de mailregel: vaste opmaak ---------- */
  B.boekingTekst = b => !b ? '' : b.soort === 'GB' ? 'GB ' + (b.gb || '') : b.soort === 'TC' ? 'Rekeningen TC' : b.soort === 'F' ? 'F-rekening ' + (b.namen || []).join(', ') : b.soort === 'X' ? (b.tekst || '') : '';
  B.boekingKlaar = b => !!(b && ((b.soort === 'GB' && b.gb) || (b.soort === 'F' && b.namen && b.namen.length) || b.soort === 'TC' || (b.soort === 'X' && b.tekst)));
  B.regel = (nr, r) => `Bon ${nr}: Pas ${r.pasVan}, ${r.waarvoor}, ${B.eur(r.bedrag)}, ${B.boekingTekst(r.boeking)}`;
  B.mailTekst = regels => regels.map((r, i) => B.regel(i + 1, r) + (i < regels.length - 1 ? ((i + 1) % 10 === 0 ? '\n\n' : '\n') : '')).join('');
  B.onderwerp = iso => 'Bonnen ' + B.datum(iso || new Date().toISOString());

  /* ---------- foto verkleinen in de browser (scheelt MB's in de mail) ---------- */
  B.leesBestand = async function (file) {
    const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
    if (isPdf) {
      if (file.size > 12 * 1024 * 1024) throw new Error('Deze PDF is groter dan 12 MB.');
      return { type: 'application/pdf', data: await naarB64(file), thumb: '', pdf: true, grootte: file.size, naam: file.name };
    }
    let bmp;
    try { bmp = await laadAfbeelding(file); } catch (e) { throw new Error('Deze foto kan niet worden gelezen. Maak de foto met de camera of kies een JPG of PDF.'); }
    const groot = schaal(bmp, 2000, 0.82), klein = schaal(bmp, 420, 0.72);
    const [g, k] = await Promise.all([groot, klein]);
    return { type: 'image/jpeg', data: await naarB64(g), thumb: 'data:image/jpeg;base64,' + await naarB64(k), grootte: g.size, naam: file.name };
  };
  function laadAfbeelding(file) {
    if (window.createImageBitmap) return createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => viaImg(file));
    return viaImg(file);
  }
  function viaImg(file) { return new Promise((res, rej) => { const u = URL.createObjectURL(file), i = new Image(); i.onload = () => { res(i); URL.revokeObjectURL(u); }; i.onerror = () => { rej(new Error('img')); URL.revokeObjectURL(u); }; i.src = u; }); }
  function schaal(bmp, max, q) {
    const w = bmp.width, h = bmp.height, f = Math.min(1, max / Math.max(w, h));
    const c = document.createElement('canvas'); c.width = Math.round(w * f); c.height = Math.round(h * f);
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; x.drawImage(bmp, 0, 0, c.width, c.height);
    return new Promise(res => c.toBlob(res, 'image/jpeg', q));
  }
  function naarB64(blob) { return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(blob); }); }
  B.b64NaarBlob = (b64, type) => { const s = atob(b64), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return new Blob([a], { type }); };

  B.download = (naam, blob) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = naam; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000); };
  B.kopieer = async tekst => {
    try { await navigator.clipboard.writeText(tekst); return true; }
    catch (e) { const t = document.createElement('textarea'); t.value = tekst; t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (x) {} t.remove(); return ok; }
  };

  /* ---------- munten die vallen (gedeeld effect) ---------- */
  B.muntregen = function (aantal, vanuit) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const c = document.createElement('canvas'); c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:90';
    const dpr = Math.min(2, devicePixelRatio || 1); c.width = innerWidth * dpr; c.height = innerHeight * dpr; document.body.appendChild(c);
    const x = c.getContext('2d'); x.scale(dpr, dpr);
    const o = vanuit || { x: innerWidth / 2, y: innerHeight * 0.45 };
    const m = Array.from({ length: aantal || 34 }, () => ({ x: o.x, y: o.y, vx: (Math.random() - .5) * 9, vy: -6 - Math.random() * 9, r: 9 + Math.random() * 7, a: Math.random() * 6, va: .15 + Math.random() * .25 }));
    const t0 = performance.now();
    (function f(t) {
      const dt = Math.min(2, (t - (f.l || t)) / 16.7); f.l = t;
      x.clearRect(0, 0, innerWidth, innerHeight);
      m.forEach(p => {
        p.vy += .42 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.va * dt;
        const sx = Math.abs(Math.cos(p.a)) * p.r + .8;
        const g = x.createLinearGradient(p.x - sx, p.y - p.r, p.x + sx, p.y + p.r); g.addColorStop(0, '#f8e2a6'); g.addColorStop(.55, '#c99a4b'); g.addColorStop(1, '#8c6223');
        x.fillStyle = g; x.beginPath(); x.ellipse(p.x, p.y, sx, p.r, 0, 0, 6.283); x.fill();
        x.strokeStyle = 'rgba(110,70,18,.55)'; x.lineWidth = 1; x.stroke();
        if (sx > p.r * .55) { x.fillStyle = 'rgba(107,70,18,.8)'; x.font = `600 ${Math.round(p.r * 1.15)}px Outfit,system-ui`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.save(); x.translate(p.x, p.y); x.scale(sx / p.r, 1); x.fillText('€', 0, 1); x.restore(); }
      });
      if (t - t0 < 2600) requestAnimationFrame(f); else c.remove();
    })(t0);
  };

  /* ---------- telwerk: bedrag rolt naar de nieuwe waarde ---------- */
  B.telwerk = function (el, naar, ms) {
    const van = Number(el.dataset.v || 0); el.dataset.v = naar;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || van === naar) { el.textContent = B.eur(naar); return; }
    const t0 = performance.now(), d = ms || 1100;
    (function f(t) { const k = Math.min(1, (t - t0) / d), e = 1 - Math.pow(1 - k, 4); el.textContent = B.eur(van + (naar - van) * e); if (k < 1) requestAnimationFrame(f); })(t0);
  };

  /* =================== proefmodus (?demo) =================== */
  let D = null;
  function demoInit() {
    const namen = ['de Wilde', 'Borrie', 'Los', 'Homan', 'Hoijtink', 'Feelders', 'Van Nieukerken', 'de Witt Wijnen', 'Van Dijk', 'Mulder', 'Heemskerk'];
    const dag = n => new Date(Date.now() - n * 864e5).toISOString();
    const vb = [
      ['Van Dijk', 'spa Borrie en Van Dijk', 80, ['Borrie', 'Van Dijk'], 4],
      ['Borrie', 'vrijdag dames lunch', 142.10, ['Feelders', 'Borrie', 'de Wilde', 'de Witt Wijnen', 'Van Dijk'], 4],
      ['Borrie', 'hemden dames clubinauguratie', 63.96, ['Van Dijk', 'Feelders', 'de Witt Wijnen', 'Borrie'], 3],
      ['Borrie', 'avondeten tijdens cva mediatraining', 86.49, [], 3],
      ['Homan', 'helm', 25, [], 2],
      ['Mulder', 'uber terug na Ancient', 132, ['Feelders', 'Borrie', 'de Wilde', 'de Witt Wijnen', 'Van Dijk'], 1],
      ['Heemskerk', 'schroeven en lijm timmerclub', 46.5, [], 0]
    ];
    const kl = ['#f4efe6', '#eef2f6', '#f6efe9', '#eef3ee'];
    D = {
      namen, bonnen: vb.map((v, i) => ({ id: 'd' + i, status: 'open', ingediend: dag(v[4]), pasVan: v[0], bedrag: v[2], thumb: demoThumb(v[1], v[2], kl[i % 4]), waarvoor: v[1], voorWie: v[3], ext: 'jpg', type: 'image/jpeg', boeking: null })),
      mails: [],
      hist: [
        { waarvoor: 'avondeten bestuur repetitie', pasVan: 'Los', boeking: { soort: 'GB', gb: 'Eten BG Repres' } },
        { waarvoor: 'helm bestuursbus', pasVan: 'Homan', boeking: { soort: 'GB', gb: 'Reiskosten bestuur' } },
        { waarvoor: 'uber terug na diner', pasVan: 'Feelders', boeking: { soort: 'F', namen: ['Feelders', 'Borrie'] } }
      ],
      gb: null,
      pas: [
        { id: 'p1', status: 'open', datum: isoDag(3), bedrag: 74.97, locatie: 'Albert Heijn Leiden', tijd: '11:55', boeking: { soort: 'GB', gb: 'Eten BG Repres' } },
        { id: 'p2', status: 'open', datum: isoDag(3), bedrag: 39.99, locatie: 'Action Leiden', tijd: '12:04', boeking: { soort: 'GB', gb: 'Kantoorbenodigdheden (vereniging)' } },
        { id: 'p3', status: 'open', datum: isoDag(2), bedrag: 16.53, locatie: 'Uber', tijd: '', boeking: { soort: 'F', namen: ['Los', 'Borrie'] } },
        { id: 'p4', status: 'open', datum: isoDag(1), bedrag: 155, locatie: 'Bloemist Leiden', tijd: '19:27', boeking: { soort: 'X', tekst: 'Kosten bloemen receptie' } }
      ],
      pasLaatste: isoDag(19)
    };
  }
  function isoDag(n) { const d = new Date(Date.now() - n * 864e5); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function demoPasStatus() { const d = new Date(D.pasLaatste + 'T12:00:00'); d.setDate(d.getDate() + 21); return { laatste: D.pasLaatste, volgende: d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'), dagen: 21 }; }
  function demoThumb(tekst, bedrag, kleur) {
    const c = document.createElement('canvas'); c.width = 300; c.height = 420; const x = c.getContext('2d');
    x.fillStyle = '#c9b8a3'; x.fillRect(0, 0, 300, 420);
    x.save(); x.translate(150, 210); x.rotate(-.04); x.fillStyle = kleur; x.fillRect(-105, -185, 210, 370);
    x.fillStyle = '#2a1411'; x.font = '600 17px monospace'; x.textAlign = 'center'; x.fillText('KASSABON', 0, -150);
    x.font = '12px monospace'; x.fillStyle = '#6a5a52';
    for (let i = 0; i < 7; i++) { x.textAlign = 'left'; x.fillText(['Artikel', 'Product', 'Omschr.', 'Item'][i % 4] + ' ' + (i + 1), -88, -110 + i * 22); x.textAlign = 'right'; x.fillText((Math.random() * 20 + 2).toFixed(2), 88, -110 + i * 22); }
    x.fillStyle = '#2a1411'; x.font = '600 15px monospace'; x.textAlign = 'left'; x.fillText('TOTAAL', -88, 80); x.textAlign = 'right'; x.fillText(bedrag.toFixed(2).replace('.', ','), 88, 80);
    x.font = '11px monospace'; x.textAlign = 'center'; x.fillStyle = '#6a5a52'; x.fillText(tekst.slice(0, 26), 0, 120); x.fillText('Bedankt en tot ziens', 0, 150);
    x.restore(); return c.toDataURL('image/jpeg', .7);
  }
  async function demo(q) {
    await new Promise(r => setTimeout(r, 250 + Math.random() * 250));
    if (!D) demoInit();
    const a = q.action, rol = q.token === 'demo-bestuur' ? 'bestuur' : 'quaestor';
    if (a === 'login') return { ok: true, token: q.pw === 'bestuur' ? 'demo-bestuur' : 'demo-quaestor', rol: q.pw === 'bestuur' ? 'bestuur' : 'quaestor' };
    if (!q.token) return { ok: false, error: 'auth' };
    if (a === 'config') { const o = { ok: true, namen: D.namen }; if (rol === 'quaestor') Object.assign(o, { grootboeken: D.gb || demoGb(), meldAdres: 'quaestor@lsvminerva.nl', meldAan: true, link: '', pasDagen: 21, pasCijfers: D.pasCijfers || '', linkPas: '' }); return o; }
    if (a === 'indienen') { const id = 'd' + Date.now(); D.bonnen.push({ id, status: 'open', ingediend: new Date().toISOString(), pasVan: q.pasVan, bedrag: q.bedrag, thumb: q.thumb, waarvoor: q.waarvoor, voorWie: q.voorWie, ext: q.bestand.type === 'application/pdf' ? 'pdf' : 'jpg', type: q.bestand.type, data: q.bestand.data, boeking: null }); return { ok: true, id }; }
    if (a === 'mijn') return { ok: true, bonnen: D.bonnen.filter(b => b.pasVan === q.naam).map(b => ({ id: b.id, status: b.status, ingediend: b.ingediend, bedrag: b.bedrag, waarvoor: b.waarvoor, verwerkt: b.verwerkt || '' })).reverse() };
    if (a === 'intrekken') { D.bonnen = D.bonnen.filter(b => !(b.id === q.id && b.status === 'open')); return { ok: true }; }
    if (a === 'lijst') return { ok: true, open: D.bonnen.filter(b => b.status === 'open'), hist: D.hist, mails: D.mails.slice().reverse() };
    if (a === 'telling') { const o = D.bonnen.filter(b => b.status === 'open'), p = D.pas.filter(b => b.status === 'open'), st = demoPasStatus(); return { ok: true, open: o.length, bedrag: o.reduce((s, b) => s + b.bedrag, 0), pasOpen: p.length, pasBedrag: p.reduce((s, b) => s + b.bedrag, 0), pasLaatste: st.laatste, pasVolgende: st.volgende }; }
    if (a === 'bijwerken') { const b = D.bonnen.find(x => x.id === q.id); Object.assign(b, q.wijz); if ('meenemen' in q.wijz) b.overslaan = !q.wijz.meenemen; return { ok: true }; }
    if (a === 'bestand') { const b = D.bonnen.find(x => x.id === q.id); return { ok: true, type: b.type, ext: b.ext, data: b.data || b.thumb.split(',')[1] }; }
    if (a === 'verwerk') {
      const regels = q.ids.map((id, i) => { const b = D.bonnen.find(x => x.id === id); b.status = 'verwerkt'; b.verwerkt = new Date().toISOString(); D.hist.push({ waarvoor: b.waarvoor, pasVan: b.pasVan, boeking: b.boeking }); return { id, nr: i + 1, pasVan: b.pasVan, bedrag: b.bedrag, waarvoor: b.waarvoor, boeking: b.boeking, ext: b.ext }; });
      const mail = { id: 'm' + Date.now(), datum: new Date().toISOString(), regels, totaal: regels.reduce((s, r) => s + r.bedrag, 0) }; D.mails.push(mail); return { ok: true, mail };
    }
    if (a === 'terugzetten') { const m = D.mails.find(x => x.id === q.mailId); m.regels.forEach(r => { const b = D.bonnen.find(x => x.id === r.id); if (b) b.status = 'open'; }); D.mails = D.mails.filter(x => x !== m); return { ok: true }; }
    if (a === 'instellingen') { if (q.inst.namen) D.namen = q.inst.namen; if (q.inst.grootboeken) D.gb = q.inst.grootboeken; if ('pasCijfers' in q.inst) D.pasCijfers = q.inst.pasCijfers; return Object.assign({ ok: true }, (await demo({ action: 'config', token: q.token }))); }
    if (a === 'pasLijst') return { ok: true, open: D.pas.filter(p => p.status === 'open'), verwerkt: D.pas.filter(p => p.status === 'verwerkt').reverse(), status: demoPasStatus() };
    if (a === 'pasOpslaan') { const b = q.bet; if (b.id) { Object.assign(D.pas.find(p => p.id === b.id), b); return { ok: true, id: b.id }; } const id = 'p' + Date.now(); D.pas.push(Object.assign({ id, status: 'open' }, b)); return { ok: true, id }; }
    if (a === 'pasVerwijderen') { D.pas = D.pas.filter(p => p.id !== q.id); return { ok: true }; }
    if (a === 'pasVerwerk') { (q.koppels || []).forEach(k => { const p = D.pas.find(x => x.id === k.id); if (p) Object.assign(p, { status: 'verwerkt', ref: k.ref, rijDatum: k.rijDatum, verwerkt: isoDag(0) }); }); D.pasLaatste = isoDag(0); return { ok: true, status: demoPasStatus() }; }
    if (a === 'logout') return { ok: true };
    return { ok: false, error: 'Onbekend' };
  }
  function demoGb() {
    return [['Overige verenigingskosten', ['Accountantskosten', 'Vergoeding bestuursgang', 'Reiskosten bestuur', 'Eten BG Repres', 'Diverse verenigingskosten']], ['Representatiekosten', ['Repres vereniging', 'Repres bedrijf']], ['Kosten m.b.t. bedrijfsvoering', ['Kantoorbenodigdheden (vereniging)', 'Drukwerk (vereniging)', 'Automatiseringskosten']], ['Kosten m.b.t. zaal en buffet', ['Glaswerk', 'Diverse kosten buffet']]];
  }
  window.Bonnen = B;
})();
