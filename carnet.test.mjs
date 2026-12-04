import test from 'node:test';
import assert from 'node:assert/strict';
import { createNotebook } from './carnet.mjs';

function memoryStorage() {
  const values = new Map();
  return {getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value)};
}

test('la visite libre commence sans trace et les deux fictions sont signalées dès le premier indice', () => {
  const notebook = createNotebook({storage:memoryStorage()});
  assert.equal(notebook.getState().count, 0);
  assert.equal(notebook.getState().total, 6);
  assert.equal(notebook.discover('paris', 'visit', 1), false);
  assert.equal(notebook.discover('paris', 'page', 0), false);
  assert.equal(notebook.discover('malaria', 'drawer', 2/3), false);
  const html = notebook.render();
  assert.equal((html.match(/class="notebook-fiction">Fiction prospective/g) || []).length, 2);
  assert.equal((html.match(/<h4><a href="#/g) || []).length, 6);
});

test('la coupe de Hornsea demande les deux gestes, même effectués en ordre inverse et sur deux visites', () => {
  const storage = memoryStorage();
  const first = createNotebook({storage});
  assert.equal(first.discover('hornsea', 'flap', 1), false);
  assert.match(first.getState().traces.find(t => t.key === 'hornsea').hint, /manivelle/);
  assert.doesNotMatch(first.getState().traces.find(t => t.key === 'hornsea').hint, /volet/);
  first.dispose();
  const awarded = [];
  const second = createNotebook({storage,onChange: (state, trace) => awarded.push([state.count, trace?.key])});
  assert.equal(second.discover({key:'hornsea'}, 'crank', 1), true);
  assert.equal(second.discover('hornsea', 'crank', 1), false);
  assert.equal(second.discover('hornsea', 'flap', 0), false);
  assert.deepEqual(awarded, [[1,'hornsea']]);
  assert.match(second.render(), /câble sous-marin/);
});

test('les six découvertes donnent un bilan qui distingue les deux dates imaginées', () => {
  const storage = memoryStorage();
  const notebook = createNotebook({storage});
  const observations = [
    ['paris','page'], ['hornsea','crank'], ['hornsea','flap'], ['solar','cloud'],
    ['polio','lid'], ['polio','book'], ['malaria','drawer'], ['clinic','awning'], ['clinic','stop']
  ];
  for (const [piece, action] of observations) notebook.discover(piece,action,1);
  const restored = createNotebook({storage});
  assert.ok(restored.getState().complete);
  assert.deepEqual(restored.getState().traces.filter(t => t.fiction && t.found).map(t => t.date), ['2041','2043']);
  assert.match(restored.render(), /six traces sont réunies/);
  assert.match(restored.render(), /Ghana, Kenya, Malawi/);
  assert.match(restored.render(), /47 États de la Région africaine/);
});

test('les découvertes de deux onglets se cumulent pour une même pièce', () => {
  const storage = memoryStorage(), events = new EventTarget();
  const changes = [];
  const first = createNotebook({storage});
  const second = createNotebook({storage,events,onChange: state => changes.push(state.count)});
  const keys = [];
  const write = storage.setItem;
  storage.setItem = (key,value) => { keys.push(key); write(key,value); };
  first.discover('hornsea','crank',1);
  second.discover('hornsea','flap',1);
  const event = Object.assign(new Event('storage'), { key:keys[0], newValue:'1', storageArea:storage });
  events.dispatchEvent(event);
  assert.deepEqual(changes,[0,1]);
  assert.equal(createNotebook({storage}).getState().count,1);
  second.dispose();
  events.dispatchEvent(Object.assign(new Event('storage'), { key:null, newValue:null, storageArea:storage }));
  assert.deepEqual(changes,[0,1]);
});

test('le carnet reste accessible pendant la session si le stockage est bloqué ou plein', () => {
  for (const storage of [
    {getItem(){throw Error('bloqué');}},
    {getItem(){return null;},setItem(){throw Error('quota');}}
  ]) {
    const notebook = createNotebook({storage});
    assert.equal(notebook.discover('solar','cloud',1),true);
    assert.equal(notebook.getState().count,1);
    assert.equal(notebook.getState().persistent,false);
    assert.match(notebook.render(),/pendant cette visite/);
  }
});
