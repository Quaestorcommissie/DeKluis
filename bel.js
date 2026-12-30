/* De Kluis – belronde.
   Bepaalt wie de administratie belt, in welke volgorde, en wat de stand per lid is.
   Gedeeld door bellen.html (administratie) en belronde.html (de Quaestor kijkt mee): beide zien dus precies hetzelfde.
   Bron: de laatst bewaarde ouderdomsanalyse, de afspraken en het logboek per lid (actie/<nr>).
   Regels overgenomen uit de Excel 'Controle debiteuren': maximaal 3 pogingen, 2 werkdagen tussen twee pogingen.
   Afgesproken met de Quaestor (26 december 2026):
   - een weekdoel in plaats van een aantal per dag; acties die aan een datum vastzitten staan altijd bovenaan;
   - na een niet nagekomen afspraak belt de administratie één keer na: het bedrag moet dezelfde dag binnen zijn, anders gaat het lid
     naar de Quaestor. Een tweede termijn kan alleen als uitzondering, met reden, en één keer per lid;
   - na twee gesprekken zonder afspraak gaat het lid naar de Quaestor;
   - wie net boven de grens zit en meestal goed betaalt, krijgt eerst een bericht en komt pas na een week zonder betaling
     op de bellijst (zo wordt iedereen snel benaderd en blijft de bellijst behapbaar);
   - een sommatie is geen standaardstap: De Kluis geeft per lid een advies (zie sommatie()). */
(function () {
  'use strict';
  const STD = { perWeek: 35, tussen: 2, pogingen: 3, opvolgen: 7, gesprekken: 2, licht: 500, reactie: 7, oproep: 7 };
  const UIT = [
    { t: 'regeling toegezegd', naam: 'Opgenomen – afspraak', kort: 'Afspraak', kl: 'g', excel: 'Opgenomen - afspraak' },
    { t: 'gebeld', naam: 'Opgenomen – geen afspraak', kort: 'Gesproken', kl: 'a', excel: 'Opgenomen - geen afspraak' },
    { t: 'niet bereikt', naam: 'Niet opgenomen', kort: 'Niet opgenomen', kl: 'n', excel: 'Niet opgenomen' },
    { t: 'doorzetten', naam: 'Doorzetten naar de Quaestor', kort: 'Doorgezet', kl: 'r', excel: 'Doorzetten deurwaarder' },
    { t: 'nvt', naam: 'Niet van toepassing', kort: 'N.v.t.', kl: 'm', excel: 'Niet van toepassing' }
  ];
  const UITNAAM = Object.assign({ heropend: 'Teruggezet op de bellijst', achteraan: 'Achteraan gezeten', sommatie: 'Sommatie verstuurd', deurwaarder: 'Deurwaarder ingeschakeld', afbetaald: 'Afbetaling', notitie: 'Notitie', controle: 'Afspraak gecontroleerd', 'betaalt vandaag': 'Nabel: betaalt vandaag', uitzondering: 'Uitzondering: tweede termijn', 'belofte gemist': 'Afspraak niet nagekomen', 'belofte nagekomen': 'Afspraak nagekomen',
    'verkeerd nummer': 'Verkeerd nummer', bericht: 'Bericht gestuurd', regeling: 'Regeling vastgelegd', 'regeling einde': 'Regeling gestopt', 'laatste oproep': 'Laatste oproep verstuurd' }, Object.fromEntries(UIT.map(u => [u.t, u.naam])));
  const STAND = {
    terug: ['Terugbellen', 'r'], nabel: ['Nabel na gemiste afspraak', 'r'], controle: ['Afspraak controleren', 'a'], controle2: ['Betaling na nabel controleren', 'a'],
    wachtbetaling: ['Zou vandaag betalen', 'a'], bericht: ['Bericht sturen', 'b'], wachtreactie: ['Wacht op reactie', 'm'],
    regeling: ['Regeling loopt', 'g'], regcheck: ['Regeling controleren', 'a'],
    eerst: ['Eerste keer bellen', 'b'], na: ['Nabellen', 'b'], opv: ['Opvolgen', 'b'],
    afspraak: ['Afspraak loopt', 'g'], voorstel: ['Voorstel bij de Quaestor', 'a'], quaestor: ['Ligt bij de Quaestor', 'm'],
    door: ['Doorgezet naar de Quaestor', 'r'], nvt: ['Niet van toepassing', 'm'], onder: ['Onder de grens', 'g']
  };
  const TAAK = ['terug', 'nabel', 'controle', 'controle2', 'eerst', 'na', 'opv', 'bericht', 'regcheck'];
  const BEL = ['terug', 'nabel', 'eerst', 'na', 'opv', 'regcheck'];   // hiervoor moet gebeld worden
  const WEEKTAAK = ['eerst', 'na', 'opv', 'regcheck', 'bericht'];     // mag ergens deze week; pas te laat als de week voorbij is
  /* logregels die tellen als een gesprek of belpoging van de administratie (voor het weekdoel) */
  const TELT = ['regeling toegezegd', 'gebeld', 'niet bereikt', 'verkeerd nummer', 'doorzetten', 'nvt', 'betaalt vandaag', 'uitzondering'];
  /* regels die iets zeggen over wat er na een gemiste afspraak is gebeurd */
  const VERVOLG = ['betaalt vandaag', 'controle', 'gebeld', 'achteraan', 'regeling toegezegd', 'heropend', 'doorzetten', 'nvt', 'sommatie', 'niet bereikt', 'verkeerd nummer', 'uitzondering'];

  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const pd = s => { const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
  const plus = (s, n) => { const d = pd(s); d.setDate(d.getDate() + n); return iso(d); };
  const dagen = (a, b) => Math.round((pd(b) - pd(a)) / 864e5);
  /* n werkdagen verder (zaterdag en zondag tellen niet; feestdagen kent De Kluis niet) */
  function werkdag(s, n) { const d = pd(s); let k = 0; while (k < n) { d.setDate(d.getDate() + 1); const w = d.getDay(); if (w !== 0 && w !== 6) k++; } return iso(d); }
  const E0 = new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
  const E2 = new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' });
  const DK = new Intl.DateTimeFormat('nl-NL', { day: 'numeric', month: 'short' });
  const dk = s => DK.format(pd(s));
  const zin = t => String(t || '').replace(/[.\s]+$/, '');
  const maandag = s => { const d = pd(s); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return iso(d); };
  const bedragT = a => Number(a.bedrag) ? E2.format(Number(a.bedrag)) : 'bedrag niet vastgelegd';
  const plusMaanden = (s, n) => { const d = pd(s); d.setMonth(d.getMonth() + n); return iso(d); };
  const DAG = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];
  /* wanneer was een belpoging: dag en dagdeel (het dagdeel alleen als het tijdstip bekend is) */
  const moment = l => { if (l.ts) { const d = new Date(l.ts), u = d.getHours(); return DAG[d.getDay()] + (u < 12 ? 'ochtend' : u < 18 ? 'middag' : 'avond'); } return DAG[pd(l.datum).getDay()]; };
  /* 'Koning, P. de' -> 'P. de Koning' (voor een aanhef als de voornaam nog niet bekend is) */
  const naamVoluit = n => { const m = String(n || '').split(','); return m.length > 1 ? (m.slice(1).join(',').trim() + ' ' + m[0].trim()).replace(/\s+/g, ' ') : String(n || ''); };

  function instellingen(store) {
    const d = store && store.get('bel/instellingen') || {}; const o = { naam: String(d.naam || '').slice(0, 40) };
    Object.keys(STD).forEach(k => { const v = Math.round(Number(d[k])); o[k] = v > 0 && v < 100000 ? v : STD[k]; });
    if (d.licht === 0) o.licht = 0;                                         // 0 = iedereen meteen bellen
    o.pauze = Array.isArray(d.pauze) ? d.pauze.map(String) : [];            // maandagen van weken zonder weekdoel (vrij)
    o.doelen = Array.isArray(d.doelen) ? d.doelen.filter(x => x && x.vanaf && x.perWeek > 0) : [];   // welk weekdoel gold vanaf welke maandag
    return o;
  }
  /* het weekdoel dat in een bepaalde week gold (de Quaestor kan het doel aanpassen zonder de reeks van eerdere weken te breken) */
  const doelVoor = (inst, ma) => { let v = inst.perWeek; const l = inst.doelen.slice().sort((a, b) => a.vanaf < b.vanaf ? -1 : 1); if (l.length) { v = l[0].perWeek; l.forEach(x => { if (x.vanaf <= ma) v = x.perWeek; }); } return v; };

  /* stand en taak voor één lid */
  function stand(p, c) {
    const A = window.Afspraak, vandaag = c.vandaag, I = c.inst;
    const mijn = c.afs.filter(a => a && String(a.nr || '').trim() === p.nr);
    const log = ((c.actie && c.actie.log) || []).slice().sort((a, b) => (a.datum || '') < (b.datum || '') ? -1 : (a.datum || '') > (b.datum || '') ? 1 : 0);
    const uit = { log, afs: mijn, pogingen: 0, taak: null, laatste: log.length ? log[log.length - 1] : null };
    const zet = (st, uitleg, op, extra) => { uit.st = st; uit.uitleg = uitleg; if (TAAK.includes(st)) uit.taak = Object.assign({ soort: st, op: op || vandaag }, extra || {}); else uit.op = op || ''; return uit; };

    const afgekeurd = mijn.filter(a => A.vanAdmin(a) && a.status === 'open' && a.controle === 'afgekeurd')[0];
    if (afgekeurd) {
      const vanaf = afgekeurd.controleOp || '', ts = afgekeurd.controleTs || 0;
      const erna = log.filter(l => (l.t === 'niet bereikt' || l.t === 'verkeerd nummer') && (ts && l.ts ? l.ts > ts : (l.datum || '') > vanaf)), mis = erna[erna.length - 1];
      uit.pogingen = erna.length;
      return zet('terug', `De Quaestor heeft de afspraak van ${Number(afgekeurd.bedrag) ? E2.format(Number(afgekeurd.bedrag)) : 'onbekend bedrag'} op ${dk(afgekeurd.datum)} afgekeurd${afgekeurd.controleNotitie ? ': ' + zin(afgekeurd.controleNotitie) : ''}. Bel terug en maak een nieuwe afspraak.`, mis ? werkdag(mis.datum, mis.t === 'verkeerd nummer' ? 1 : I.tussen) : (vanaf || vandaag), { afspraak: afgekeurd });
    }
    if (log.some(l => l.t === 'deurwaarder')) return zet('quaestor', 'De deurwaarder is ingeschakeld. Niet meer bellen.');
    const lopend = mijn.filter(A.actief).sort((a, b) => a.datum < b.datum ? -1 : 1);
    const teControleren = lopend.filter(a => A.vanAdmin(a) && a.datum <= vandaag)[0];
    if (teControleren) return zet('controle', `${teControleren.soort || 'Afspraak'}: ${Number(teControleren.bedrag) ? E2.format(Number(teControleren.bedrag)) : 'bedrag niet vastgelegd'} zou op ${dk(teControleren.datum)} betaald zijn. Kijk of het binnen is.`, teControleren.datum, { afspraak: teControleren });
    if (lopend.length) { const a = lopend[0]; return A.vanAdmin(a) ? zet('afspraak', `${a.soort || 'Afspraak'}: ${Number(a.bedrag) ? E2.format(Number(a.bedrag)) : 'bedrag niet vastgelegd'} op ${dk(a.datum)}. Daarna controleren.`, a.datum) : zet('quaestor', `Afspraak met de Quaestor loopt: ${E2.format(Number(a.bedrag) || 0)} op ${dk(a.datum)}.`, a.datum); }
    const voorstel = mijn.filter(a => A.vanAdmin(a) && a.status === 'open' && a.voorstel && (a.controle || 'open') === 'open')[0];
    if (voorstel) return zet('voorstel', `Voorstel buiten de spelregels (${E2.format(Number(voorstel.bedrag) || 0)} op ${dk(voorstel.datum)}) wacht op het besluit van de Quaestor.`);
    if (!(p.saldoNa > c.grens)) return zet('onder', 'Staat onder de schorsingsgrens.');

    /* het logboek sinds de schorsing doorlopen */
    let st = 'eerst', n = 0, g = 0, laatstePoging = null, laatsteContact = null, anker = null, som = '', bericht = null, reg = null;
    const vast = () => st === 'door' || st === 'som' || st === 'oproep' || st === 'regeling';   // ligt bij de Quaestor of loopt: een losse poging of gesprek verandert dat niet
    log.filter(l => (l.datum || '') >= p.logVanaf).forEach(l => {
      /* doorgezet of sommatie: het lid ligt bij de Quaestor tot die het terugzet; een losse belpoging verandert dat niet */
      if (l.t === 'niet bereikt' || l.t === 'verkeerd nummer') { n++; laatstePoging = l; if (!vast() && st !== 'nvt') st = 'na'; }
      else if (l.t === 'gebeld' || l.t === 'achteraan' || l.t === 'regeling toegezegd' || l.t === 'betaalt vandaag' || l.t === 'uitzondering' || (l.t === 'controle' && l.ok)) {
        laatsteContact = l; if (l.t === 'gebeld') g++; else if (l.t !== 'achteraan') g = 0;
        if (!vast()) { n = 0; st = 'opv'; anker = l; } }
      else if (l.t === 'bericht') bericht = l;
      else if (l.t === 'regeling') { st = 'regeling'; reg = l; anker = l; n = 0; g = 0; }
      else if (l.t === 'regeling einde') { if (st === 'regeling') st = 'eerst'; reg = null; n = 0; g = 0; anker = l; laatsteContact = l; }
      else if (l.t === 'laatste oproep') { st = 'oproep'; anker = l; }
      else if (l.t === 'nvt') { st = 'nvt'; anker = l; n = 0; g = 0; }
      else if (l.t === 'doorzetten') { st = 'door'; anker = l; }
      else if (l.t === 'sommatie') { st = 'som'; som = l.datum; anker = l; }
      else if (l.t === 'heropend') { st = 'eerst'; n = 0; g = 0; anker = l; laatsteContact = l; reg = null; bericht = null; }
    });
    mijn.forEach(a => { if (a.sommatie && a.sommatie >= p.logVanaf && a.sommatie > som && !(anker && anker.t === 'heropend' && anker.datum >= a.sommatie)) { som = a.sommatie; st = 'som'; } });
    uit.pogingen = n;
    uit.gesprekken = g;
    uit.magUitzondering = !log.some(l => l.t === 'uitzondering') && !mijn.some(a => a.uitzondering);

    /* Niet nagekomen afspraak: één nabel. Het bedrag moet die dag binnen zijn, anders gaat het lid naar de Quaestor. */
    const gemist = mijn.filter(a => a.status === 'niet').map(a => ({ a, d: a.afgerond ? iso(new Date(a.afgerond)) : a.datum })).filter(x => x.d >= p.logVanaf).sort((x, y) => x.d < y.d ? 1 : -1)[0];
    if (gemist) {
      const erna = log.filter(l => VERVOLG.includes(l.t) && (l.t !== 'controle' || l.ok) && (gemist.a.afgerond && l.ts ? l.ts > gemist.a.afgerond : (l.datum || '') > gemist.d)), laatste = erna[erna.length - 1];
      const wat = `${gemist.a.soort || 'afspraak'} van ${bedragT(gemist.a)} op ${dk(gemist.a.datum)}`;
      uit.gemist = gemist.a;
      if (!laatste) {
        if (gemist.a.uitzondering) return zet('door', `Ook de tweede termijn (uitzondering, ${wat}) is niet nagekomen. De Quaestor beslist over het vervolg.`, gemist.d);
        return zet('nabel', `Niet nagekomen: ${wat}. Bel één keer na: het bedrag moet vandaag binnen zijn, anders gaat het naar de Quaestor.`, gemist.d, { afspraak: gemist.a });
      }
      if (laatste.t === 'betaalt vandaag') {
        const op = werkdag(laatste.datum, 1);
        return zet(op <= vandaag ? 'controle2' : 'wachtbetaling', op <= vandaag ? `Zei bij de nabel op ${dk(laatste.datum)} dezelfde dag te betalen (${wat}). Kijk of het binnen is.` : `Zei bij de nabel vandaag te betalen (${wat}). De volgende werkdag controleer je of het binnen is.`, op, { afspraak: gemist.a });
      }
    }

    if (st === 'nvt') return zet('nvt', `Niet van toepassing${anker.notitie ? ': ' + zin(anker.notitie) : ''} (${dk(anker.datum)}).`);
    if (st === 'door') return zet('door', `Doorgezet op ${dk(anker.datum)}${anker.notitie ? ': ' + zin(anker.notitie) : ''}. De Quaestor beslist over het vervolg.`);
    if (st === 'oproep') {
      const tot = plus(anker.datum, I.oproep);
      if (vandaag <= tot) return zet('quaestor', `Laatste oproep verstuurd op ${dk(anker.datum)}. Het lid heeft tot ${dk(tot)} om te reageren.`, tot);
      uit.oproepVerlopen = true;
      return zet('door', `De laatste oproep van ${dk(anker.datum)} is verlopen zonder reactie. De Quaestor beslist over het vervolg.`, tot);
    }
    if (st === 'som') return zet('quaestor', dagen(som, vandaag) < 14 ? `Sommatie verstuurd op ${dk(som)}. De betaaltermijn loopt tot ${dk(plus(som, 14))}.` : `Sommatietermijn verlopen op ${dk(plus(som, 14))}. De Quaestor beslist over het vervolg.`);
    /* Regeling die de administratie heeft vastgelegd: van de bellijst. Bij elke nieuwe ouderdomsanalyse kijkt De Kluis of het saldo daalt. */
    if (st === 'regeling' && reg) {
      uit.regeling = reg;
      const s0 = Number(reg.saldo0) || 0, m = Number(reg.maand) || 0, gedaald = !(s0 > 0) || p.saldo < s0 - 0.99;
      const wat = `Regeling${m ? ' van ' + E0.format(m) + ' per maand' : ''}, vastgelegd op ${dk(reg.datum)}`;
      const alGebeld = laatsteContact && laatsteContact !== reg && (laatsteContact.datum || '') >= c.peil;
      if (dagen(reg.datum, c.peil) >= 35 && !gedaald && !alGebeld) return zet('regcheck', `${wat}: het saldo is niet gedaald (was ${E0.format(s0)}, nu ${E0.format(p.saldo)} in de ouderdomsanalyse van ${dk(c.peil)}). Bel en vraag wat er aan de hand is.`, c.peil);
      return zet('regeling', `${wat}.${s0 && dagen(reg.datum, c.peil) > 0 ? ` Saldo was ${E0.format(s0)}, nu ${E0.format(p.saldo)}.` : ''} De Kluis controleert bij elke ouderdomsanalyse of het saldo daalt.`);
    }
    if (st === 'na') {
      if (n >= I.pogingen) return zet('door', `${n} pogingen zonder gehoor (laatste op ${dk(laatstePoging.datum)}). Gaat vanzelf naar de Quaestor.`, laatstePoging.datum);
      const fout = laatstePoging.t === 'verkeerd nummer';
      /* laat zien wanneer er eerder is gebeld, zodat de volgende poging op een ander moment valt */
      const eerder = log.filter(l => (l.datum || '') >= p.logVanaf && (l.t === 'niet bereikt' || l.t === 'verkeerd nummer')).slice(-n).map(moment);
      uit.eerder = eerder;
      return zet('na', fout ? `Verkeerd nummer op ${dk(laatstePoging.datum)}. Zoek een ander nummer en bel opnieuw.` : `Niet opgenomen op ${dk(laatstePoging.datum)} (${eerder.join(', ')}). Poging ${n + 1} van ${I.pogingen}: probeer een ander moment van de dag.`, werkdag(laatstePoging.datum, fout ? 1 : I.tussen), { poging: n + 1 });
    }
    if (st === 'opv') {
      if (g >= I.gesprekken) return zet('door', `${g} gesprekken zonder afspraak (laatste op ${dk(laatsteContact.datum)}). Gaat vanzelf naar de Quaestor.`, laatsteContact.datum);
      if (laatsteContact.t === 'controle') return zet('opv', `Betaald volgens de controle van ${dk(laatsteContact.datum)}. Het saldo staat in de laatste ouderdomsanalyse nog boven de grens.`, plus(laatsteContact.datum, I.opvolgen));
      return zet('opv', `Gesproken op ${dk(laatsteContact.datum)}${laatsteContact.notitie ? ': ' + zin(laatsteContact.notitie) : ''}. Nog geen afspraak.${I.gesprekken - g === 1 ? ' Lukt het nu weer niet, dan gaat het lid naar de Quaestor.' : ''}`, plus(laatsteContact.datum, I.opvolgen));
    }
    /* Lichte gevallen krijgen eerst een bericht; zonder betaling binnen de reactietermijn komen ze op de bellijst. */
    if (!(anker && anker.t === 'heropend')) {
      if (bericht) {
        const tot = plus(bericht.datum, I.reactie); uit.bericht = bericht;
        if (vandaag < tot) return zet('wachtreactie', `Bericht gestuurd op ${dk(bericht.datum)}. Is er op ${dk(tot)} niet betaald, dan komt het lid op de bellijst.`, tot);
        return zet('eerst', `Bericht gestuurd op ${dk(bericht.datum)}, maar het saldo staat nog boven de grens. Bel: leg de schorsing uit en bied een regeling aan.`, tot, { poging: 1 });
      }
      const G = p.gedrag || {}, boven = p.saldoNa - c.grens;
      if (I.licht > 0 && boven <= I.licht && (G.cat === 'goed' || G.cat === 'redelijk') && !(G.beloftes && G.beloftes.niet))
        return zet('bericht', `Net boven de grens (${E0.format(boven)}) en betaalt meestal goed. Stuur eerst een bericht. Is er na ${I.reactie} dagen niet betaald, dan komt het lid op de bellijst.`, vandaag);
    }
    if (anker && anker.t === 'heropend') return zet('eerst', `Teruggezet door de Quaestor op ${dk(anker.datum)}${anker.notitie ? ': ' + zin(anker.notitie) : ''}.`, anker.datum, { poging: 1, vanQ: true });
    return zet('eerst', `${p.nieuw ? 'Nieuw geschorst' : 'Geschorst sinds ' + dk(p.sinds)}. Nog niet gebeld. Leg de schorsing uit en bied een regeling aan.`, vandaag, { poging: 1 });
  }

  /* volgorde: hoe hoger, hoe eerder bellen. Elke reden staat erbij, zodat de volgorde uit te leggen is. */
  function score(i, c) {
    const w = []; let s = 0; const tel = (pt, t) => { pt = Math.round(pt); if (pt > 0) { s += pt; w.push({ pt, t }); } };
    const boven = Math.max(0, i.saldoNa - c.grens);
    tel(35 * Math.min(1, boven / 2500), `${E0.format(boven)} boven de schorsingsgrens`);
    const sh = i.saldo > 0 ? Math.min(1, Math.max(0, i.a[3]) / i.saldo) : 0;
    tel(20 * sh, `${Math.round(sh * 100)}% ouder dan 90 dagen`);
    if (i.consumeert) tel(15, 'consumeert nog terwijl geschorst');
    tel({ slecht: 15, matig: 10, redelijk: 4, goed: 0 }[i.gedrag.cat] || 0, 'betaalgedrag ' + i.gedrag.catNaam.toLowerCase());
    tel(10 * Math.min(1, dagen(i.sinds, c.vandaag) / 60), `${dagen(i.sinds, c.vandaag)} dagen geschorst`);
    if (i.taak && i.taak.op < c.vandaag) tel(5, 'stond eerder gepland');
    return { score: Math.min(100, s), waarom: w };
  }

  /* alles wat nodig is om een lid te beoordelen, één keer opgehaald */
  function context(store, opts) {
    opts = opts || {};
    const vandaag = opts.vandaag || iso(new Date()), inst = instellingen(store);
    const D = store.get('ouderdom/laatste');
    if (!D || !D.L) return { ok: false, inst, vandaag };
    const grens = Number(D.grens) || 1500, peil = D.datum;
    const hist = store.list('ouderdom/lid/').filter(d => d && d.datum && d.s && d.datum <= peil).sort((a, b) => a.datum < b.datum ? -1 : 1);
    return { ok: true, store, vandaag, inst, grens, peil, hist, leden: window.Gedrag.uitDoc(D), afs: store.list('afspraak/') };
  }
  /* één lid volledig uitgewerkt: saldo, stand, taak, betaalgedrag en volgorde */
  function lid(c, nr) {
    const l = c.leden.get(String(nr)); if (!l) return null;
    const { store, peil, grens, hist, vandaag } = c;
    const betaald = window.Betaling.som(store, l.nr, peil), saldoNa = Math.round((l.saldo - betaald) * 100) / 100;
    let sinds = peil; for (let k = hist.length - 1; k >= 0; k--) { const v = hist[k].s[l.nr]; if (v && v[0] > grens) sinds = hist[k].datum < sinds ? hist[k].datum : sinds; else if (hist[k].datum < peil) break; }
    const actie = store.get('actie/' + l.nr) || null;
    /* Was het lid al geschorst op de oudste peildatum die De Kluis kent, dan is het echte begin onbekend: het hele logboek telt mee. */
    const logVanaf = hist.length && sinds > hist[0].datum ? sinds : '';
    const p = Object.assign({}, l, { betaald, saldoNa, sinds, logVanaf, geschorst: saldoNa > grens, nieuw: sinds === peil && hist.some(d => d.datum < peil), consumeert: l.consN > 0 && l.saldo - (l.a[0] || 0) > grens, actie });
    p.gedrag = window.Gedrag.bereken(l, { grens, afspraken: c.afs, actie });
    const i = Object.assign(p, stand(p, Object.assign({}, c, { actie })));
    Object.assign(i, score(i, c));
    i.stNaam = STAND[i.st][0]; i.stKl = STAND[i.st][1];
    if (i.taak) { i.taak.nu = i.taak.op <= vandaag; i.taak.teLaat = WEEKTAAK.includes(i.st) && !i.taak.vanQ ? i.taak.op < maandag(vandaag) : i.taak.op < vandaag; }
    i.voornaam = (actie && actie.voornaam) || '';
    i.vandaagGedaan = i.log.some(x => x.door === 'administratie' && x.datum === vandaag);
    return i;
  }

  function lijst(store, opts) {
    opts = opts || {};
    const c = context(store, opts), inst = c.inst, vandaag = c.vandaag;
    if (!c.ok) return { ok: false, inst, items: [], opDatum: [], berichten: [], week: [], vandaag: [], later: [], gepland: [], telling: {}, gedaan: 0, gedaanWeek: 0, doel: inst.perWeek, achter: 0, pauze: false, reeks: 0, weken: [], c };
    const metAfspraak = new Set(c.afs.filter(a => a && window.Afspraak.vanAdmin(a) && a.status === 'open').map(a => String(a.nr || '').trim()));
    const items = [];
    /* Leden met een lopende commissieregeling staan niet op de bellijst (besluit Quaestor, 29 dec 2026). Een lopende afspraak van de administratie blijft wel zichtbaar. */
    const comm = (store && store.get('bel/commissie') || {}).nrs || {}, vandaagIso = new Date().toLocaleDateString('sv-SE');
    c.leden.forEach(l => { if (!(l.saldo > c.grens) && !metAfspraak.has(l.nr)) return; if (comm[l.nr] && comm[l.nr].tot >= vandaagIso && !metAfspraak.has(l.nr)) return; const i = lid(c, l.nr); if (i.geschorst || metAfspraak.has(l.nr)) items.push(i); });
    const RANG = { terug: 0, nabel: 1, controle2: 2, controle: 2 };
    const rang = i => RANG[i.st] != null ? RANG[i.st] : (i.taak && i.taak.vanQ ? 2.5 : 3);
    const volg = (x, y) => (rang(x) - rang(y)) || (y.score - x.score) || (y.saldoNa - x.saldoNa);
    const nu = items.filter(i => i.taak && i.taak.nu).sort(volg);
    /* weekdoel: elk gesprek en elke belpoging van de administratie sinds maandag telt mee */
    const week0 = maandag(vandaag); let gedaanWeek = 0, gedaan = 0;
    c.store.list('actie/').forEach(a => (a.log || []).forEach(l => { if (l.door === 'administratie' && TELT.includes(l.t) && (l.datum || '') >= week0 && (l.datum || '') <= vandaag) { gedaanWeek++; if (l.datum === vandaag) gedaan++; } }));
    const doel = inst.perWeek + (Number(opts.extra) || 0);
    /* Acties die aan een datum vastzitten (terugbellen, nabel, controles, opdracht van de Quaestor) staan er altijd op.
       Daarna de rest op voorrang, tot het weekdoel vol is. */
    const berichten = nu.filter(i => i.st === 'bericht');     // geen telefoontje: tellen niet mee voor het weekdoel en staan apart
    const opDatum = nu.filter(i => rang(i) < 3), rest = nu.filter(i => rang(i) >= 3 && i.st !== 'bericht');
    const ruimte = Math.max(0, doel - gedaanWeek - opDatum.filter(i => i.st !== 'controle' && i.st !== 'controle2').length);
    const week = rest.slice(0, ruimte), later = rest.slice(ruimte);
    const gepland = items.filter(i => i.taak && !i.taak.nu).sort((x, y) => x.taak.op < y.taak.op ? -1 : x.taak.op > y.taak.op ? 1 : y.score - x.score);
    const telling = {}; Object.keys(STAND).forEach(k => telling[k] = items.filter(i => i.st === k).length);
    telling.teLaat = nu.filter(i => i.taak.teLaat).length; telling.nu = nu.length;
    telling.wacht = c.afs.filter(a => window.Afspraak.wachtOpQ(a)).length;
    telling.nieuw = c.afs.filter(a => window.Afspraak.nieuw(a)).length;
    telling.gemist = c.afs.filter(a => a.status === 'niet').length;
    /* loopt de week op schema? Verwacht aan het begin van vandaag: een vijfde van het weekdoel per verstreken werkdag. */
    const pauze = inst.pauze.includes(week0);
    const dagNr = Math.min(5, (pd(vandaag).getDay() + 6) % 7), achter = pauze ? 0 : Math.max(0, Math.round(inst.perWeek * dagNr / 5) - gedaanWeek);
    /* reeks: hoeveel weken op rij is het weekdoel gehaald? Een week op pauze telt niet mee en breekt de reeks niet. */
    const perWeek = {}; c.store.list('actie/').forEach(a => (a.log || []).forEach(l => { if (l.door === 'administratie' && TELT.includes(l.t) && l.datum) { const m = maandag(l.datum); perWeek[m] = (perWeek[m] || 0) + 1; } }));
    const weken = []; for (let k = 7; k >= 0; k--) { const ma = plus(week0, -7 * k), dl = k === 0 ? inst.perWeek : doelVoor(inst, ma); weken.push({ ma, gedaan: perWeek[ma] || 0, doel: dl, pauze: inst.pauze.includes(ma), nu: k === 0, gehaald: (perWeek[ma] || 0) >= dl }); }
    let reeks = 0; for (let k = 1; k < 60; k++) { const ma = plus(week0, -7 * k); if (inst.pauze.includes(ma)) continue; if ((perWeek[ma] || 0) >= doelVoor(inst, ma)) reeks++; else break; }
    if (!pauze && gedaanWeek >= inst.perWeek) reeks++;
    return { ok: true, peil: c.peil, grens: c.grens, inst, items, opDatum, berichten, week, vandaag: opDatum.concat(week), later, gepland, telling, gedaan, gedaanWeek, doel, achter, week0, pauze, reeks, weken, c };
  }

  /* ---------- Sommatie: advies per lid ----------
     De Wetten (art. 4.2.5 lid 1): wie langer dan drie maanden op contant staat, krijgt een boete van € 30 en KAN een sommatie krijgen.
     Op contant sta je na twee rekeningen die niet op tijd zijn betaald (art. 4.2.3). De ouderdomsanalyse zegt niet wanneer dat
     was; De Kluis schat het: oudste openstaande post + 45 dagen (15 dagen betaaltermijn, de volgende rekening, weer 15 dagen).
     Bij bijna alle geschorsten is aan die formele eis voldaan. Het onderscheid komt daarom uit gedrag, volgens de lijn van de
     Quaestor: een sommatie alleen voor wie afspraken breekt of niets van zich laat horen, en dan pas na een laatste oproep. */
  function sommatie(i, c) {
    const v = c.vandaag, I = c.inst, f = [];
    let mag = null, vanaf = '';
    if (i.oud) { vanaf = plusMaanden(plus(i.oud, 45), 3); mag = v > vanaf;
      f.push({ ok: mag, t: mag ? `Langer dan drie maanden op contant (schatting): de oudste open post is van ${dk(i.oud)} ${pd(i.oud).getFullYear()}` : `Nog geen drie maanden op contant (schatting): kan vanaf ${dk(vanaf)} ${pd(vanaf).getFullYear()}` }); }
    else f.push({ ok: null, t: 'Onbekend hoe lang het lid op contant staat: controleer dit zelf' });
    const B = (i.gedrag && i.gedrag.beloftes) || { niet: 0, wel: 0 }, gebroken = B.niet > 0;
    const onbereikbaar = (i.pogingen || 0) >= I.pogingen, laks = (i.gesprekken || 0) >= I.gesprekken, oproep = !!i.oproepVerlopen;
    f.push({ ok: gebroken, t: gebroken ? `${B.niet} ${B.niet === 1 ? 'afspraak' : 'afspraken'} niet nagekomen${B.wel ? ` (${B.wel} wel)` : ''}` : 'Geen afspraak gebroken' });
    if (onbereikbaar) f.push({ ok: true, t: `${i.pogingen} belpogingen zonder gehoor` });
    if (laks) f.push({ ok: true, t: `${i.gesprekken} gesprekken zonder afspraak` });
    if (oproep) f.push({ ok: true, t: 'Laatste oproep verlopen zonder reactie' });
    if (i.reg > 0) f.push({ ok: null, t: `${E0.format(i.reg)} staat in Exact onder 'Afbetalingsregeling'${i.reg90 >= .99 * i.reg ? ', volledig ouder dan 90 dagen: die regeling lijkt niet te lopen' : ''}` });
    if (i.consumeert) f.push({ ok: null, t: 'Consumeert nog terwijl geschorst' });
    let a, kop, tekst;
    if (mag === false) { a = 'nee'; kop = 'Nog geen sommatie'; tekst = `Volgens art. 4.2.5 kan dat pas na drie maanden op contant. Stuur een laatste oproep of zet het lid terug op de bellijst.`; }
    else if (gebroken || oproep) { a = 'sommatie'; kop = 'Sommatie aanbevolen'; tekst = gebroken ? 'Het lid heeft een afspraak gebroken; ook de nabel leverde geen betaling op.' : 'Het lid reageerde niet op de laatste oproep.'; }
    else if (onbereikbaar || laks) { a = 'oproep'; kop = 'Eerst een laatste oproep'; tekst = `Het lid ${onbereikbaar ? 'is niet bereikt' : 'maakt geen afspraak'}, maar heeft geen afspraak gebroken. Geef nog ${I.oproep} dagen om te reageren; daarna is een sommatie op zijn plaats.`; }
    else { a = 'geen'; kop = 'Geen reden voor een sommatie'; tekst = 'Er is geen afspraak gebroken en het lid is niet onbereikbaar. Lees de notitie van de administratie en zet het lid terug of stuur een laatste oproep.'; }
    if (mag === null && a !== 'geen') tekst += ' Controleer zelf of het lid langer dan drie maanden op contant staat.';
    return { advies: a, kop, tekst, feiten: f, mag, vanaf };
  }

  /* ---------- Berichten (WhatsApp): De Kluis zet de tekst klaar, er wordt niets verstuurd ---------- */
  const aanhef = i => 'Beste ' + (i.voornaam || (i.actie && i.actie.voornaam) || naamVoluit(i.naam));
  const groet = inst => `Groetjes,\n${inst.naam ? inst.naam + ' van de administratie' : 'De administratie'}\nL.S.V. Minerva`;
  const tekstGemist = (i, inst) => `${aanhef(i)},\n\nIk probeerde je net te bereiken over je rekening, maar helaas kreeg ik geen gehoor. Zou je me zo spoedig mogelijk terug kunnen bellen?\n\n${groet(inst)}`;
  const tekstEerste = (i, c) => { const boven = Math.max(0, Math.ceil(i.saldoNa - c.grens)), DL = new Intl.DateTimeFormat('nl-NL', { weekday: 'long', day: 'numeric', month: 'long' });
    return `${aanhef(i)},\n\nJe rekening bij de Sociëteit staat op ${E2.format(i.saldoNa)}. Daarmee ben je financieel geschorst. Wil je vóór ${DL.format(pd(plus(c.vandaag, c.inst.reactie)))} minimaal ${E0.format(boven)} betalen? Dan sta je weer onder de grens. Lukt dat niet, bel me dan voor een afbetalingsregeling.\n\n${groet(c.inst)}`; };
  const tekstOproep = (i, c, naamQ) => { const DL = new Intl.DateTimeFormat('nl-NL', { weekday: 'long', day: 'numeric', month: 'long' }), n = i.pogingen || 0;
    return `${aanhef(i)},\n\n${n >= 2 ? `De administratie heeft je ${n} keer gebeld over je rekening bij de Sociëteit en je niet bereikt.` : 'De administratie heeft contact met je gezocht over je rekening bij de Sociëteit. Dat heeft niet tot een afspraak geleid.'} Je rekening staat op ${E2.format(i.saldoNa)}.\n\nNeem uiterlijk ${DL.format(pd(plus(c.vandaag, c.inst.oproep)))} contact op met de administratie om te betalen of een afbetalingsregeling te treffen. Hoor ik voor die datum niets, dan ontvang je een sommatie. Daar hoort volgens de Wetten een boete van € 30 bij.\n\nMet vriendelijke groet,\n${naamQ || 'De Quaestor'}\nQuaestor Commissie voor de Sociëteit 'Minerva'`; };

  /* één logregel toevoegen aan actie/<nr> (de server voegt samen, er gaat niets verloren) */
  function logRegel(store, i, regel) {
    const ac = store.get('actie/' + i.nr) || {};
    const r = Object.assign({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), ts: Date.now() }, regel);
    return { op: 'set', pad: 'actie/' + i.nr, data: Object.assign({}, ac, { nr: i.nr, naam: i.naam, voornaam: ac.voornaam || '', tel: ac.tel || '', log: (ac.log || []).concat([r]) }) };
  }

  window.Bel = { STD, UIT, UITNAAM, STAND, TAAK, BEL, TELT, maandag, bedragT, moment, naamVoluit, sommatie, tekstGemist, tekstEerste, tekstOproep, instellingen, context, lid, lijst, logRegel, werkdag, plus, dagen, iso, pd, dk, E0, E2 };
})();
