/* De Kluis – incasso: wat de wekelijkse export uit Exact laat zien over posten in een incasso-opdracht.
   Alleen feiten. De export bewijst niet of een lid heeft betaald; hier staat dus nergens een oordeel.
   Waarneembaar is: welke posten de status Afgeletterd hebben (ze zitten in de lopende incasso-opdracht), en of zo'n post
   in een latere export weer als open post (status Geboekt) staat.

   Documenten:
     bel/incasso/<peildatum>   { datum, metAfgeletterd, leden: { nr: { inc, refs: [[ref, centen]], terug: [{ ref, bedrag, sinds }], g } } }
                               bedragen in centen; g = groep: c commissie, k regeling in De Kluis, x regelingkenmerk in Exact.
                               Een heel groot document wordt gesplitst: bel/incasso/<peildatum>_2, _3, … (zelfde datum).
     incasso/bekeken           { r: { '<nr>_<JJJJ-MM>': { t, n, refs } } }   alleen de Quaestor; t = wanneer bekeken, n = notitie
     hub/incasso               { maand, open }   alleen het aantal, voor het menu op het hoofdscherm
   Er wordt niets afgeleid uit factuurdata. */
(function (root) {
  'use strict';
  const I = {};
  const PRE = 'bel/incasso/', DATUM = /^\d{4}-\d{2}-\d{2}$/;
  I.PAD = PRE; I.BEKEKEN = 'incasso/bekeken'; I.HUB = 'hub/incasso';
  I.MAX = 600000;   /* tekens per document; de server staat ± 900.000 toe */
  I.GROEP = { c: 'Commissie', k: 'Regeling in De Kluis', x: 'Regelingkenmerk in Exact' };
  const cent = v => { const n = Math.round(Number(v) * 100); return isFinite(n) ? n : 0; };
  const obj = x => x && typeof x === 'object' && !Array.isArray(x) ? x : {};
  const lijst = x => Array.isArray(x) ? x : [];

  /* ---------- lezen ---------- */
  /* alle bewaarde exports, oudste eerst; delen van dezelfde peildatum worden samengevoegd */
  I.docs = store => {
    const per = new Map();
    lijst(store && store.list ? store.list(PRE) : []).forEach(d => {
      if (!d || !DATUM.test(String(d.datum || ''))) return;
      const o = per.get(d.datum) || { datum: d.datum, metAfgeletterd: false, leden: {} };
      if (d.metAfgeletterd) o.metAfgeletterd = true;
      Object.assign(o.leden, obj(d.leden)); per.set(d.datum, o);
    });
    return [...per.values()].sort((a, b) => a.datum < b.datum ? -1 : 1);
  };
  I.laatste = store => { const D = I.docs(store); return D.length ? D[D.length - 1] : null; };
  const terugVan = (doc, nr) => lijst(obj(obj(doc.leden)[nr]).terug).filter(t => t && t.ref != null);
  /* sinds wanneer staat deze post onafgebroken opnieuw open? De eerste export van de reeks telt, ook als er later een oudere is ingelezen. */
  function sinds(D, k, nr, ref) { let s = D[k].datum; for (let i = k - 1; i >= 0; i--) { if (!terugVan(D[i], nr).some(t => String(t.ref) === String(ref))) break; s = D[i].datum; } return s; }
  I.vanLid = (store, nr) => {
    const D = I.docs(store); if (!D.length) return null;
    const k = D.length - 1, l = obj(D[k].leden)[String(nr)]; if (!l) return null;
    return { datum: D[k].datum, metAfgeletterd: !!D[k].metAfgeletterd, inc: Number(l.inc) || 0,
      terug: terugVan(D[k], String(nr)).map(t => ({ ref: String(t.ref), bedrag: Number(t.bedrag) || 0, sinds: sinds(D, k, String(nr), t.ref) })) };
  };
  /* per kalendermaand de leden bij wie een post is teruggekomen; nieuwste maand eerst */
  I.maandlijst = store => {
    const D = I.docs(store), loopt = new Map(), alle = [];
    D.forEach((doc, k) => Object.keys(obj(doc.leden)).forEach(nr => terugVan(doc, nr).forEach(t => {
      const sl = nr + '|' + t.ref; let e = loopt.get(sl);
      if (!e || e.k !== k - 1) { e = { nr, ref: String(t.ref), sinds: doc.datum }; alle.push(e); loopt.set(sl, e); }
      e.k = k; e.bedrag = Number(t.bedrag) || 0; e.tot = doc.datum;
    })));
    const groep = nr => { for (let k = D.length - 1; k >= 0; k--) { const l = obj(D[k].leden)[nr]; if (l && l.g) return String(l.g).split('').filter(c => I.GROEP[c]); } return []; };
    const rij = new Map();
    alle.forEach(e => {
      const maand = e.sinds.slice(0, 7), sl = e.nr + '_' + maand;
      const r = rij.get(sl) || { sleutel: sl, maand, nr: e.nr, bedrag: 0, refs: [], sinds: e.sinds, tot: e.tot, nu: false, groep: groep(e.nr) };
      r.bedrag += e.bedrag; if (!r.refs.includes(e.ref)) r.refs.push(e.ref);
      if (e.sinds < r.sinds) r.sinds = e.sinds; if (e.tot > r.tot) r.tot = e.tot; if (e.k === D.length - 1) r.nu = true;
      rij.set(sl, r);
    });
    const mnd = new Map(); [...rij.values()].forEach(r => { if (!mnd.has(r.maand)) mnd.set(r.maand, []); mnd.get(r.maand).push(r); });
    return [...mnd.entries()].sort((a, b) => a[0] < b[0] ? 1 : -1).map(([maand, regels]) => ({ maand, regels: regels.sort((a, b) => a.sinds < b.sinds ? 1 : a.sinds > b.sinds ? -1 : a.nr < b.nr ? -1 : 1) }));
  };
  /* bekeken geldt voor de facturen die er toen stonden; komt er in dezelfde maand een post bij, dan is de regel weer niet bekeken */
  I.isBekeken = (regel, bek) => { const b = obj(obj(bek).r)[regel.sleutel]; return !!b && !!b.t && regel.refs.every(r => lijst(b.refs).map(String).includes(String(r))); };
  I.open = (store, maand) => { const bek = store.get(I.BEKEKEN), m = I.maandlijst(store).find(x => x.maand === maand); return m ? m.regels.filter(r => !I.isBekeken(r, bek)).length : 0; };
  /* het getal voor het menu bijwerken (alleen de Quaestor kan dit schrijven) */
  I.telBij = (store, maand) => { const n = I.open(store, maand), h = store.get(I.HUB); if (!h || h.open !== n || h.maand !== maand) store.set(I.HUB, { maand, open: n }, 0); return n; };

  /* ---------- wie doet ertoe ---------- */
  /* leden met een commissieregeling (c) of een regeling die in De Kluis is vastgelegd (k); het regelingkenmerk (x) komt uit de export zelf */
  I.groepen = store => {
    const G = new Map(), zet = (nr, c) => { nr = String(nr == null ? '' : nr).trim(); if (!nr) return; const g = G.get(nr) || ''; if (!g.includes(c)) G.set(nr, g + c); };
    Object.keys(obj(obj(store.get('bel/commissie')).nrs)).forEach(nr => zet(nr, 'c'));
    lijst(store.list('actie/')).forEach(a => { let r = false; lijst(a && a.log).forEach(l => { if (l && l.t === 'regeling') r = true; else if (l && l.t === 'regeling einde') r = false; }); if (r || (a && a.regeling)) zet(a.nr || a._id, 'k'); });
    lijst(store.list('afspraak/')).forEach(a => { if (a && /regeling/i.test(String(a.soort || '')) && a.controle !== 'afgekeurd') zet(a.nr, 'k'); });
    return G;
  };

  /* ---------- bouwen bij het inlezen ---------- */
  /* posten: [{ nr, fn (factuurnummer), b (open bedrag in euro), afg (Afgeletterd), gb (Geboekt), reg (regelingkenmerk) }]
     eerdere: wat I.docs(store) geeft. Alleen exports van vóór deze peildatum tellen mee. */
  I.bouw = ({ datum, posten, groepen, eerdere, metAfgeletterd }) => {
    const voor = lijst(eerdere).filter(d => d.datum < datum), vorig = voor.length ? voor[voor.length - 1] : null;
    const G = groepen instanceof Map ? groepen : new Map(Object.entries(obj(groepen)));
    const P = new Map(); let afgN = 0;
    lijst(posten).forEach(p => {
      if (p.afg) afgN++;
      const nr = String(p.nr); let o = P.get(nr); if (!o) { o = { afg: new Map(), gb: new Map(), inc: 0, x: false }; P.set(nr, o); }
      if (p.reg) o.x = true; const c = cent(p.b), fn = String(p.fn == null ? '' : p.fn).trim();
      if (p.afg) { o.inc += c; if (fn) o.afg.set(fn, (o.afg.get(fn) || 0) + c); }
      else if (p.gb && fn) o.gb.set(fn, (o.gb.get(fn) || 0) + c);
    });
    const leden = {};
    P.forEach((o, nr) => {
      const g = (G.get(nr) || '') + (o.x ? 'x' : ''); if (!g) return;
      const gezien = new Set(); voor.forEach(d => lijst(obj(obj(d.leden)[nr]).refs).forEach(r => gezien.add(String(r[0]))));
      const was = vorig ? terugVan(vorig, nr) : [], terug = [];
      o.gb.forEach((c, fn) => { if (c > 0 && gezien.has(fn) && !o.afg.has(fn)) { const v = was.find(t => String(t.ref) === fn); terug.push({ ref: fn, bedrag: c, sinds: v && DATUM.test(String(v.sinds)) ? v.sinds : datum }); } });
      leden[nr] = { inc: o.inc, refs: [...o.afg.entries()].filter(([, c]) => c !== 0), terug, g };
    });
    return { datum, metAfgeletterd: metAfgeletterd != null ? !!metAfgeletterd : afgN > 0, leden };
  };
  /* te groot voor één document? Dan de leden over meer documenten verdelen. Geeft [[pad, document], …]. */
  I.splits = (doc, max) => {
    max = max || I.MAX; const kop = { datum: doc.datum, metAfgeletterd: doc.metAfgeletterd };
    if (JSON.stringify(doc).length <= max) return [[PRE + doc.datum, doc]];
    const uit = []; let deel = {}, n = 0;
    Object.keys(doc.leden).forEach(nr => { const l = JSON.stringify(doc.leden[nr]).length + nr.length + 4; if (n && n + l > max - 200) { uit.push(deel); deel = {}; n = 0; } deel[nr] = doc.leden[nr]; n += l; });
    uit.push(deel);
    return uit.map((leden, k) => [PRE + doc.datum + (k ? '_' + (k + 1) : ''), Object.assign({}, kop, { deel: k + 1, delen: uit.length, leden })]);
  };
  /* bewaren: alleen de documenten van deze peildatum worden overschreven; een deel dat niet meer nodig is verdwijnt */
  I.bewaar = (store, datum, posten, metAfgeletterd) => {
    const doc = I.bouw({ datum, posten, groepen: I.groepen(store), eerdere: I.docs(store), metAfgeletterd });
    const delen = I.splits(doc), nu = new Set(delen.map(d => d[0]));
    lijst(store.list(PRE)).forEach(d => { if (d && d.datum === datum && !nu.has(d._pad)) store.set(d._pad, null, 0); });
    delen.forEach(([pad, d]) => store.set(pad, d, 0));
    return doc;
  };

  /* ---------- tonen ---------- */
  /* de feitelijke regels voor een dossier; platte tekst. Leeg als er over dit lid niets is bewaard. */
  I.zinnen = (v, o) => {
    if (!v) return []; const E = o.euro, dk = o.datum, uit = [];
    if (!v.metAfgeletterd) uit.push('Deze export bevat geen incasso-opdracht.');
    else if (v.inc) uit.push(`In de incasso van ${dk(v.datum)}: ${E(v.inc / 100)}`);
    else uit.push(`In de export van ${dk(v.datum)} staat geen post van dit lid in de incasso.`);
    const per = new Map(); v.terug.forEach(t => { if (!per.has(t.sinds)) per.set(t.sinds, []); per.get(t.sinds).push(t); });
    [...per.entries()].sort((a, b) => a[0] < b[0] ? -1 : 1).forEach(([s, l]) => uit.push(`Staat opnieuw open sinds ${dk(s)}: ${E(l.reduce((n, t) => n + t.bedrag, 0) / 100)} (factuur ${l.map(t => t.ref).join(', ')}). Dit kan een stornering zijn; kijk in Exact.`));
    return uit;
  };
  root.Incasso = I;
})(typeof window !== 'undefined' ? window : globalThis);
