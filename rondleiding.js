/* De Kluis – rondleiding met Vrouwe Minerva.
   Start alleen na een klik op het vraagteken. Licht per stap één onderdeel van het scherm uit en legt uit wat het doet.
   Werkt zonder internet en zonder Claude: de teksten staan in de pagina zelf. De voortgang wordt per apparaat onthouden.

   Gebruik:  const r = Rondleiding({ sleutel, hoofdstukken: [{ titel, kort, stappen: [{ sel, titel, tekst, voor }] }], bijEinde });
             r.start(hoofdstuk, stap)   r.stop()   r.bezig   r.stand()  -> { h, s, gezien: [bool], klaar }                */
(function () {
  'use strict';
  window.Rondleiding = function (opts) {
    const H = opts.hoofdstukken, plat = [];
    H.forEach((h, hi) => h.stappen.forEach((s, si) => plat.push({ h: hi, s: si, stap: s })));
    let el = null, nu = -1, vorigeFocus = null;
    const api = { bezig: false, start, stop, stand, wis };

    function stand() { let d = {}; try { d = JSON.parse(localStorage.getItem(opts.sleutel) || '{}') || {}; } catch (e) { } return { nr: d.nr || 0, gezien: H.map((_, k) => !!(d.gezien && d.gezien[k])), klaar: !!d.klaar }; }
    function bewaar(v) { try { localStorage.setItem(opts.sleutel, JSON.stringify(Object.assign(stand(), v))); } catch (e) { } }
    function wis() { try { localStorage.removeItem(opts.sleutel); } catch (e) { } }

    function bouw() {
      el = document.createElement('div'); el.className = 'rl';
      el.innerHTML = '<div class="rl-vang"></div><div class="rl-gat geen"></div>' +
        '<div class="rl-kaart" role="dialog" aria-modal="true" aria-labelledby="rlT" tabindex="-1">' +
        '<div class="rl-kop"><img src="minerva.svg" alt="Vrouwe Minerva"><div><span class="lbl" id="rlH"></span><h2 id="rlT"></h2></div><button class="rl-x" data-rl="stop" aria-label="Rondleiding sluiten">×</button></div>' +
        '<div class="rl-tekst" id="rlB" aria-live="polite"></div><div class="rl-balk"><i id="rlV"></i></div>' +
        '<div class="rl-voet"><span class="waar" id="rlW"></span><button class="btn sm" data-rl="terug">Vorige</button><button class="btn sm pri" data-rl="verder">Volgende</button></div></div>';
      document.body.appendChild(el);
      el.addEventListener('click', e => { const b = e.target.closest('[data-rl]'); if (!b) return; e.stopPropagation(); if (b.dataset.rl === 'stop') stop(); else ga(nu + (b.dataset.rl === 'verder' ? 1 : -1)); });
      document.addEventListener('keydown', toets, true); window.addEventListener('resize', plaats); window.addEventListener('scroll', plaats, true);
    }
    function toets(e) {
      if (!api.bezig) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); stop(); }
      else if (e.key === 'ArrowRight' || (e.key === 'Enter' && !e.target.closest('.rl-kaart button'))) { e.preventDefault(); e.stopPropagation(); ga(nu + 1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); ga(nu - 1); }
      else if (e.key === 'Tab') { const k = el.querySelectorAll('.rl-kaart button'); if (!k.length) return; const eerst = k[0], laatst = k[k.length - 1];
        if (!el.contains(document.activeElement)) { e.preventDefault(); eerst.focus(); }
        else if (e.shiftKey && document.activeElement === eerst) { e.preventDefault(); laatst.focus(); }
        else if (!e.shiftKey && document.activeElement === laatst) { e.preventDefault(); eerst.focus(); } }
    }
    function doel() { const s = plat[nu] && plat[nu].stap; if (!s || !s.sel) return null; const t = document.querySelector(s.sel); if (!t) return null; const r = t.getBoundingClientRect(); return r.width && r.height ? t : null; }
    function plaats() {
      if (!api.bezig || !el) return;
      const gat = el.querySelector('.rl-gat'), kaart = el.querySelector('.rl-kaart'), t = doel(), W = innerWidth, Hh = innerHeight, m = 12;
      if (!t) { gat.classList.add('geen'); kaart.classList.remove('boven'); kaart.style.left = Math.max(m, (W - kaart.offsetWidth) / 2) + 'px'; kaart.style.top = Math.max(m, (Hh - kaart.offsetHeight) / 2) + 'px'; return; }
      const r = t.getBoundingClientRect(), p = 6;
      const top = Math.max(4, r.top - p), left = Math.max(4, r.left - p), w = Math.min(W - 4, r.right + p) - left, h = Math.min(Hh - 4, r.bottom + p) - top;
      gat.classList.remove('geen'); gat.style.top = top + 'px'; gat.style.left = left + 'px'; gat.style.width = w + 'px'; gat.style.height = h + 'px';
      const kw = kaart.offsetWidth, kh = kaart.offsetHeight; let x, y;
      kaart.classList.toggle('boven', innerWidth <= 640 && r.top > kh + 24);   // telefoon: staat het onderdeel onderaan, dan de kaart bovenaan
      if (Hh - (top + h) >= kh + m * 2) { y = top + h + m; x = left + w / 2 - kw / 2; }
      else if (top >= kh + m * 2) { y = top - kh - m; x = left + w / 2 - kw / 2; }
      else if (W - (left + w) >= kw + m * 2) { x = left + w + m; y = top + h / 2 - kh / 2; }
      else if (left >= kw + m * 2) { x = left - kw - m; y = top + h / 2 - kh / 2; }
      else { x = W - kw - m; y = Hh - kh - m; }
      kaart.style.left = Math.min(W - kw - m, Math.max(m, x)) + 'px'; kaart.style.top = Math.min(Hh - kh - m, Math.max(m, y)) + 'px';
    }
    function ga(n) {
      if (n < 0) return; if (n >= plat.length) { bewaar({ klaar: true, nr: 0, gezien: H.map(() => true) }); stop(true); return; }
      nu = n; const p = plat[n], s = p.stap, st = stand(), gz = st.gezien.slice(); gz[p.h] = gz[p.h] || p.s === H[p.h].stappen.length - 1;
      bewaar({ nr: n, gezien: gz });
      try { if (s.voor) s.voor(); } catch (e) { }
      el.querySelector('#rlH').textContent = 'Hoofdstuk ' + (p.h + 1) + ' van ' + H.length + ' · ' + H[p.h].titel;
      el.querySelector('#rlT').textContent = s.titel; el.querySelector('#rlB').innerHTML = s.tekst;
      el.querySelector('#rlW').textContent = 'Stap ' + (n + 1) + ' van ' + plat.length;
      el.querySelector('#rlV').style.width = ((n + 1) / plat.length * 100) + '%';
      el.querySelector('[data-rl="terug"]').disabled = n === 0;
      el.querySelector('[data-rl="verder"]').textContent = n === plat.length - 1 ? 'Klaar' : 'Volgende';
      /* eerst het onderdeel in beeld, dan pas meten */
      requestAnimationFrame(() => { const t = doel(); if (t) { try { /* op een telefoon staat de kaart onderaan: zet het onderdeel dan bovenaan in beeld */
          const smal = innerWidth <= 640, hoog = t.getBoundingClientRect().height > innerHeight * .45;
          t.scrollIntoView({ block: smal || hoog ? 'start' : 'center', inline: 'nearest' }); } catch (e) { } } requestAnimationFrame(() => { plaats(); el.querySelector('.rl-kaart').focus({ preventScroll: true }); }); });
    }
    function start(h, s) {
      if (api.bezig) return; vorigeFocus = document.activeElement; api.bezig = true; if (!el) bouw(); else document.body.appendChild(el);
      let n = 0; if (h != null) n = plat.findIndex(p => p.h === h && p.s === (s || 0)); else { const st = stand(); n = st.klaar ? 0 : Math.min(st.nr, plat.length - 1); }
      if (opts.bijStart) opts.bijStart(); ga(Math.max(0, n));
    }
    function stop(klaar) {
      if (!api.bezig) return; api.bezig = false; if (el && el.parentNode) el.parentNode.removeChild(el);
      if (opts.bijEinde) opts.bijEinde(!!klaar); if (vorigeFocus && vorigeFocus.focus) { try { vorigeFocus.focus(); } catch (e) { } }
    }
    return api;
  };
})();
