/* De Kluis – het zijmenu van het hoofdscherm, ook op de Werkmodus en Bezwaren.
   De lijst is dezelfde als op het hoofdscherm. Wijzig je daar een regel, wijzig hem dan ook hier. */
(function(){
'use strict';
const hier=document.body.dataset.schil;if(!hier)return;
const ICO={
 bus:'<rect x="3" y="4" width="18" height="13" rx="3"/><path d="M3 11h18M7 17v3M17 17v3M7 14h.01M17 14h.01"/>',
 glas:'<path d="M8 3h8l-1 7a3 3 0 0 1-6 0zM12 13v7M8 21h8"/>',
 agenda:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4M9 15l2 2 4-4"/>',
 reken:'<rect x="5" y="3" width="14" height="18" rx="3"/><path d="M8 7h8M8 12h.01M12 12h.01M16 12h.01M8 16h.01M12 16h.01M16 16h.01"/>',
 grafiek:'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
 link:'<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',
 zoek:'<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
 telefoon:'<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>',
 kaart:'<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M3 10h18M7 15h4"/>',
 munt:'<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5a4.5 4.5 0 1 0 0 7M7 10.5h6M7 13.5h6"/>'};
Object.assign(ICO,{
 huis:'<path d="M4 11 12 4l8 7M6 10v9h12v-9M10 19v-5h4v5"/>',
 werk:'<path d="M5 6h14M5 12h9M5 18h6"/><path d="m15 17 2 2 4-5"/>',
 leden:'<circle cx="9" cy="8" r="3.2"/><path d="M3 20a6 6 0 0 1 12 0M16 5.2a3.2 3.2 0 0 1 0 5.6M17.5 14.5A6 6 0 0 1 21 20"/>',
 pen:'<path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4"/>',
 pijlen:'<path d="M12 21V8M12 8l-3 3M12 8l3 3M6 20 9.5 9M18 20 14.5 9M9 3h6"/>',
 lijst:'<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',bezwaar:'<path d="M4 5h16v11H9l-5 4z"/><path d="M12 8v3.5M12 13.6v.1"/>'});
const VAST=[
 ['Vandaag',[['Overzicht','','./','huis','hier'],['Werkmodus','Eén voor één afhandelen wat op je wacht','werk.html','werk','werk']]],
 ['Debiteuren',[['Leden','Dossier per lid','lid.html','leden',''],['Ouderdomsanalyse','Financieel geschorsten','ouderdom.html','grafiek','oud'],['Commissies','Regelingen van commissieleden','commissies.html','lijst','com'],['Incasso terug','Incassoposten die opnieuw open staan','incasso.html','pijlen','inc'],['Afspraken','Beloften en regelingen','afspraken.html','agenda','afs'],
  ['Belronde','Meekijken met de administratie','belronde.html','telefoon','bel'],['Acties geschorsten','Bellen en opvolgen','acties.html','lijst','act'],['Bezwaren','Bezwaren van leden op hun rekening','bezwaren.html','bezwaar','bzw'],['Rekentool','Afbetalingsregeling','rekentool.html','reken',''],['Schrijftafel','Brieven en mails','#schrijftafel','pen','']]],
 ['Administratie',[['Bonnen','Voorgeschoten door bestuur','bonnen.html','munt','bon'],['Pasbetalingen','Tussenrekening','pas.html','kaart','pas'],['Quaestor Collo','Pasbetalingen van de Quaestor Collo, alleen inzage','pas.html#mede','pijlen','mq']]],
 ['Sociëteit',[['Reünistenavond','Bonnen en afrekening','reunistenavond.html','glas','reu'],['Bus Minerva','Reserveringen','https://quaestorcommissie.github.io/Busminerva/','bus','bus'],['Zaalscherm','Snel opzoeken op zaal','zaal.html','zoek','']]]];
const svg=k=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICO[k]||''}</svg>`;
const st=document.createElement('style');st.textContent=`
.schil{display:grid;grid-template-columns:264px minmax(0,1fr);min-height:100vh}
.schil .vlak{min-width:0;display:flex;flex-direction:column}
.rail{background:var(--papier);border-right:1px solid rgba(176,138,74,.5);padding:18px 12px 14px;display:flex;flex-direction:column;gap:18px;position:sticky;top:0;height:100vh;overflow:auto;font-size:15px}
.rail .merk{display:flex;align-items:center;gap:11px;padding:0 8px;text-decoration:none;color:inherit}.rail .merk img{width:46px;height:46px}
.rail .merk b{display:block;font:400 24px/1.1 var(--kap)}.rail .merk small{display:block;font-size:11.5px;color:var(--mut)}
.rail #menuB{display:none;margin-left:auto}
.nvg{display:grid;gap:2px}.nvg h2{font:400 10.5px/1.2 var(--kap);letter-spacing:.2em;text-transform:uppercase;color:var(--mut);margin:0;padding:0 12px 5px}
.nvg a{display:flex;align-items:center;gap:11px;min-height:40px;padding:0 12px;border-radius:10px;color:#3d2a26;text-decoration:none;font-size:14.5px}
.nvg a:hover{background:rgba(138,16,2,.06);color:var(--rood)}.nvg a[aria-current]{background:rgba(138,16,2,.09);color:var(--rood);font-weight:600}
.nvg svg{width:18px;height:18px;flex:none}.nvg .n{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.nvg .tel.m{background:rgba(42,26,23,.08);color:#4d3f3a}
.nvg .tel{font-size:12px;line-height:1.5;padding:1px 9px;border-radius:999px;background:var(--rood);color:#fff7ea;font-weight:500}
body[data-schil] .kop .zegel,body[data-schil] .kop .titel>b{display:none}
@media (max-width:900px){.schil{grid-template-columns:minmax(0,1fr)}.rail{position:static;height:auto;border-right:0;border-bottom:1px solid rgba(176,138,74,.5);padding:10px 12px;gap:10px;overflow:visible}
 .rail .kopR{display:flex;align-items:center}.rail #menuB{display:inline-flex}.rail .nvg{display:none}body.menu .rail .nvg{display:grid}.rail .merk img{width:38px;height:38px}.rail .merk b{font-size:20px}}
@media print{.rail{display:none}.schil{display:block}}`;
document.head.appendChild(st);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const rail=document.createElement('nav');rail.className='rail';rail.id='rail';rail.setAttribute('aria-label','Hoofdmenu');
rail.innerHTML='<div class="kopR"><a class="merk" href="index.html" aria-label="De Kluis, hoofdscherm"><img src="zegel-96.png" alt=""><span><b>De Kluis</b><small>Quaestor Commissie</small></span></a><button class="btn sm" id="menuB" aria-expanded="false">Menu</button></div>'+
 VAST.map(([kop,items])=>`<div class="nvg"><h2>${kop}</h2>${items.map(([n,sub,u,i,k])=>{const ext=/^https:/.test(u),url=u==='./'?'index.html':u[0]==='#'?'index.html'+u:u;
  return `<a href="${esc(url)}"${ext?' target="_blank" rel="noopener"':''}${sub?` title="${esc(sub)}"`:''}${url===hier+'.html'?' aria-current="page"':''}>${svg(i)}<span class="n">${esc(n)}</span><span class="tel" data-tel="${esc(k)}" hidden></span></a>`;}).join('')}</div>`).join('');
const schil=document.createElement('div'),vlak=document.createElement('div');schil.className='schil';vlak.className='vlak';
[...document.body.childNodes].forEach(n=>{if(n.nodeType===1&&/^(SCRIPT)$/.test(n.tagName))return;vlak.appendChild(n);});
schil.append(rail,vlak);document.body.prepend(schil);
rail.querySelector('#menuB').addEventListener('click',e=>{const o=document.body.classList.toggle('menu');e.currentTarget.setAttribute('aria-expanded',o);});
/* een getal achter een menuregel, bijvoorbeeld het aantal open bezwaren */
window.Schil={tel(k,n,kl){const e=rail.querySelector(`[data-tel="${k}"]`);if(e){e.hidden=!n;e.textContent=n||'';if(kl)e.classList.add(kl);}}};
})();
