/* De Kluis – bezwaren van leden op hun rekening.
   Gedeeld door de Werkmodus (één voor één afhandelen) en het scherm Bezwaren (plakken, overzicht, regels).
   - Een bezwaar komt binnen door de mail van het ledenportaal te plakken. De Kluis leest geen mailbox.
   - Claude leest mee op de server en stelt een besluit en een antwoord voor. De Quaestor beslist.
   - De Kluis verstuurt niets: het antwoord wordt klaargezet in je mailprogramma, zonder e-mailadres.
   Documenten: bezwaar/z_…, bezwaar/regels, bezwaar/voorbeelden, hub/bezwaar (alleen het aantal, voor het hoofdscherm). */
(function () {
  'use strict';
  const K = window.Kluis, Z = {};
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const euro = x => '€ ' + Number(x || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const som = l => l.reduce((a, x) => a + Number(x[1] || 0), 0);
  const opsom = l => l.length > 1 ? l.slice(0, -1).join(', ') + ' en ' + l[l.length - 1] : l[0] || '';
  const uid = () => { const a = new Uint8Array(8); crypto.getRandomValues(a); return Array.from(a, x => ('0' + x.toString(16)).slice(-2)).join(''); };
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const BESLUIT = { nee: 'afwijzen', ja: 'helemaal toekennen', deels: 'deels toekennen', info: 'eerst informatie vragen', over: 'overboeken naar een andere rekening', dicht: 'sluiten, geen nieuwe informatie', open: 'opnieuw bekijken' };
  Z.BESLUIT = BESLUIT; Z.euro = euro; Z.som = som;

  /* ---------- de vaste mail van het ledenportaal uitlezen ---------- */
  const getalNL = x => Number(String(x).replace(/[^\d,.-]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'));
  Z.lees = function (ruw) {
    const T = String(ruw || '').replace(/\r/g, '').replace(/\u00a0/g, ' ');
    const pak1 = re => ((T.match(re) || [])[1] || '').trim();
    const lid = T.match(/Lid:\s*(.+?)\s*\(debiteur\s*(\d+)\)/i), blok = T.match(/Omschrijving\s*\n?\s*Bedrag\s*([\s\S]*?)Toelichting lid:/i);
    const rij = []; if (blok) { const re = /([^\n€]+?)\s*€\s*(-?[\d.]+,\d{2})/g; let m; while ((m = re.exec(blok[1]))) rij.push([m[1].replace(/\s+/g, ' ').trim(), getalNL(m[2])]); }
    /* staat er na een dag nog een losse regel, dan is de dag alleen het totaal */
    const dag = x => /^(ma|di|wo|do|vr|za|zo)\s*\(/i.test(x);
    const regels = rij.filter((x, i) => !(dag(x[0]) && rij[i + 1] && !dag(rij[i + 1][0])));
    const zegt = pak1(/Toelichting lid:\s*([\s\S]*?)(?:Bezwaar-ID:|$)/i) || (lid ? '' : T.trim());
    const volledig = lid ? lid[1] : '';
    return { id: pak1(/Bezwaar-ID:\s*(\d+)/i), volledig, naam: volledig.split(' ')[0] || '', deb: lid ? lid[2] : '', cat: pak1(/Categorie:\s*(.+)/i) || 'Overig', factuur: pak1(/Factuur:\s*([\d-]+)/i), zegt: zegt.slice(0, 8000), regels: regels.slice(0, 40) };
  };
  /* meerdere mails in één keer geplakt: elk stuk begint bij 'Lid: … (debiteur …)' */
  Z.splits = function (ruw) {
    const T = String(ruw || '').replace(/\r/g, ''), re = /(?:Nieuw bezwaar op factuurregels\s*)?Lid:\s*.+?\(debiteur\s*\d+\)/gi, idx = []; let m;
    while ((m = re.exec(T))) idx.push(m.index);
    if (idx.length < 2) return T.trim() ? [T] : [];
    return idx.map((a, i) => T.slice(a, idx[i + 1] || T.length));
  };

  /* ---------- teksten ---------- */
  Z.kern = function (z, soort, toe) {
    const R = z.regels || [], wel = R.filter((_, i) => toe.includes(i)), niet = R.filter((_, i) => !toe.includes(i)), dank = 'Bedankt voor je bericht.\n\n';
    return ({
      nee: dank + 'Ik heb je bezwaar bekeken, maar kan het helaas niet toekennen.' + (R.length ? ' Het bedrag van ' + euro(som(R)) + ' blijft dus staan.' : ''),
      ja: dank + 'Je hebt gelijk. Ik laat ' + (R.length ? euro(som(R)) : 'het bedrag') + ' terugboeken en je rekening wordt aangepast. Je hoeft hier zelf niets meer voor te doen.',
      deels: dank + 'Ik kan je bezwaar deels toekennen. Ik laat ' + euro(som(wel)) + ' terugboeken (' + opsom(wel.map(x => x[0])) + '). De overige ' + euro(som(niet)) + ' blijft staan (' + opsom(niet.map(x => x[0])) + ').',
      info: dank + 'Ik kan hier pas iets mee als ik meer weet. Zou je me kunnen laten weten wat er precies is gebeurd en of iemand dat kan bevestigen?',
      over: dank + 'Ik laat ' + (wel.length ? euro(som(wel)) : 'het bedrag') + ' van je persoonlijke rekening halen en op de juiste rekening zetten. Je hoeft hier zelf niets meer voor te doen.',
      dicht: 'Bedankt voor je reactie. Er staat geen nieuwe informatie in je bericht. Mijn besluit blijft daarom staan en hiermee is je bezwaar afgerond.',
      open: 'Bedankt voor je reactie. Je bericht bevat nieuwe informatie. Ik bekijk je bezwaar daarom opnieuw en laat je weten wat ik besluit.'
    })[soort] || '';
  };
  Z.slot = meta => '\n\nMet vriendelijke groet,\n\n' + ((meta && meta.naam) || '[naam]') + '\n' + ((meta && meta.functie) || 'Quaestor van de Commissie voor de Sociëteit \'Minerva\'');
  const naamOk = z => !!(z.volledig && z.volledig.trim());
  Z.brief = (z, tekst, meta) => 'Betreft: bezwaar' + (z.id ? ' ' + z.id : '') + ', ' + (z.volledig || '[naam lid]') + (z.deb ? ' (debiteur ' + z.deb + ')' : '') + '\n\nBeste ' + (z.naam || '[voornaam]') + ',\n\n' + String(tekst).trim() + Z.slot(meta);
  Z.onderwerp = z => 'Bezwaar' + (z.id ? ' ' + z.id : '') + ': ' + (z.volledig || '') + (z.deb ? ' (debiteur ' + z.deb + ')' : '');

  /* ---------- het voorstel van Claude controleren ---------- */
  Z.keur = function (z, r, vast) {
    if (!r || typeof r.tekst !== 'string' || !r.tekst.trim()) throw new Error('Het voorstel kwam niet goed door. Probeer het nog een keer.');
    const R = z.regels || [], n = R.length, mag = z.reactie ? ['dicht', 'open'] : ['nee', 'ja', 'deels', 'info', 'over'];
    let soort = vast && mag.includes(vast.besluit) ? vast.besluit : mag.includes(r.besluit) ? r.besluit : z.reactie ? 'open' : 'info';
    let toe = (vast && Array.isArray(vast.terug) ? vast.terug : Array.isArray(r.terug) ? r.terug : []).map(Number).filter((i, k, a) => Number.isInteger(i) && i >= 0 && i < n && a.indexOf(i) === k).sort((a, b) => a - b);
    if (soort === 'ja') toe = R.map((_, i) => i); if (['nee', 'info', 'dicht', 'open'].includes(soort)) toe = [];
    if (soort === 'over' && !toe.length) toe = R.map((_, i) => i); if (soort === 'deels') soort = !toe.length ? 'nee' : toe.length === n ? 'ja' : 'deels';
    const let_ = (Array.isArray(r.let) ? r.let : []).map(x => String(x).slice(0, 300)).slice(0, 5);
    /* bedragen in het antwoord moeten ergens vandaan komen */
    const bron = new Set([15, 30, som(R), som(R.filter((_, i) => toe.includes(i))), som(R.filter((_, i) => !toe.includes(i))), ...R.map(x => x[1]), ...[...String(z.zegt || '').matchAll(/\d+(?:[.,]\d{1,2})?/g)].map(m => getalNL(m[0]))].map(x => Math.round(x * 100)));
    const vreemd = [...r.tekst.matchAll(/€\s*(\d[\d.]*(?:,\d{1,2})?)/g)].filter(m => !bron.has(Math.round(getalNL(m[1]) * 100))).map(m => m[0]);
    if (vreemd.length) let_.unshift('Controleer ' + opsom(vreemd) + ': dit bedrag staat niet in het bezwaar.');
    if (r.zeker === false) let_.unshift('Hierover is nog geen vaste regel of eerder besluit. Dit voorstel is dus onzeker.');
    return { soort, toe, kern: r.tekst.trim().slice(0, 6000), plan: { vraagt: (Array.isArray(r.vraagt) ? r.vraagt : []).slice(0, 6).map(q => [String((q && q.vraag) || q).slice(0, 200), !q || q.beantwoord !== false]), let: let_, waarom: String(r.waarom || BESLUIT[soort]).slice(0, 300) } };
  };

  /* ---------- opslag ---------- */
  Z.PRE = 'bezwaar/z_';
  Z.alle = store => store.list(Z.PRE);
  Z.wacht = (store, ookLater) => Z.alle(store).filter(d => d.status !== 'klaar' && (ookLater || !d.later || d.later <= iso(new Date()))).sort((a, b) => (a.binnen || 0) - (b.binnen || 0));
  Z.klaar = store => Z.alle(store).filter(d => d.status === 'klaar').sort((a, b) => (b.afgerond || 0) - (a.afgerond || 0));
  /* geeft { nieuw, dubbel }: een Bezwaar-ID dat De Kluis al kent, wordt niet opnieuw toegevoegd */
  Z.voegToe = function (store, tekst) {
    let nieuw = 0, dubbel = 0, leeg = 0; const nu = Date.now();
    Z.splits(tekst).forEach((stuk, k) => {
      const q = Z.lees(stuk); if (!q.zegt && !q.regels.length) { leeg++; return; }
      const id = q.id ? 'b' + q.id : 'x' + uid(); if (store.get(Z.PRE + id)) { dubbel++; return; }
      store.set(Z.PRE + id, Object.assign(q, { status: 'open', binnen: nu + k, soort: 'info', toe: [] }), 0); nieuw++;
    });
    return { nieuw, dubbel, leeg };
  };
  Z.voegReactie = function (store, eerder, tekst) {
    const id = 'r' + uid();
    store.set(Z.PRE + id, { id: eerder.id || '', volledig: eerder.volledig, naam: eerder.naam, deb: eerder.deb, cat: eerder.cat, factuur: eerder.factuur || '', zegt: String(tekst).trim().slice(0, 8000), regels: [], reactie: true,
      eerder: { soort: eerder.soort, tekst: String(eerder.kernUit || '').slice(0, 4000), datum: eerder.afgerond || 0 }, status: 'open', binnen: Date.now(), soort: 'dicht', toe: [] }, 0);
    return id;
  };
  /* het aantal open bezwaren voor het hoofdscherm; alleen een getal, geen namen */
  Z.telBij = function (store) {
    if (!store.vers) return; const n = Z.wacht(store).length, h = store.get('hub/bezwaar');
    if (!h || h.open !== n) store.set('hub/bezwaar', { open: n }, 0);
  };
  let info = null;
  Z.info = async function () {
    if (info) return info;
    try { const j = await K.call('bezwaarInfo'); info = { claude: !!j.claude, regels: j.regels || [], ontvangers: j.ontvangers || ['Ken', 'Richard', 'Sylvia'], server: true }; }
    catch (e) { if (e.code === 'auth' || e.code === 'net') throw e; return { claude: false, regels: [], ontvangers: ['Ken', 'Richard', 'Sylvia'], server: false }; }
    return info;
  };
  Z.regels = (store, inf) => { const d = store.get('bezwaar/regels'); return d && Array.isArray(d.lijst) ? d : { lijst: (inf && inf.regels) || [], tel: {} }; };
  const anoniem = (z, x) => [z.volledig, z.naam, z.deb].filter(w => w && w.length > 1).sort((a, b) => b.length - a.length).reduce((a, w) => a.split(w).join('[lid]'), String(x || ''));

  /* ---------- klaarzetten in het mailprogramma ---------- */
  /* Zonder adres: dat vult de Quaestor zelf in. Een mailto-link kan niet onbeperkt lang zijn; is de tekst te lang,
     dan gaat alleen het onderwerp mee en staat de tekst op het klembord (plakken met Ctrl+V). */
  Z.kopieer = async t => { try { await navigator.clipboard.writeText(t); return true; } catch (e) { try { const a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(a); a.select(); const ok = document.execCommand('copy'); a.remove(); return ok; } catch (x) { return false; } } };
  Z.mail = async function (onderwerp, tekst) {
    const kop = 'mailto:?subject=' + encodeURIComponent(onderwerp); let url = kop + '&body=' + encodeURIComponent(String(tekst).replace(/\r?\n/g, '\r\n')), lang = false;
    if (url.length > 1900) { lang = true; url = kop; await Z.kopieer(tekst); }
    const a = document.createElement('a'); a.href = url; a.style.display = 'none'; document.body.appendChild(a); a.click(); a.remove();
    return lang;
  };

  /* ---------- één bezwaar op het scherm ---------- */
  const CSS = `.bz2{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.1fr);gap:22px;padding:14px 26px 24px;align-items:start}
.bzL,.bzR{display:grid;gap:14px}.bz2 h3{font-size:15px;font-weight:600;margin:0 0 6px}
.bz2 q{display:block;quotes:none;border-left:3px solid var(--messing);padding-left:12px;color:#4d3f3a;white-space:pre-wrap;max-height:260px;overflow:auto}
.bzC{background:#fff;border:1px solid var(--lijn);border-radius:12px;padding:12px 14px;display:grid;gap:7px}
.bzC .p{display:grid;grid-template-columns:22px minmax(0,1fr);gap:8px;font-size:15px;align-items:start}.bzC .p i{width:20px;height:20px;border-radius:50%;display:grid;place-content:center;color:#fff;font-style:normal;font-size:12px;font-weight:700;margin-top:2px}
.bzC .ok{background:var(--ok)}.bzC .nok{background:var(--fout)}.bzC .let{background:var(--waarsch)}
.bzRij{display:grid;grid-template-columns:24px minmax(0,1fr) auto auto;gap:10px;align-items:center;width:100%;min-height:44px;padding:6px 12px;border:1px solid var(--lijn2);border-radius:10px;background:#fff;cursor:pointer;text-align:left;margin-top:6px}
.bzRij i{width:22px;height:22px;border-radius:6px;border:2px solid #87766f;display:grid;place-content:center;color:transparent;font-style:normal;font-weight:700}.bzRij[aria-pressed=true]{border-color:var(--ok);background:var(--ok-zacht)}.bzRij[aria-pressed=true] i{background:var(--ok);border-color:var(--ok);color:#fff}.bzRij small{color:var(--mut)}
.bzK{display:flex;gap:8px;flex-wrap:wrap}.bzK .btn[aria-pressed=true]{background:var(--hoofd);border-color:var(--hoofd);color:#fff7e8}
.bzR textarea{width:100%;padding:11px 13px;border:1px solid var(--lijn2);border-radius:10px;background:#fff;font-size:15.5px;line-height:1.5;resize:vertical}
.bzI{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px}.bzI input{min-height:42px;padding:8px 12px;border:1px solid var(--lijn2);border-radius:10px;background:#fff}
.bzO{background:var(--waarsch-zacht);border:1px solid rgba(138,90,6,.3);border-radius:12px;padding:10px 14px;display:grid;gap:8px;font-size:15px}
.bzAf{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.bzAf .btn.pri{min-height:52px;padding:8px 22px;font-size:16.5px}
.bzNm{display:grid;grid-template-columns:minmax(0,1fr) 150px;gap:8px}
.bzSt{font-size:14.5px;color:var(--mut)}.bzSt.f{color:var(--fout);font-weight:500}
@media (max-width:900px){.bz2{grid-template-columns:minmax(0,1fr);padding-inline:16px}.bzAf .btn{flex:1 1 100%}.bzNm{grid-template-columns:minmax(0,1fr)}}`;
  let cssIn = false; const ui = {}; const gelezen = new Set();

  /* ctx: { store, info, meta(), toast(t), tip(t), klaar(tekst) } */
  Z.toon = function (el, ctx, id) {
    if (!cssIn) { cssIn = true; const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); }
    const pad = Z.PRE + id, store = ctx.store, inf = ctx.info || { claude: false, ontvangers: ['Ken', 'Richard', 'Sylvia'] };
    if (ui.id !== id) { Object.keys(ui).forEach(k => delete ui[k]); Object.assign(ui, { id, bezig: false, fout: '', instr: '', onthoud: null, stap: 0, zeker: false }); }
    const doc = () => store.get(pad);
    const zet = (w, nu) => { const d = doc(); if (d) store.set(pad, Object.assign({}, d, w), nu ? 0 : undefined); };
    const kan = () => inf.claude && !ui.bezig;
    const toe = d => Array.isArray(d.toe) ? d.toe : [];
    const kernVan = d => d.kern != null ? d.kern : Z.kern(d, d.soort, toe(d));
    const tekstVan = d => d.tekst != null ? d.tekst : Z.brief(d, kernVan(d), ctx.meta());
    const heeftAdmin = d => !!((d.regels || []).length && toe(d).length && ['ja', 'deels', 'over'].includes(d.soort));
    const aan = d => d.aanWie || inf.ontvangers[0] || 'Ken';
    const adminVan = d => { if (d.admin != null) return d.admin; const T = (d.regels || []).filter((_, i) => toe(d).includes(i)), wat = euro(som(T)) + ' (' + opsom(T.map(x => x[0])) + (d.factuur ? ', factuur ' + d.factuur : '') + ')';
      return 'Ha ' + aan(d) + ',\n\nZou je het volgende voor mij kunnen corrigeren: ' + (d.soort === 'over' ? wat + ' van de rekening van debiteur ' + d.deb + ' ' + d.volledig + ' overboeken naar ' + (d.naar || '[juiste rekening]') : wat + ' terugboeken op de rekening van debiteur ' + d.deb + ' ' + d.volledig) + '?\n\nDank!!'; };
    const uitkomst = d => { const R = d.regels || [], T = R.filter((_, i) => toe(d).includes(i)), n = d.volledig || 'lid';
      return ({ nee: 'Bezwaar van ' + n + ' afgewezen', deels: 'Bezwaar van ' + n + ' deels toegekend, ' + euro(som(T)) + ' terug', ja: 'Bezwaar van ' + n + ' toegekend' + (R.length ? ', ' + euro(som(R)) + ' terug' : ''), over: 'Bezwaar van ' + n + ': ' + euro(som(T)) + ' wordt overgeboekt', info: 'Informatie gevraagd aan ' + n, dicht: 'Bezwaar van ' + n + ' gesloten', open: 'Bezwaar van ' + n + ' wordt opnieuw bekeken' })[d.soort]; };

    async function vraag(extra) {
      const d = doc(); if (!d || ui.bezig || !inf.claude) return;
      ui.bezig = true; ui.fout = ''; teken();
      try {
        const j = await K.call('bezwaar', Object.assign({ namen: [d.volledig, d.naam, d.deb].filter(x => x && x.length > 1), cat: d.cat, factuur: d.factuur, regels: d.regels || [], zegt: d.zegt, reactie: !!d.reactie, eerder: d.eerder || null }, extra || {}));
        if (ui.id !== id) return;
        const r = Z.keur(d, j.voorstel, extra && extra.besluit ? extra : null), w = extra && extra.wens;
        zet({ soort: r.soort, toe: r.toe, kern: r.kern, tekst: null, admin: null, plan: r.plan, gelezen: true, wijz: w ? (d.wijz || []).concat([w]).slice(-8) : d.wijz || [] });
        if (w) { ui.onthoud = w; ui.instr = ''; } ui.stap = 0;
      } catch (e) { if (ui.id === id) ui.fout = e.code === 'net' ? 'Geen verbinding. Je kunt het antwoord wel zelf aanpassen.' : e.message; }
      if (ui.id === id) { ui.bezig = false; teken(); }
    }
    function afrond(metMail) {
      const d = doc(); if (!d) return; const tekst = uitkomst(d) + (heeftAdmin(d) && metMail ? ', correctie naar ' + aan(d) : '');
      const lijf = tekstVan(d).replace(/^Betreft:.*\n+/, '').replace(/^(Beste|Ha) .*\n+/, '').split(/\n+Met vriendelijke groet/)[0];
      const doe = () => {
        store.set(pad, Object.assign({}, d, { status: 'klaar', afgerond: Date.now(), tekst: tekstVan(d), kernUit: lijf.slice(0, 4000), later: '' }), 0);
        const v = store.get('bezwaar/voorbeelden'), rg = Z.regels(store, inf), tel = Object.assign({}, rg.tel || {});
        store.set('bezwaar/voorbeelden', { lijst: ((v && v.lijst) || []).concat([{ cat: d.cat, soort: d.soort, zegt: anoniem(d, d.zegt).slice(0, 700), tekst: anoniem(d, lijf).slice(0, 1500) }]).slice(-40) }, 0);
        if ((d.wijz || []).length) { d.wijz.forEach(w => { const k = w.toLowerCase(); tel[k] = (tel[k] || 0) + 1; }); store.set('bezwaar/regels', { lijst: rg.lijst, tel }, 0); }
      };
      if (store.metUndo) store.metUndo(tekst, doe); else doe();
      ctx.klaar(tekst);
    }
    function regelErbij(voor) {
      const d = doc(), rg = Z.regels(store, inf), t = ui.onthoud[0].toUpperCase() + ui.onthoud.slice(1);
      store.set('bezwaar/regels', { lijst: rg.lijst.filter(x => x.tekst !== t || x.voor !== voor).concat([{ tekst: t.slice(0, 300), voor }]).slice(-80), tel: rg.tel || {} }, 0);
      ui.onthoud = null; ctx.toast('Onthouden als vaste regel' + (voor ? ' bij ' + d.cat.toLowerCase() : '')); teken();
    }

    function teken() {
      const d = doc(); if (!d) { el.innerHTML = '<div class="klaar"><p class="mut">Dit bezwaar bestaat niet meer.</p></div>'; return; }
      const R = d.regels || [], T = toe(d), plan = d.plan || { vraagt: [], let: [], waarom: inf.claude ? (ui.bezig ? 'Claude leest het bericht.' : 'nog geen voorstel.') : 'Claude staat uit. Kies zelf een besluit.' };
      const besl = d.reactie ? [['dicht', 'Sluiten'], ['open', 'Opnieuw bekijken']] : [['nee', d.soort === 'deels' ? 'Alles afwijzen' : 'Afwijzen'], ['ja', 'Toekennen'], ['info', 'Informatie vragen'], ['over', 'Overboeken']];
      const adm = heeftAdmin(d), rg = Z.regels(store, inf), gelijk = ui.onthoud ? (rg.tel || {})[ui.onthoud.toLowerCase()] || 0 : 0;
      const hoofd = !adm ? 'Open in Outlook en volgende' : ui.stap ? 'Open correctie voor ' + esc(aan(d)) + ' in Outlook en volgende' : 'Stap 1: open antwoord in Outlook';
      const kop = [d.reactie ? 'Reactie op je besluit' : 'Bezwaar' + (d.id ? ' ' + esc(d.id) : ''), esc(d.cat), d.factuur ? 'rekening van ' + esc(d.factuur) : ''].filter(Boolean).join(' · ');
      el.innerHTML = `<div class="bov"><span class="lbl cf">${kop}</span><h1>${esc(d.volledig || 'Naam nog invullen')}</h1><span class="klein mut">${d.deb ? 'debiteur ' + esc(d.deb) + ' · <a href="lid.html?nr=' + encodeURIComponent(d.deb) + '">dossier</a>' : 'debiteurennummer nog invullen'}</span>${R.length ? `<span class="geld">${euro(som(R))}</span>` : ''}</div>
<div class="bz2"><div class="bzL">
 ${!naamOk(d) || !d.deb ? `<div class="bzNm"><label class="veld">Naam van het lid<input id="bzNaam" value="${esc(d.volledig)}" maxlength="80" autocomplete="off"></label><label class="veld">Debiteurennummer<input id="bzDeb" value="${esc(d.deb)}" inputmode="numeric" maxlength="12" autocomplete="off"></label></div>` : ''}
 <q>${esc(d.zegt)}</q>
 ${d.eerder ? `<p class="klein mut">Je eerdere besluit: ${esc(BESLUIT[d.eerder.soort] || 'onbekend')}.</p>` : ''}
 <section class="bzC" aria-live="polite"><h3>${d.gelezen ? 'Gelezen door Claude' : 'Wat het lid vraagt'}</h3>
  ${plan.vraagt.map(([t, ok], i) => `<div class="p"><i class="${ok ? 'ok' : 'nok'}" role="img" aria-label="${ok ? 'Beantwoord' : 'Nog niet beantwoord'}">${ok ? '✓' : '✕'}</i><span>${esc(t)}${ok ? '' : ` <button class="btn sm" data-bz="ook" data-i="${i}">Beantwoord dit ook</button>`}</span></div>`).join('')}
  ${plan.let.map(t => `<div class="p"><i class="let" role="img" aria-label="Let op">!</i><span>${esc(t)}</span></div>`).join('')}
  <p><b>Voorstel:</b> ${esc(plan.waarom)}</p>
  ${inf.claude ? `<div><button class="btn sm" data-bz="lees"${ui.bezig ? ' disabled' : ''}>${ui.bezig ? 'Claude is bezig…' : d.gelezen ? 'Laat Claude opnieuw lezen' : 'Laat Claude dit lezen'}</button></div>` : ''}
 </section>
 ${R.length ? `<section><h3>Betwist: ${euro(som(R))}</h3><p class="klein mut">Tik aan wat je wilt terugboeken of overboeken.</p>${R.map((x, i) => `<button class="bzRij" data-bz="rij" data-i="${i}" aria-pressed="${T.includes(i)}"><i>✓</i><span>${esc(x[0])}</span><small>${T.includes(i) ? (d.soort === 'over' ? 'overboeken' : 'terug') : 'blijft staan'}</small><b>${euro(x[1])}</b></button>`).join('')}</section>` : ''}
 <div class="bzK" role="group" aria-label="Jouw besluit">${besl.map(([c, n]) => `<button class="btn" data-bz="besluit" data-s="${c}" aria-pressed="${d.soort === c}"${ui.bezig ? ' disabled' : ''}>${n}</button>`).join('')}</div>
</div><div class="bzR">
 <label class="veld">Antwoord aan ${esc(d.naam || 'het lid')}<textarea id="bzTekst" rows="15">${esc(tekstVan(d))}</textarea></label>
 <div class="rijtje" role="group" aria-label="Antwoord aanpassen">${['Korter', 'Vriendelijker', 'Strenger'].map(n => `<button class="btn sm" data-bz="toon" data-w="${n}"${kan() ? '' : ' disabled'}>${n}</button>`).join('')}${inf.claude && d.kern == null && d.gelezen ? `<button class="btn sm" data-bz="bij"${kan() ? '' : ' disabled'}>Antwoord laten aansluiten op dit besluit</button>` : ''}</div>
 <div class="bzI"><input id="bzInstr" aria-label="Zeg wat er anders moet" placeholder="Of zeg wat er anders moet" value="${esc(ui.instr)}" maxlength="300"${inf.claude ? '' : ' disabled'}><button class="btn" data-bz="her"${kan() ? '' : ' disabled'}>Herschrijf</button></div>
 <p class="bzSt${ui.fout ? ' f' : ''}" role="status">${esc(ui.bezig ? 'Claude leest mee. Dit duurt meestal een paar seconden.' : ui.fout || (inf.claude ? '' : inf.server === false ? 'De server kent de bezwaren nog niet: vervang eerst Code.gs. Je kunt het antwoord wel zelf schrijven.' : 'Claude staat uit (geen sleutel ingesteld). Je kunt het antwoord wel zelf aanpassen.'))}</p>
 ${ui.onthoud && !ui.bezig ? `<div class="bzO"><span>${gelijk >= 2 ? 'Je vroeg dit al ' + gelijk + ' keer eerder: “' + esc(ui.onthoud) + '”. Voortaan altijd zo?' : 'Aangepast: “' + esc(ui.onthoud) + '”. Wil je dit voortaan ook zo?'}</span><div class="rijtje"><button class="btn sm" data-bz="regel" data-v="">Altijd</button><button class="btn sm" data-bz="regel" data-v="${esc(d.cat)}">Bij ${esc(d.cat.toLowerCase())}</button><button class="btn sm" data-bz="nuniet">Alleen nu</button></div></div>` : ''}
 ${adm ? `<section class="bzC"><h3>Correctie voor de administratie</h3><div class="bzK" role="group" aria-label="Aan wie">${inf.ontvangers.map(n => `<button class="btn sm" data-bz="aan" data-n="${esc(n)}" aria-pressed="${n === aan(d)}">${esc(n)}</button>`).join('')}</div><textarea id="bzAdmin" rows="6" aria-label="Mail aan de administratie">${esc(adminVan(d))}</textarea></section>` : ''}
 <div class="bzAf"><button class="btn pri bzHoofd" data-bz="hoofd"${ui.bezig ? ' disabled' : ''}>${hoofd}</button></div>
 <p class="klein mut">De Kluis verstuurt niets. Outlook opent met onderwerp en tekst; het e-mailadres vul je zelf in.</p>
 <div class="rijtje"><button class="btn sm stil" data-bz="kop">Kopieer antwoord</button>${adm ? '<button class="btn sm stil" data-bz="kopA">Kopieer correctie</button>' : ''}<button class="btn sm stil" data-bz="zonder">Afronden zonder Outlook</button><button class="btn sm stil" data-bz="morgen">Morgen</button><button class="btn sm stil" data-bz="weg">${ui.zeker ? 'Zeker weten? Verwijderen' : 'Verwijderen'}</button></div>
</div></div>`;
    }

    el.oninput = e => { const t = e.target, d = doc(); if (!d) return;
      if (t.id === 'bzTekst') zet({ tekst: t.value }); else if (t.id === 'bzAdmin') zet({ admin: t.value }); else if (t.id === 'bzInstr') ui.instr = t.value; };
    el.onchange = e => { const t = e.target, d = doc(); if (!d) return;
      if (t.id === 'bzNaam') { const v = t.value.trim().replace(/\s+/g, ' '); zet({ volledig: v, naam: v.split(' ')[0] || '', tekst: null, admin: null }); teken(); }
      else if (t.id === 'bzDeb') { zet({ deb: t.value.replace(/\D/g, ''), tekst: null, admin: null }); teken(); } };
    el.onkeydown = e => { if (e.key === 'Enter' && e.target.id === 'bzInstr') { e.preventDefault(); const b = el.querySelector('[data-bz="her"]'); if (b && !b.disabled) b.click(); } };
    el.onclick = async e => {
      const b = e.target.closest('[data-bz]'); if (!b || b.disabled) return; const a = b.dataset.bz, d = doc(); if (!d) return;
      if (a !== 'weg') ui.zeker = false;
      if (a === 'lees') vraag({});
      else if (a === 'ook') { const q = (d.plan && d.plan.vraagt[Number(b.dataset.i)]) || ['']; ui.instr = 'Ga ook in op: ' + q[0].charAt(0).toLowerCase() + q[0].slice(1); teken(); const i = el.querySelector('#bzInstr'); if (i) i.focus(); }
      else if (a === 'rij') { if (ui.bezig) return; const i = Number(b.dataset.i), T = toe(d), n = (d.regels || []).length, nw = T.includes(i) ? T.filter(x => x !== i) : T.concat([i]).sort((p, q) => p - q);
        zet({ toe: nw, soort: !nw.length ? 'nee' : d.soort === 'over' ? 'over' : nw.length === n ? 'ja' : 'deels', kern: null, tekst: null, admin: null }); ui.stap = 0; teken(); }
      else if (a === 'besluit') { const s = b.dataset.s; if (s === d.soort) return; const nw = s === 'ja' || s === 'over' ? (d.regels || []).map((_, i) => i) : [];
        zet({ soort: s, toe: nw, kern: null, tekst: null, admin: null }); ui.stap = 0; ui.onthoud = null;
        if (inf.claude) vraag({ besluit: s, terug: nw }); else teken(); }
      else if (a === 'bij') vraag({ besluit: d.soort, terug: toe(d) });
      else if (a === 'toon' || a === 'her') { const w = (a === 'toon' ? b.dataset.w : ui.instr).trim(); if (w) vraag({ besluit: d.soort, terug: toe(d), wens: w, huidig: tekstVan(d) }); }
      else if (a === 'regel') regelErbij(b.dataset.v);
      else if (a === 'nuniet') { ui.onthoud = null; teken(); }
      else if (a === 'aan') { zet({ aanWie: b.dataset.n, admin: null }); teken(); }
      else if (a === 'kop' || a === 'kopA') ctx.toast(await Z.kopieer(a === 'kop' ? tekstVan(d) : adminVan(d)) ? 'Gekopieerd. Plak de tekst in je mail.' : 'Kopiëren lukte niet. Selecteer de tekst zelf.');
      else if (a === 'zonder') { if (!naamOk(d)) { ui.fout = 'Vul eerst de naam van het lid in.'; teken(); return; } afrond(false); }
      else if (a === 'morgen') { const m = new Date(); m.setDate(m.getDate() + 1); zet({ later: iso(m) }, true); ctx.klaar((d.volledig || 'Bezwaar') + ': morgen opnieuw'); }
      else if (a === 'weg') { if (!ui.zeker) { ui.zeker = true; teken(); return; } const oud = d, t = 'Bezwaar van ' + (d.volledig || 'lid') + ' verwijderd'; if (store.metUndo) store.metUndo(t, () => store.set(pad, null, 0)); else store.set(pad, null, 0); ctx.klaar(t, true, oud); }
      else if (a === 'hoofd') {
        if (!naamOk(d)) { ui.fout = 'Vul eerst de naam van het lid in.'; teken(); return; }
        if (/\[(juiste rekening|naam|voornaam|naam lid)\]/.test(tekstVan(d) + (heeftAdmin(d) ? adminVan(d) : ''))) { ui.fout = 'Er staat nog een invulplek tussen [haken] in de tekst. Vul die eerst in.'; teken(); return; }
        const tweede = heeftAdmin(d) && ui.stap === 1;
        const lang = tweede ? await Z.mail('Correctie rekening debiteur ' + d.deb + (d.id ? ' (bezwaar ' + d.id + ')' : ''), adminVan(d)) : await Z.mail(Z.onderwerp(d), tekstVan(d));
        if (heeftAdmin(d) && !tweede) { ui.stap = 1; teken(); } else afrond(true);
        if (lang) (ctx.tip || ctx.toast)('De tekst was te lang om mee te geven aan Outlook. Hij staat op je klembord: klik in de mail en plak met Ctrl+V.');
      }
    };
    teken();
    /* een nieuw bezwaar wordt één keer vanzelf gelezen */
    const d0 = doc(); if (d0 && !d0.gelezen && inf.claude && !gelezen.has(id)) { gelezen.add(id); vraag({}); }
  };
  Z.bezig = () => !!ui.bezig;
  window.Bezwaar = Z;
})();
