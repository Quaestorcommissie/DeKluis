/* De Kluis – rekenregels voor commissies (30 dec 2026).
   Alleen rekenen, geen scherm en geen opslag: de pagina commissies.html geeft de documenten mee en tekent de uitkomst.
   Uitgangspunt bij alles: de enige bron is de wekelijkse export. Die geeft de open posten op één dag (de peildatum).
   Daaruit is niet te zien of een maandbedrag is voldaan. Hier staat dus nergens een oordeel over betalen.

   Documenten (alle nieuwe velden zijn optioneel; oude documenten blijven gewoon werken):
     commissie/c/<id>      { id, naam, eindeCommissie, eindeRegeling, maand, korting,
                             start?, toelichting?, status? ('archief'), archiefOp?, kopieVan?, gemaakt? }
     commissie/lid/<sleutel>    één lidmaatschap: { nr, naam, cid, maand ('' = bedrag van de commissie; 0 = echt nul), sinds,
                             maandReden?, maandOp?, eindeRegeling? (afwijkende einddatum), eindeReden?, eindeOp? }
                           Een lid kan in meerdere commissies zitten: elk lidmaatschap is een eigen document.
                           Oude documenten heten commissie/lid/<nr>; nieuwe heten commissie/lid/<nr>_<cid>. Beide vormen
                           worden gelezen; de inhoud (nr en cid) bepaalt bij wie en bij welke commissie het hoort, niet de naam.
                           Leden van een gearchiveerde commissie blijven staan; ze leveren alleen geen uitzondering meer.
     commissie/log/<cid>/<id>   { id, ts, datum, soort, tekst, wie?, nr?, wijz?: [{ veld, oud, nieuw }], oud? }
     commissie/punt/<sleutel>   { sleutel, cid, soort, datum, fase, status ('klaar' | 'open'), notitie, op, leden: [nr] }
     bel/commissie         { nrs: { <nr>: { tot, c } }, bij }   afgeleid; de administratie mag dit lezen. Vorm niet wijzigen. */
(function (root) {
  'use strict';
  const T = s => { const a = String(s).split('-').map(Number); return Date.UTC(a[0], a[1] - 1, a[2]); };
  const iso = t => new Date(t).toISOString().slice(0, 10);
  const isDatum = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) && iso(T(s)) === s;
  const dagen = (a, b) => Math.round((T(b) - T(a)) / 864e5);
  const plusD = (s, n) => iso(T(s) + n * 864e5);
  /* een maand verder; de 31e wordt in een korte maand de laatste dag */
  const plusM = (s, n) => { const a = String(s).split('-').map(Number), t = new Date(Date.UTC(a[0], a[1] - 1 + n, 1)), l = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate(); return iso(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), Math.min(a[2], l))); };
  const vandaag = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const r2 = n => Math.round(n * 100) / 100;
  const leeg = v => v === '' || v == null;

  /* Het maandbedrag van een lid. Een afwijkend bedrag gaat voor, OOK als dat 0 is: alleen leeg betekent "bedrag van de commissie". */
  const heeftMaand = l => !!l && !leeg(l.maand) && isFinite(Number(l.maand));
  const maandVan = (l, c) => heeftMaand(l) ? Math.max(0, Number(l.maand)) : Math.max(0, Number(c && c.maand) || 0);
  const heeftEinde = l => !!l && isDatum(l.eindeRegeling);
  const eindeVan = (l, c) => heeftEinde(l) ? l.eindeRegeling : (c && c.eindeRegeling) || '';
  const heeftUitzondering = l => heeftMaand(l) || heeftEinde(l);
  const isArchief = c => !!c && c.status === 'archief';
  /* de naam van het document voor een nieuw lidmaatschap */
  const lidPad = (nr, cid) => 'commissie/lid/' + nr + '_' + cid;

  /* Resterende termijnen, geteld in hele maanden: het kleinste aantal maanden n waarvoor van + n maanden op of na de einddatum ligt.
     1 dec tot 1 jan is dus één termijn, en dag 30 en dag 31 geven hetzelfde aantal. De incassodag is niet vastgelegd,
     daarom heet dit op het scherm "ongeveer". */
  function termijnen(van, tot) { if (!isDatum(van) || !isDatum(tot) || tot <= van) return 0; let n = 0; while (n < 600 && plusM(van, n) < tot) n++; return n; }

  /* De standen uit de laatste export, en de export van ongeveer een maand eerder (23 tot 37 dagen voor de peildatum, het dichtst bij 30). */
  function standen(laatste, lidDocs) {
    const nu = new Map(), naam = new Map(), D = laatste;
    if (D && Array.isArray(D.L)) D.L.forEach(x => { const nr = String(x[0] == null ? '' : x[0]).trim(); if (!nr) return; nu.set(nr, Number(x[2]) || 0); naam.set(nr, String(x[1] == null ? '' : x[1])); });
    const peil = D && isDatum(D.datum) ? D.datum : null;
    const H = (lidDocs || []).filter(h => h && isDatum(h.datum) && h.s && typeof h.s === 'object').sort((a, b) => a.datum < b.datum ? -1 : 1);
    let eerder = null;
    if (peil) H.forEach(h => { const d = dagen(h.datum, peil); if (d < 23 || d > 37) return; if (!eerder || Math.abs(d - 30) < Math.abs(dagen(eerder.datum, peil) - 30)) eerder = h; });
    return { peil, grens: D ? Number(D.grens) || 1500 : 1500, nu, naam, H, eerder };
  }
  const uitH = v => v == null ? null : Number(Array.isArray(v) ? v[0] : v) || 0;
  /* het verloop van de rekening van één lid: één punt per export waarin het lid staat */
  function reeks(S, nr) {
    const uit = []; S.H.forEach(h => { const v = uitH(h.s[nr]); if (v != null) uit.push([h.datum, v]); });
    if (S.peil && S.nu.has(nr) && !uit.some(p => p[0] === S.peil)) uit.push([S.peil, S.nu.get(nr)]);
    return uit.sort((a, b) => a[0] < b[0] ? -1 : 1);
  }
  /* de rekensom op een datum: rekening van de peildatum min de afgesproken termijnen tot die datum, niet lager dan nul */
  function rekensomOp(l, c, S, datum, nuIso) {
    if (!S.nu.has(l.nr)) return null; const van = S.peil || nuIso, n = termijnen(van, datum);
    return { termijnen: n, afgesproken: r2(n * maandVan(l, c)), rest: Math.max(0, r2(S.nu.get(l.nr) - n * maandVan(l, c))) };
  }
  /* de kengetallen van één lidmaatschap (definities: rapport van de controller) */
  function feiten(l, c, S, nuIso) {
    const saldo = S.nu.has(l.nr) ? S.nu.get(l.nr) : null, maand = maandVan(l, c), einde = eindeVan(l, c), loopt = !isArchief(c) && !!einde && einde >= nuIso;
    const som = loopt ? rekensomOp(l, c, S, einde, nuIso) : null, n = loopt ? termijnen(S.peil || nuIso, einde) : 0;
    let verschil = null;
    if (S.eerder && saldo != null) { const v = uitH(S.eerder.s[l.nr]); verschil = v == null ? { datum: S.eerder.datum, ontbreekt: true } : { datum: S.eerder.datum, bedrag: r2(saldo - v) }; }
    return { saldo, maand, einde, loopt, termijnen: n, afgesproken: r2(n * maand), rekensom: som ? som.rest : null, bovenGrens: !!som && som.rest > S.grens, verschil, eigenMaand: heeftMaand(l), eigenEinde: heeftEinde(l) };
  }

  /* Aandachtspunten. Twee meldmomenten per deadline: vanaf 31 dagen ("maand") en vanaf 7 dagen ("week") vooraf, en alleen
     als de rekensom op die datum boven nul blijft. Eén punt per commissie, soort, datum en moment: leden worden gebundeld.
     De sleutel bevat de datum en het moment, zodat een afgehandeld punt alleen terugkomt als de situatie anders is. */
  function signalen(comms, leden, S, nuIso) {
    const uit = [];
    (comms || []).filter(c => c && c.id && !isArchief(c)).forEach(c => {
      const G = new Map(), leg = (soort, datum, fase, lid, extra) => { const k = [c.id, soort, datum, fase].join('_'); if (!G.has(k)) G.set(k, { sleutel: k, cid: c.id, soort, datum, fase, korting: 0, leden: [] }); const g = G.get(k); Object.assign(g, extra || {}); if (!g.leden.some(x => x.nr === lid.nr)) g.leden.push(lid); };
      const korting = Math.max(0, Number(c.korting) || 0);
      (leden || []).filter(l => l && l.cid === c.id).forEach(l => {
        const e = eindeVan(l, c), saldo = S.nu.has(l.nr) ? S.nu.get(l.nr) : null; if (!e) return;
        if (e < nuIso) { leg('afgelopen', e, 'na', { nr: l.nr, saldo, boven: saldo != null && saldo > S.grens }); return; }
        const toets = (soort, datum, extra) => { const dg = dagen(nuIso, datum); if (dg < 0 || dg > 31 || saldo == null) return; const som = rekensomOp(l, c, S, datum, nuIso); if (!som || som.rest <= 0) return;
          leg(soort, datum, dg <= 7 ? 'week' : 'maand', { nr: l.nr, saldo, maand: maandVan(l, c), termijnen: som.termijnen, rest: som.rest }, extra); };
        /* vallen het einde van de commissietijd en van de regeling op dezelfde dag, dan is dat één punt en geen twee */
        if (korting > 0 && isDatum(c.eindeCommissie) && c.eindeCommissie >= nuIso && c.eindeCommissie !== e && saldo > 0) toets('korting', c.eindeCommissie, { korting });
        toets('regeling', e, korting > 0 && c.eindeCommissie === e ? { korting } : null);
      });
      G.forEach(g => uit.push(g));
    });
    return uit;
  }
  /* is dit punt afgehandeld? Ja zolang de situatie dezelfde is: zelfde commissie, soort, datum en moment (dat is de sleutel)
     en geen lid erbij dat er bij het afhandelen nog niet in stond. */
  function puntStatus(punt, doc) {
    if (!doc || doc.status !== 'klaar') return { status: 'open', nieuw: [] };
    const toen = new Set((doc.leden || []).map(String)), nieuw = punt.leden.map(x => x.nr).filter(nr => !toen.has(nr));
    return { status: nieuw.length ? 'open' : 'klaar', nieuw };
  }

  /* De afgeleide lijst voor de bellijst, de acties en de Excel: per lid alleen een einddatum en de commissienaam.
     Een afwijkende einddatum van het lid telt. Een gearchiveerde commissie levert geen uitzondering.
     Zit een lid in meerdere commissies, dan is 'tot' de laatste einddatum en 'c' de namen met " en " ertussen: van de
     regelingen die op 'nuIso' nog lopen, of van alle als er geen meer loopt (dan is 'tot' voorbij en geldt de gewone grens). */
  function afgeleid(comms, leden, nuIso) {
    const C = new Map((comms || []).filter(c => c && c.id).map(c => [c.id, c])), per = new Map(), nrs = {}; nuIso = nuIso || vandaag();
    (leden || []).forEach(l => { if (!l || !l.nr) return; const c = C.get(l.cid); if (!c || isArchief(c)) return; const tot = eindeVan(l, c); if (!isDatum(tot)) return; const nr = String(l.nr); if (!per.has(nr)) per.set(nr, []); per.get(nr).push({ tot, c: String(c.naam), id: c.id }); });
    [...per.keys()].sort().forEach(nr => { let r = per.get(nr); const lopend = r.filter(x => x.tot >= nuIso); if (lopend.length) r = lopend;
      r.sort((a, b) => a.tot < b.tot ? -1 : a.tot > b.tot ? 1 : a.c.localeCompare(b.c, 'nl'));
      nrs[nr] = { tot: r[r.length - 1].tot, c: [...new Set(r.map(x => x.c))].join(' en ') }; });
    return nrs;
  }

  /* Geplakte namen en nummers herkennen. Er wordt hier niets vastgelegd: de pagina toont eerst de uitkomst.
     st: 'ok' herkend · 'mm' meerdere mogelijkheden · 'hier' zit al in deze commissie
         'nr' nummer staat niet in de laatste export · 'nv' niet gevonden
     ook: de andere lopende commissies waar het lid in zit. Dat is informatie, geen blokkade. */
  const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[.,]/g, ' ').split(/\s+/).filter(Boolean).sort().join(' ');
  function ontleed(tekst, cid, S, leden, comms) {
    const REG = new Map(); S.naam.forEach((n, nr) => REG.set(nr, n)); (leden || []).forEach(l => { if (l && l.nr && l.naam && !REG.has(String(l.nr))) REG.set(String(l.nr), l.naam); });
    const C = new Map((comms || []).map(c => [c.id, c])), uit = [], gezien = new Set();
    String(tekst || '').split(/[\n\t;]+/).flatMap(r => /^[\d\s,]+$/.test(r) ? r.split(/[\s,]+/) : [r]).map(r => r.trim()).filter(Boolean).forEach(ruw => {
      let kand = [], st = '';
      if (/^\d+$/.test(ruw)) { if (REG.has(ruw)) kand = [ruw]; else st = /^\d{3,10}$/.test(ruw) ? 'nr' : 'nv'; }
      else { const n = norm(ruw.replace(/\d+/g, '')), tk = n.split(' ').filter(Boolean), cij = ruw.replace(/\D/g, '');
        if (tk.length) { REG.forEach((naam, nr) => { if (norm(naam) === n) kand.push(nr); });
          if (!kand.length) REG.forEach((naam, nr) => { const pn = norm(naam).split(' '); if (tk.every(t => pn.includes(t))) kand.push(nr); }); }
        if (!kand.length && cij.length >= 3 && REG.has(cij)) kand = [cij]; }
      const rij = { ruw, kand, nr: kand.length === 1 ? kand[0] : (st === 'nr' ? ruw : ''), st, aan: false };
      if (!rij.st) rij.st = !kand.length ? 'nv' : kand.length > 1 ? 'mm' : 'ok';
      if (rij.nr) { if (gezien.has(rij.nr)) return; gezien.add(rij.nr); }
      zetOok(rij, cid, leden, C); rij.aan = rij.st === 'ok'; rij.naam = rij.nr ? (REG.get(rij.nr) || '') : '';
      uit.push(rij);
    });
    return uit;
  }
  function zetOok(rij, cid, leden, C) {
    rij.ook = []; if (!rij.nr) return;
    (leden || []).filter(l => String(l.nr) === rij.nr && C.has(l.cid) && !isArchief(C.get(l.cid))).forEach(l => { if (l.cid === cid) rij.st = 'hier'; else if (!rij.ook.includes(l.cid)) rij.ook.push(l.cid); });
  }

  root.Commissie = { T, iso, isDatum, dagen, plusD, plusM, vandaag, r2, heeftMaand, maandVan, heeftEinde, eindeVan, heeftUitzondering, isArchief, lidPad,
    termijnen, standen, reeks, rekensomOp, feiten, signalen, puntStatus, afgeleid, ontleed, zetOok, norm, MELD_DAGEN: [31, 7], EXPORT_OUD_DAGEN: 14 };
})(typeof window !== 'undefined' ? window : globalThis);
