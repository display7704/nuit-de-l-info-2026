import { pieces, rooms } from './catalogue.mjs';

const observations = {
  paris: {
    prompts: {page:'Tournez le feuillet du pupitre. Quels seuils les pays ont-ils inscrits dans l’accord ?'},
    note:'Sur le feuillet, deux seuils. En 2015, les pays s’engagent à contenir le réchauffement nettement sous 2 °C et à poursuivre leurs efforts pour le limiter à 1,5 °C au-dessus du niveau préindustriel.'
  },
  hornsea: {
    prompts: {crank:'Tournez la manivelle pour suivre le mouvement des trois pales.', flap:'Soulevez le volet du socle. Où le câble part-il après avoir quitté le mât ?'},
    note:'La manivelle entraîne les trois pales autour du moyeu. Au pied du mât, le volet révèle le câble sous-marin qui relie le parc à la terre.'
  },
  solar: {
    prompts: {cloud:'Amenez le nuage sur les toits. Qui fournit alors le courant à l’école ?'},
    note:'Le nuage passe sur les panneaux. Dans ces Hauts imaginés en 2041, la batterie alimente alors l’école, les maisons et l’atelier.'
  },
  polio: {
    prompts: {lid:'Ouvrez la malle pour situer les équipes de terrain.', book:'Feuilletez le carnet de tournée. Sur quel territoire les équipes ont-elles documenté ce jalon ?'},
    note:'Le 25 août 2020, les 47 États de la Région africaine de l’OMS sont certifiés exempts de poliovirus sauvage autochtone. Derrière ce jalon, le carnet rappelle les tournées de vaccination et de surveillance.'
  },
  malaria: {
    prompts: {drawer:'Tirez le tiroir jusqu’au dernier cran pour réunir les trois pays du programme pilote.'},
    note:'Ghana, Kenya, Malawi. L’expérience des trois pays pilotes éclaire la recommandation de l’OMS du 6 octobre 2021 sur le vaccin antipaludique RTS,S/AS01.'
  },
  clinic: {
    prompts: {awning:'Dépliez l’auvent de la clinique pour préparer la consultation.', stop:'Suivez le repère jusqu’à la place. Qui décide du prochain passage ?'},
    note:'Sous l’auvent, les consultations se tiennent à l’ombre. Dans ce circuit imaginé pour 2043, l’équipe de soins et le village choisissent ensemble la prochaine halte.'
  }
};

const collection = pieces.filter(piece => Object.hasOwn(observations, piece.key));
const wings = rooms.filter(room => collection.some(piece => piece.room === room.key));
const prefix = 'ndi2026.musee.souvenirs.v1.';
const storageKey = (piece, action) => prefix + piece + '.' + action;

function browserStorage() {
  try { return globalThis.localStorage; }
  catch { return undefined; }
}

function markup(state) {
  function entry(trace) {
    const saved = trace.found;
    const status = saved ? 'Trace recueillie' : trace.started ? 'En cours' : 'À explorer';
    return `<li class="notebook-entry" data-found="${saved}">
      <div class="notebook-line">
        <time>${trace.date}</time><span class="notebook-stamp"><i aria-hidden="true">${saved ? '✓' : ''}</i>${status}</span>
      </div>
      <h4><a href="#${trace.key}">${trace.title}</a></h4>
      ${trace.fiction ? '<span class="notebook-fiction">Fiction prospective</span>' : ''}
      <p>${saved ? trace.note : trace.hint}</p>
    </li>`;
  }
  function page(room) {
    const entries = state.traces.filter(trace => trace.room === room.key);
    const count = entries.filter(trace => trace.found).length;
    return `<section class="notebook-page" aria-labelledby="notebook-${room.key}">
      <header class="notebook-page-head"><span>Aile ${room.code}</span>
        <span aria-label="${count} traces sur ${entries.length} dans cette aile">${count} / ${entries.length}</span></header>
      <h3 id="notebook-${room.key}">${room.title}</h3>
      <ul>${entries.map(entry).join('')}</ul>
    </section>`;
  }
  const tally = state.count + (state.count === 1 ? ' trace sur ' : ' traces sur ') + state.total;
  const intro = state.complete
    ? 'Vos six traces sont réunies. Quatre pièces racontent des réussites documentées. Les deux autres conservent vos souvenirs imaginés de La Réunion en 2041 et de la clinique mobile en 2043.'
    : 'Chaque pièce laisse une trace quand vous en explorez le mécanisme. Retrouvez vos observations et choisissez la prochaine pièce à examiner.';
  return `<div class="notebook">
    <div class="notebook-cover"><div><h2 id="dialog-title">Carnet de souvenirs</h2><p>${intro}</p></div>
      <div class="notebook-total" role="group" aria-label="${tally}">
        <strong aria-hidden="true">${state.count}<small> / ${state.total}</small></strong>
        <span aria-hidden="true">Traces recueillies</span>
        <div class="notebook-ticks" aria-hidden="true">${state.traces.map(t => '<i' + (t.found ? ' class="inked"' : '') + '></i>').join('')}</div>
      </div>
    </div>
    <div class="notebook-spread">${wings.map(page).join('')}</div>
    ${state.persistent ? '' : '<p class="notebook-storage">Le stockage local est indisponible. Vos traces restent consultables pendant cette visite.</p>'}
  </div>`;
}

export function createNotebook({ onChange = () => {}, storage = browserStorage(), events = globalThis.window } = {}) {
  const seen = new Set();
  const validKeys = new Set();
  for (const piece of collection) {
    for (const action of Object.keys(observations[piece.key].prompts)) {
      validKeys.add(storageKey(piece.key, action));
    }
  }
  let persistent = Boolean(storage);
  function readStored() {
    if (!persistent) return;
    try {
      for (const key of validKeys) if (storage.getItem(key) === '1') seen.add(key);
    } catch { persistent = false; }
  }
  readStored();

  function traceFor(piece) {
    const {prompts, note} = observations[piece.key];
    const actions = Object.keys(prompts);
    const missing = actions.filter(action => !seen.has(storageKey(piece.key, action)));
    return {
      key:piece.key, title:piece.title, date:piece.date, room:piece.room, fiction:Boolean(piece.fiction),
      found:missing.length === 0, started:missing.length < actions.length,
      note, hint:missing.map(action => prompts[action]).join(' ')
    };
  }
  function getState() {
    const traces = collection.map(traceFor);
    const count = traces.filter(trace => trace.found).length;
    return {count, total:traces.length, complete:count === traces.length, persistent, traces};
  }
  function discover(piece, action, value) {
    const key = typeof piece === 'string' ? piece : piece?.key;
    const token = storageKey(key,action);
    if (value !== 1 || !validKeys.has(token) || seen.has(token)) return false;
    seen.add(token);
    if (persistent) {
      // A separate key per observation keeps simultaneous visits from overwriting one another.
      try { storage.setItem(token, '1'); }
      catch { persistent = false; }
    }
    const state = getState();
    const trace = state.traces.find(item => item.key === key);
    onChange(state, trace.found ? trace : null);
    return trace.found;
  }
  function onStorage(event) {
    if (event.storageArea && event.storageArea !== storage) return;
    if (event.key === null || (validKeys.has(event.key) && event.newValue !== '1')) {
      if (event.key === null) seen.clear(); else seen.delete(event.key);
      readStored();
    } else {
      if (!validKeys.has(event.key) || seen.has(event.key)) return;
      seen.add(event.key);
    }
    onChange(getState(), null);
  }
  events?.addEventListener('storage', onStorage);
  return {discover, getState, render:() => markup(getState()), dispose:() => events?.removeEventListener('storage', onStorage)};
}
