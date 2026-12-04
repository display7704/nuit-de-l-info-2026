import { rooms, pieces, energyCollection, roomFor } from './catalogue.mjs';
import { createNotebook } from './carnet.mjs';
import { mountPlan } from './plan.mjs';
import { mountAudio } from './audioguide.mjs';
import { documents, printGrid, archiveSheet } from './documents-musee.mjs';
import { countEntries, deduplicate, mountDetective } from './data-detective.mjs';

const $ = selector => document.querySelector(selector);
const cartel = $('#cartel'), viewer = $('#viewer'), inventoryPanel = $('#inventory-panel');
const dialog = $('#dialog'), stage = $('#world-stage'), textView = $('#text-view');
const walkControls = $('#walk-controls');
let walkPress = null, suppressWalkClick = null;
const catalogCount = countEntries(deduplicate(energyCollection));
const guide = ['hornsea', 'counter', 'polio', 'clinic'];
const valid = new Set([...rooms.map(room => room.key), ...pieces.map(piece => piece.key), 'counter']);
const values = new Map();
let arrival = null, currentPose = null, sideView = false, hallWall = false;
let place = 'hall', scene = null, detective = null, inventory = null, textMode = false, unavailable = false;
let guideIndex = -1, expanded = false, loadingScene = false;

const findRoom = key => rooms.find(room => room.key === roomFor(key));
const findPiece = key => pieces.find(piece => piece.key === key);
const locationLabel = key => findPiece(key)?.title ?? (key === 'counter' ? 'Compteur de la salle' : findRoom(key).title);
const link = (key, text, cls = '') => '<a href="#' + key + '" class="' + cls + '">' + text + '</a>';
const source = piece => piece.sourceUrl ? '<a class="source" href="' + piece.sourceUrl + '" target="_blank" rel="noopener noreferrer">' + piece.sourceLabel + '</a>' : '';
const badge = text => '<p class="eyebrow"><i></i>' + text + '</p>';
const readAction = (id, action) => values.get(id + '.' + action) ?? 0;
const accessibleSource = piece => source(piece) ? '<p class="source-tag">' + source(piece) + '</p>' : '';

const compactMap = mountPlan($('#map-compact'),{onNavigate:go});
let largeMap=null;
const audioGuide = mountAudio($('#audio-guide'),$('#audio-toggle'));
const notebook = createNotebook({onChange(state) {
  showTally(state);
  if (dialog.open && dialog.classList.contains('notebook-dialog')) {
    const focused = document.activeElement?.getAttribute('href');
    $('#dialog-body').innerHTML=notebook.render();
    if (focused && /^#[a-z]+$/.test(focused)) $('#dialog-body a[href="'+focused+'"]')?.focus({preventScroll:true});
  }
}});
function showTally(state) {
  document.querySelectorAll('[data-count]').forEach(el=>{el.textContent=state.count+'/'+state.total;});
  document.querySelector('.notebook-link').setAttribute('aria-label','Carnet de souvenirs, '+state.count+' traces recueillies sur '+state.total);
}
function refreshMaps() {
  const view={place,pose:textMode?null:currentPose};
  compactMap.update(view);
  largeMap?.update(view);
}
showTally(notebook.getState());
$('#photo-grid').innerHTML=printGrid();

function sectionList(room, exclude = '') {
  return '<div class="room-listing">' + pieces.filter(p => p.room === room && p.key !== exclude).map(p =>
    link(p.key, p.title + '<span>' + (p.fiction ? 'Fiction · ' : '') + p.date + '</span>')).join('') + '</div>';
}
function counter() {
  return '<div class="energy-counter"><div><strong>' + catalogCount + '</strong> <span>Réussites dans cette salle</span></div>'
    + link('reserve','Vérifier ce résultat') + '</div>';
}
function guideHeader() {
  return guideIndex === -1 ? '' : '<div class="guide-status"><span>Visite guidée · ' + (guideIndex + 1) + ' / ' + guide.length + '</span><button type="button" data-guide="end">Quitter</button></div>';
}
function guideNext() {
  return guideIndex === -1 ? '' : '<button type="button" class="primary" data-guide="next">' + (guideIndex === guide.length - 1 ? 'Terminer au hall' : 'Étape suivante') + '</button>';
}
function backLink() {
  const parent = arrival?.place || (roomFor(place) !== place ? roomFor(place) : 'hall');
  return link(parent, 'Retour ' + (parent === 'hall' ? 'au hall' : parent === 'counter' ? 'au compteur' :
    (parent === 'energy' || parent === 'health') ? 'à l’aile' : 'à « ' + locationLabel(parent) + ' »'), 'object-back').replace('<a ', '<a data-retrace ');
}
function renderHall() {
  return '<div class="hall-heading">' + badge('Exposition permanente') + '<h1 id="page-title" tabindex="-1">Musée des <br>réussites de <br>l’Humanité<span>.</span></h1>'
    + '<p class="hero-date" aria-label="De 2006 à 2046">2006 <i aria-hidden="true"></i> 2046</p></div>'
    + '<div class="hall-invitation"><p class="intro">De retour en 2026, vos souvenirs de 2046 s’effacent. Explorez deux ailes et manipulez six pièces pour en garder la trace.</p>'
    + '<div class="visit-actions"><button type="button" class="primary primary-guide" data-guide="start">Visite guidée</button><button type="button" class="secondary" data-dialog="wings">Choisir une aile</button></div></div>';
}
function renderRoom() {
  const room = findRoom(place);
  const energy = place === 'energy';
  const desc = energy ? 'Au pied de Hornsea 2, la manivelle attend votre main. Plus loin, un pupitre et un village en miniature complètent la collection.'
    : 'Devant la malle de terrain, choisissez une pièce pour suivre le travail des équipes de santé, des campagnes de vaccination aux cliniques itinérantes.';
  return '<div class="piece-heading">' + badge('Aile ' + room.code + ' · Collection') + '<h1 id="page-title" tabindex="-1">' + room.title + '</h1></div><div class="piece-controls"><p class="object-copy">' + desc + '</p>'
    + sectionList(place) + (energy ? counter() : '') + '<div class="object-nav">' + link('hall','Retour au hall','object-back') + '</div></div>';
}
function renderCounter() {
  return '<div class="piece-heading">' + guideHeader() + badge('Aile 01 · Inventaire') + '<h1 id="page-title" tabindex="-1">Le compteur de la salle</h1></div>'
    + '<div class="piece-controls"><p class="object-copy">Chaque pièce de l’aile Énergie porte un identifiant. Suivez les fiches jusqu’à la réserve pour vérifier le total affiché.</p>' + counter()
    + '<div class="object-nav">' + guideNext() + backLink() + '</div></div>';
}
function mechanism(piece, action) {
  const val = readAction(piece.key, action.key);
  const index = action.steps ? Math.round(val * (action.steps - 1)) : Number(val > 0);
  const disabled = action.requires && !readAction(piece.key, action.requires);
  const control = action.steps
    ? '<label for="control-' + action.key + '">' + action.label + '</label><div class="step-row"><input id="control-' + action.key + '" data-action="' + action.key + '" type="range" min="0" max="' + (action.steps - 1) + '" step="1" value="' + index + '" aria-valuetext="' + action.stops[index] + '"><output for="control-' + action.key + '">' + action.stops[index] + '</output></div>'
    : '<button type="button" data-action="' + action.key + '"' + (disabled ? ' disabled' : '') + (action.repeat ? '' : ' aria-pressed="' + (val > 0) + '"') + '>' + (val && action.back ? action.back : action.label) + '</button>';
  return '<div class="mechanism">' + control + '<p data-legend="' + action.key + '">' + action.states[index] + '</p></div>';
}
function renderPiece(piece) {
  const room = findRoom(piece.key);
  return '<div class="piece-heading">' + guideHeader() + badge('Aile ' + room.code + ' · ' + room.title) + '<h1 id="page-title" tabindex="-1">' + piece.title + '</h1>'
    + '<p class="catalog-code">' + piece.kind + ' · ' + piece.date + ' &nbsp;/&nbsp; ' + piece.id + '</p></div>'
    + '<div class="piece-controls"><p class="object-copy">' + piece.text + '</p>' + accessibleSource(piece)
    + (piece.key==='paris' ? '<button class="archive-reference" type="button" data-document="cop21"><img src="./assets/documents/cop21.jpg" alt=""><span><small>Photographie · 2015</small>Voir la tribune de la COP21</span></button>' : '')
    + '<div class="piece-actions">' + piece.actions.map(a => mechanism(piece,a)).join('') + '</div>'
    + '<p data-trace-note class="trace-note"'+(notebook.getState().traces.find(t=>t.key===piece.key)?.found?'':' hidden')+'>Trace recueillie dans le <button type="button" data-dialog="notebook">carnet</button>.</p>'
    + (piece.room === 'energy' ? counter() : '') + '<div class="object-nav">' + guideNext() + backLink() + (arrival?.place !== piece.room ? link(piece.room,'Toute l’aile','object-back') : '') + '</div></div>';
}
function renderReserve() {
  return '<div class="piece-heading">' + badge('Data Detective · BGH Experts &amp; Conseils') + '<h1 id="page-title" tabindex="-1">Réserve d’inventaire</h1></div>'
    + '<p class="intro">Le rail rapproche les fiches qui portent le même identifiant. Comparez-les, puis consignez votre décision dans le registre.</p>';
}
function renderText() {
  textView.innerHTML = '<div class="text-map"><p class="eyebrow"><i></i> Visite textuelle</p><h2 class="text-map-title">Sommaire de visite</h2>'
    + (unavailable ? '<p class="fallback-note">La 3D est indisponible sur cet appareil. Toutes les pièces et leurs commandes sont accessibles ci-dessous.</p>' : '')
    + rooms.map(r => '<details class="text-room"' + (r.key === roomFor(place) ? ' open' : '') + '><summary><span>' + r.code + '</span>' + r.title + '</summary>' + link(r.key,'Accéder à cet espace')
      + (r.key === 'hall' ? '<p class="notice">Sur la table, un billet porte « Retour de 2046 ». Vos souvenirs du futur commencent à s’effacer.</p>' : '')
      + pieces.filter(p => p.room === r.key).map(p => link(p.key,p.title + ' · ' + (p.fiction ? 'Fiction prospective · ' : '') + p.date)).join('')
      + (r.key === 'energy' ? link('counter','Compteur de la salle') : '') + '</details>').join('') + '</div>';
}
function showLocation(room) {
  const simulated = room.key === 'reserve' && inventory && inventory.phase !== 'catalogue';
  const label = room.code + '  /  ' + room.title + (simulated ? ' · Simulation' : '');
  const location = $('#view-location');
  if (location.textContent !== label) location.textContent = label;
}
function render() {
  const piece = findPiece(place), hall = place === 'hall', reserve = place === 'reserve';
  $('#experience').className = 'experience ' + (hall ? 'hall-layout' : reserve ? 'reserve-layout' : 'interior-layout');
  cartel.className = 'cartel' + (hall ? '' : ' interior');
  cartel.innerHTML = hall ? renderHall() : piece ? renderPiece(piece) : reserve ? renderReserve() : place === 'counter' ? renderCounter() : renderRoom();
  $('#fonds-photo').hidden=!hall;
  audioGuide.route(place,hall?'Le hall d’accueil':locationLabel(place));
  refreshMaps();
  inventoryPanel.hidden = !reserve;
  if (reserve && !detective) detective = mountDetective(inventoryPanel,{
    collection: energyCollection, onState(state) { inventory = state; scene?.inventory(state); showLocation(findRoom(place)); }, onReturn: () => go('counter')
  });
  const here = findRoom(place);
  showLocation(here);
  for (const a of $('#room-list').children) {
    const r = findRoom(a.hash.slice(1));
    if (!a.querySelector('small')) a.insertAdjacentHTML('beforeend','<small>' + r.type + '</small>');
    if (r.key === here.key) a.setAttribute('aria-current','location'); else a.removeAttribute('aria-current');
  }
  $('#side-view').hidden = textMode || (!hallWall && !['hornsea','energy'].includes(place));
  $('#side-view').textContent = hallWall ? 'Revoir les portiques' : sideView ? 'Vue de face' : 'Pas de côté';
  if (textMode) renderText();
  document.title = (hall ? 'Musée des réussites de l’Humanité' : locationLabel(place) + ' · Musée des réussites') + ' · 2006—2046';
}
function syncMode() {
  document.body.classList.toggle('text-mode',textMode);
  $('#mode-toggle').setAttribute('aria-pressed',String(textMode));
  $('#mode-toggle').textContent = textMode ? (unavailable ? 'Réessayer la 3D' : 'Mode 3D') : 'Mode texte';
  $('#view-mode').textContent = textMode ? 'Mode texte' : 'Visite 3D';
  textView.hidden = !textMode;
  $('#side-view').hidden = textMode || (!hallWall && !['hornsea','energy'].includes(place));
  scene?.setVisible(!textMode);
  refreshMaps();
  if (textMode) { renderText(); $('#skip-wrap').hidden = true; hideWalk(); }
}
function hideWalk() {
  releaseWalk();
  walkControls.hidden = true; $('#walk-toggle').setAttribute('aria-expanded','false');
}
function releaseWalk(event) {
  if (!walkPress || (event?.pointerId != null && event.pointerId !== walkPress.pointerId)) return;
  const {button, timer, held} = walkPress;
  walkPress = null;
  clearTimeout(timer);
  if (held) scene?.hold(button.dataset.move, false);
}
walkControls.addEventListener('pointerdown', event => {
  const button = event.target.closest('button[data-move]');
  if (!button || event.button !== 0 || !event.isPrimary || walkPress) return;
  suppressWalkClick = null;
  const press = {button, pointerId:event.pointerId, held:false};
  walkPress = press;
  button.setPointerCapture(event.pointerId);
  press.timer = setTimeout(() => {
    press.held = true;
    suppressWalkClick = button;
    scene?.hold(button.dataset.move, true);
  }, 180);
});
for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) walkControls.addEventListener(event, releaseWalk);
walkControls.addEventListener('contextmenu', event => event.preventDefault());
window.addEventListener('blur', () => releaseWalk());
document.addEventListener('visibilitychange', () => { if (document.hidden) releaseWalk(); });
function go(key, {initial = false, follow = false, historyChange = false, retrace = false, viewpoint = null} = {}) {
  if (!valid.has(key)) key = 'hall';
  const from = place;
  if (dialog.open) dialog.close();
  const inventoryDetour = guideIndex === 1 && ((from === 'counter' && key === 'reserve') || (from === 'reserve' && key === 'counter'));
  if (!follow && !inventoryDetour && key !== place) guideIndex = -1;
  let restore = null;
  if (historyChange || initial) {
    arrival = history.state?.arrival ?? null;
    restore = history.state?.pose ?? null;
  } else if (key !== from || retrace) {
    const leaving = {place:from,pose:currentPose,arrival};
    history.replaceState(leaving,'',location.href);
    if (retrace && arrival?.place === key) {
      restore = arrival.pose;
      arrival = arrival.previous;
    } else {
      // Piece-to-piece links can be retraced to the exact viewpoint of the preceding visit.
      arrival = {place:from,pose:currentPose,previous:arrival};
      if (!findPiece(key) && key !== 'counter') arrival = null;
    }
    history.pushState({place:key,arrival,pose:restore},'','#'+key);
  }
  place = key;
  sideView = false; hallWall=key==='hall' && viewpoint==='hall-archives';
  hideWalk(); render();
  scene?.go(hallWall?'hall-archives':key,{instant:initial || textMode,pose:restore});
  if (!initial) {
    window.scrollTo({top:0,behavior:'instant'});
    $('#page-title')?.focus({preventScroll:true});
    $('#announce').textContent = locationLabel(key);
  }
}
function applyAction(target) {
  const p = findPiece(place);
  if (!p) return;
  const a = p.actions.find(action => action.key === target.dataset.action);
  if (!a) return;
  const val = a.steps ? Number(target.value) / (a.steps - 1) : a.repeat ? 1 : Number(!readAction(place,a.key));
  values.set(place + '.' + a.key,val);
  if (!val) for (const child of p.actions.filter(item => item.requires === a.key)) {
    values.set(place + '.' + child.key,0); scene?.act(place,child.key,0);
  }
  scene?.act(place,a.key,val);
  const discovered=notebook.discover(p,a.key,val);
  if (a.steps) {
    const i = Number(target.value);
    target.setAttribute('aria-valuetext',a.stops[i]);
    target.nextElementSibling.textContent = a.stops[i];
    target.closest('.mechanism').querySelector('p').textContent = a.states[i];
  } else {
    cartel.innerHTML = renderPiece(p);
    cartel.querySelector('[data-action="' + a.key + '"]')?.focus({preventScroll:true});
  }
  if (discovered) cartel.querySelector('[data-trace-note]').hidden=false;
  $('#announce').textContent=a.states[a.steps ? Number(target.value) : Number(val > 0)] + (discovered?' Trace ajoutée au carnet.':'');
}
function startGuide() {guideIndex=0; go(guide[0],{follow:true});}
function handleGuide(cmd) {
  if (cmd === 'start') startGuide();
  if (cmd === 'end') { guideIndex=-1;render();$('#page-title').focus({preventScroll:true}); }
  if (cmd === 'next') { guideIndex++; if (guideIndex === guide.length) {guideIndex=-1;go('hall');} else go(guide[guideIndex],{follow:true}); }
}
function openDialog(kind,key) {
  releaseWalk();
  audioGuide.stop();
  largeMap?.dispose();largeMap=null;
  dialog.className=kind+'-dialog';
  let body = '';
  if (kind==='plan') body='<h2 class="dialog-title" id="dialog-title">Plan du musée</h2><div id="large-plan"></div>';
  if (kind==='notebook') body=notebook.render();
  if (kind==='document') body=archiveSheet(key);
  if (kind==='photos') body='<h2 class="dialog-title" id="dialog-title">Le fonds photographique</h2><div class="print-grid">'+printGrid()+'</div>';
  if (kind === 'collection') body = '<h2 class="dialog-title" id="dialog-title">La collection</h2>' + rooms.filter(r => ['energy','health'].includes(r.key)).map(r => '<h3>' + r.title + '</h3>' + pieces.filter(p => p.room === r.key).map(p => link(p.key,'<div>' + p.title + '<small>' + p.kind + '</small></div><span>' + p.date + '</span>','catalog-link')).join('')).join('');
  if (kind==='collection') body+='<button type="button" class="secondary collection-photos" data-dialog="photos">Les quatre photographies du hall</button>';
  if (kind === 'wings') body = '<h2 class="dialog-title" id="dialog-title">Choisir une aile</h2>' + [rooms[1],rooms[2]].map(r => link(r.key,'<div>' + r.title + '<small>' + (r.key === 'energy' ? 'Premier arrêt au pied de Hornsea 2' : 'Premier arrêt devant la malle de terrain') + '</small></div><span>Aile ' + r.code + '</span>','catalog-link')).join('');
  if (kind === 'credits') body = '<h2 class="dialog-title" id="dialog-title">Sources et crédits</h2><p>Musée réalisé pour la 20ᵉ édition de la Nuit de l’Info. BGH Experts &amp; Conseils propose le défi Data Detective. La direction graphique suit la charte Orange de juin 2026.</p><h3>Documentation des reconstitutions</h3>' + pieces.filter(p => p.sourceUrl).map(p => '<p>' + source(p) + '</p>').join('') + '<p>Les deux pièces datées de 2041 et 2043 sont des fictions prospectives écrites pour le musée.</p><h3>Voix de l’audioguide</h3><p>Les onze narrations ont été synthétisées pour le musée avec <a class="source" href="https://huggingface.co/rhasspy/piper-voices/blob/v1.0.0/fr/fr_FR/siwis/medium/MODEL_CARD" target="_blank" rel="noopener">Piper · voix française SIWIS</a>. Le <a class="source" href="https://doi.org/10.7488/ds/1705" target="_blank" rel="noopener">corpus SIWIS</a> de Junichi Yamagishi, Pierre-Edouard Honnet, Philip Garner et Alexandros Lazaridis est diffusé sous <a class="source" href="https://creativecommons.org/licenses/by/4.0/deed.fr" target="_blank" rel="noopener">CC BY 4.0</a>.</p><h3>Apports de Mémoire 2046</h3><p>Le fonds photographique provient de la sélection Wikimedia Commons de l’autre musée de la Nuit de l’Info. Chaque notice donne le nom du photographe, la licence et le lien vers l’original. Son guide vocal, sa minicarte et sa chasse aux souvenirs ont inspiré notre audioguide, le plan et le carnet.</p><p>Les textures de parquet, de plâtre et de marbre proviennent de <a class="source" href="https://polyhaven.com/license" target="_blank" rel="noopener">Poly Haven · CC0</a>, via Mémoire 2046. Leurs teintes et leur rugosité ont été adaptées aux salles.</p><p class="notice">Scénographie et maquettes numériques réalisées pour cette exposition. Moteur Three.js r170, licence MIT.</p>';
  $('#dialog-body').innerHTML = body;
  if (kind==='plan') {
    largeMap=mountPlan($('#large-plan'),{detailed:true,onNavigate:go});refreshMaps();
  }
  if (!dialog.open) dialog.showModal();
  else {
    const heading=dialog.querySelector('#dialog-title');
    if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true});}
  }
  dialog.scrollTop=0;
}
document.addEventListener('click', event => {
  const anchor = event.target.closest('a[href^="#"]');
  if (anchor && valid.has(anchor.hash.slice(1)) && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {event.preventDefault();go(anchor.hash.slice(1),{retrace:anchor.hasAttribute('data-retrace')});return;}
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.document) openDialog('document',button.dataset.document);
  if (button.dataset.dialog) openDialog(button.dataset.dialog);
  if (button.dataset.guide) handleGuide(button.dataset.guide);
  if (button.dataset.action) applyAction(button);
  if (button.dataset.move) {
    if (event.detail > 0 && button === suppressWalkClick) { suppressWalkClick = null; return; }
    const command = button.dataset.move;
    if (command === 'lookLeft' || command === 'lookRight') scene?.turn(command === 'lookLeft' ? -Math.PI / 6 : Math.PI / 6);
    else scene?.move(command === 'right' ? .7 : command === 'left' ? -.7 : 0, command === 'forward' ? .7 : command === 'back' ? -.7 : 0);
  }
});
cartel.addEventListener('input',e => { if (e.target.matches('input[data-action]')) applyAction(e.target); });
dialog.addEventListener('close',()=>{largeMap?.dispose();largeMap=null;});
$('#dialog-close').onclick = () => dialog.close();
dialog.addEventListener('click', e => { if (e.target === dialog) { const r = dialog.getBoundingClientRect(); if (e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom) dialog.close(); } });
$('#view-prints').onclick=()=>go('hall',{viewpoint:'hall-archives'});
$('#side-view').onclick = () => {
  if (hallWall) {go('hall');return;}
  sideView = !sideView;
  scene?.go(sideView ? 'hornsea-side' : place);
  $('#side-view').textContent = sideView ? 'Vue de face' : 'Pas de côté';
};
$('#walk-toggle').onclick = () => {
  if (!walkControls.hidden) { hideWalk(); return; }
  walkControls.hidden = false;
  $('#walk-toggle').setAttribute('aria-expanded','true');
};
$('#skip').onclick = () => { scene?.skip(); $('#world').focus({preventScroll:true}); };
function resizeView() {scene?.resize();$('#expand').setAttribute('aria-label',document.fullscreenElement || expanded ? 'Réduire la visite' : 'Agrandir la visite');}
$('#expand').onclick = async () => {
  if (document.fullscreenElement) await document.exitFullscreen();
  else if (expanded) { expanded=false; viewer.classList.remove('expanded'); }
  else {
    try { await viewer.requestFullscreen(); }
    catch { expanded=true; viewer.classList.add('expanded'); }
  }
  resizeView();
};
document.addEventListener('fullscreenchange',resizeView);
document.addEventListener('keydown',e => { if (e.key==='Escape' && expanded) {expanded=false;viewer.classList.remove('expanded');resizeView();} });
window.addEventListener('popstate',() => go(location.hash.slice(1) || 'hall',{historyChange:true}));
async function initScene() {
  if (loadingScene) return;
  loadingScene=true;
  try {
    const {createMuseum} = await import('./scene.mjs');
    if (scene) { scene.dispose(); scene=null; }
    if (unavailable) $('#world').replaceWith($('#world').cloneNode(false));
    scene = createMuseum($('#world'),{
      catalogueCount:catalogCount, onSelect(key) {
        const documentKey=key.startsWith('doc-')?key.slice(4):null;
        if (documentKey && documents.some(d=>d.key===documentKey)) openDialog('document',documentKey);
        else go(key);
      },
      onLost(){unavailable=true;textMode=true;syncMode();$('#announce').textContent='La visite se poursuit en mode texte.';},
      onPose(pose){
        currentPose=pose;refreshMaps();
        $('#skip-wrap').hidden = !pose.moving || textMode;
        const room = rooms.find(r => r.key === pose.room);
        if (room && !textMode) showLocation(room);
      }
    });
    unavailable=false;scene.go(place,{instant:true,pose:history.state?.pose});
    if (inventory) scene.inventory(inventory);
    for (const [id,val] of values) {const [piece,action] = id.split('.');scene.act(piece,action,val);}
  } catch (error) {
    console.warn('Visite textuelle activée.',error.message);
    unavailable=true;textMode=true;
  } finally { loadingScene=false;syncMode(); }
}
$('#mode-toggle').onclick = async () => {
  if (textMode && unavailable) {textMode=false;await initScene();return;}
  textMode=!textMode;syncMode();
  if (!textMode) scene?.go(place,{instant:true});
};
go(location.hash.slice(1) || 'hall',{initial:true});
initScene();

// A line engraving of three exhibition portals on the admission ticket.
function engraveTicket() {
  const c=$('#ticket-art'), w=c.clientWidth,h=c.clientHeight;
  if (!w || !h) return;
  const scale=Math.min(devicePixelRatio,2);
  c.width=w*scale;c.height=h*scale;
  const ctx=c.getContext('2d'); if (!ctx) return;
  ctx.scale(scale*w/210,scale*h/165);ctx.lineWidth=.85;ctx.strokeStyle='#28251c';
  const project=(x,y,z)=>[92+x*.9-z*.69,115+x*.32+z*.44-y*.91];
  function line(points){ctx.beginPath();for(const [i,p] of points.entries()){const [x,y]=project(...p);if(!i)ctx.moveTo(x,y);else ctx.lineTo(x,y);}ctx.stroke();}
  for (const depth of [50,22,-6,-34]) {
    const pts=[[-49,0,depth],[-49,62,depth],[-26,83,depth],[39,83,depth],[39,0,depth]];
    line(pts);
    line(pts.map(([x,y,z])=>[x+3,y,z-3]));
    for (const [x,y,z] of pts) line([[x,y,z],[x+3,y,z-3]]);
  }
  for(const [x,y] of [[-49,0],[-49,62],[-26,83],[39,83],[39,0]]) line([[x,y,50],[x,y,-36]]);
  for(let i=0;i<13;i++) {let x=-25+i*5;line([[x,83,50],[x,83,-34]]);}
  line([[-65,0,57],[50,0,57],[50,0,-41]]);
  line([[-65,0,61],[50,0,61]]);
}
new ResizeObserver(engraveTicket).observe($('#ticket-art'));
