/* De Kluis – betaalgedrag per lid.
   Gedeeld door de Ouderdomsanalyse (lid opzoeken) en de Rekentool (strengheid per lid).
   Werkt alleen met wat De Kluis weet: de laatst bewaarde ouderdomsanalyse, de historie per peildatum,
   het afsprakenregister en de vastgelegde acties. Betaalde facturen staan niet in de export. */
(function () {
  const CAT = [
    { id: 'goed', naam: 'Goed', min: 75 },
    { id: 'redelijk', naam: 'Redelijk', min: 55 },
    { id: 'matig', naam: 'Matig', min: 35 },
    { id: 'slecht', naam: 'Slecht', min: 0 }
  ];
  const E0 = new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });

  /* lid uit het bewaarde document 'ouderdom/laatste' (compacte regels) */
  function uitDoc(D) {
    const m = new Map();
    if (!D || !D.L) return m;
    D.L.forEach(x => m.set(String(x[0]), {
      nr: String(x[0]), naam: x[1], saldo: x[2], a: [x[3], x[4], x[5], x[6]], boetes: x[7], oud: x[8] || '',
      incasso: !!x[9], consN: x[10] || 0, nt: x[11] || 0,
      nPeil: x[12] == null ? null : x[12], nGesch: x[13] == null ? null : x[13], saldo4w: x[14] == null ? null : x[14], mr: x[15] == null ? null : x[15]
    }));
    return m;
  }

  /* lid: object zoals uitDoc geeft; afspraken: lijst afspraak-documenten; actie: het actie-document van dit lid (of null) */
  function bereken(lid, opts) {
    opts = opts || {};
    const grens = Number(opts.grens) || 1500;
    const afs = (opts.afspraken || []).filter(a => a && String(a.nr || '').trim() === (lid ? lid.nr : String(opts.nr || '')));
    const log = ((opts.actie && opts.actie.log) || []);
    const redenen = [];
    let score = 100;
    const af = (pt, t) => { score += pt; redenen.push({ pt: Math.round(pt), t }); };

    if (!lid || !(lid.saldo > 0)) {
      score = 95;
      redenen.push({ pt: 0, t: lid ? 'Geen openstaand saldo in de laatste ouderdomsanalyse' : 'Staat niet in de laatste ouderdomsanalyse: geen openstaande posten' });
    } else {
      const s = lid.saldo, o90 = Math.max(0, lid.a[3] || 0), share = Math.min(1, o90 / s);
      if (share > 0.02) af(-35 * share, `${Math.round(share * 100)}% van het saldo is ouder dan 90 dagen`);
      if (lid.boetes > 0) af(-Math.min(20, lid.boetes * 2.5), `${lid.boetes} ${lid.boetes === 1 ? 'boete' : 'boetes'} over saldo`);
      if (s > grens) af(-10, `Nu financieel geschorst (${E0.format(s)})`);
      if (lid.nPeil >= 2 && lid.nGesch > 0) af(-15 * lid.nGesch / lid.nPeil, `Geschorst op ${lid.nGesch} van de ${lid.nPeil} peildatums`);
      if (s > grens && lid.consN > 0 && s - (lid.a[0] || 0) > grens) af(-10, 'Kreeg consumpties terwijl al geschorst');
      if (lid.saldo4w != null && s - lid.saldo4w > 250) af(-5, `Saldo steeg ${E0.format(s - lid.saldo4w)} in ongeveer 4 weken`);
      if (lid.incasso) af(5, 'Betaalt via incasso');
    }
    const niet = afs.filter(a => a.status === 'niet').length, wel = afs.filter(a => a.status === 'betaald').length;
    if (niet) af(-Math.min(30, 15 * niet), `${niet} ${niet === 1 ? 'afspraak' : 'afspraken'} niet nagekomen`);
    if (wel) af(Math.min(15, 5 * wel), `${wel} ${wel === 1 ? 'afspraak' : 'afspraken'} netjes nagekomen`);
    if (log.some(l => l.t === 'deurwaarder')) af(-25, 'Deurwaarder ingeschakeld');
    else if (log.some(l => l.t === 'sommatie')) af(-10, 'Sommatie ontvangen');
    const nb = log.filter(l => l.t === 'niet bereikt').length;
    if (nb >= 2) af(-5, `${nb} keer niet bereikt`);

    score = Math.max(0, Math.min(100, Math.round(score)));
    const cat = CAT.find(c => score >= c.min);
    const weinig = !lid || (lid.nPeil != null && lid.nPeil < 3 && !afs.length && !log.length);
    return { score, cat: cat.id, catNaam: cat.naam, redenen, weinigData: weinig, mr: lid ? lid.mr : null, lid };
  }

  window.Gedrag = { CAT, uitDoc, bereken };

  /* Tussentijdse afbetalingen (bijvoorbeeld op een zaalavond).
     Elke betaling hoort bij de peildatum van de ouderdomsanalyse die gold toen hij werd ingevoerd.
     Komt er een nieuwe ouderdomsanalyse, dan vervallen ze: die export bevat de echte stand. */
  const WAAR = ['Zaalavond', 'Contant', 'Pin', 'Overig'];
  function lijst(store, nr, peil) {
    if (!store) return [];
    return store.list('betaling/').filter(b => b && b.peil === peil && (nr == null || String(b.nr) === String(nr)))
      .sort((a, b) => (a.datum || '') < (b.datum || '') ? -1 : 1);
  }
  function som(store, nr, peil) { return Math.round(lijst(store, nr, peil).reduce((t, b) => t + (Number(b.bedrag) || 0), 0) * 100) / 100; }
  function nieuw(store, d) {
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    store.set('betaling/' + id, { nr: String(d.nr), naam: d.naam || '', bedrag: Math.round(Number(d.bedrag) * 100) / 100, datum: d.datum, waar: d.waar || 'Zaalavond', notitie: d.notitie || '', peil: d.peil, door: d.door || '', gemaakt: Date.now() }, 0);
    return id;
  }
  window.Betaling = { WAAR, lijst, som, nieuw };
})();
