import test from 'node:test'
import assert from 'node:assert/strict'
import { catalogueState, countEntries, decide, deduplicate, readRegister, replayDuplicate, saveDecision } from './data-detective.mjs'

const collection = Object.freeze([
  Object.freeze({ id: 'EC-PARIS', title: 'Accord de Paris' }),
  Object.freeze({ id: 'EC-HORNSEA', title: 'Hornsea 2' }),
  Object.freeze({ id: 'EC-SOLAIRE', title: 'La boucle solaire des Hauts', fiction: true })
])

function fakeStorage() {
  const values = new Map()
  return {
    get length() { return values.size },
    key(index) { return [...values.keys()][index] ?? null },
    getItem(key) { return values.get(key) ?? null },
    setItem(key, value) { values.set(key, value) }
  }
}

test('la copie arrive en bout de rail, séparée des données du catalogue', () => {
  const healthy = catalogueState(collection)
  assert.equal(healthy.phase, 'catalogue')
  assert.equal(healthy.catalogueCount, 3)
  const simulation = replayDuplicate(collection, 'test')
  assert.deepEqual(simulation.rail.map(row => row.id), ['EC-PARIS', 'EC-HORNSEA', 'EC-SOLAIRE', 'EC-HORNSEA'])
  assert.deepEqual(simulation.rail, simulation.entries)
  assert.notEqual(simulation.rail[1], collection[1])
  assert.notEqual(simulation.rail[1], simulation.rail[3])
  assert.equal(countEntries(simulation.rail), 4)
  assert.equal(countEntries(deduplicate(simulation.rail)), 3)
  assert.equal(simulation.retained, null)
  assert.deepEqual(collection.map(row => row.title), healthy.rail.map(row => row.title))
})

test('appliquer retire la copie, laisser à vérifier conserve chaque fiche', () => {
  const replay = replayDuplicate(collection, 'test')
  for (const [choice, retained] of [['corrected', 3], ['pending', 4]]) {
    const { state, record } = decide(collection, replay, choice, '  Relecture des identifiants.  ', new Date('2026-12-03T19:13:00Z'))
    assert.equal(state.phase, choice)
    assert.equal(state.catalogueCount, 3)
    assert.equal(state.rail.length, retained)
    assert.equal(state.entries.length, 4)
    assert.deepEqual(state.bin, choice === 'corrected' ? [state.entries[3]] : [])
    assert.deepEqual(record, {
      runId: 'test', date: '2026-12-03T19:13:00.000Z',
      choice, reason: 'Relecture des identifiants.', id: 'EC-HORNSEA',
      before: 4, estimated: 3, retained
    })
    assert.equal(decide(collection, state, choice, 'Double activation'), null)
    assert.equal(collection.length, 3)
  }
})

test('un motif et une décision explicite sont obligatoires pour les deux choix', () => {
  const state = replayDuplicate(collection, 'test')
  for (const choice of ['corrected', 'pending']) {
    assert.equal(decide(collection, state, choice, '   '), null)
    assert.equal(decide(collection, state, choice, null), null)
  }
  assert.equal(decide(collection, state, 'supprimer', 'vérification'), null)
  assert.equal(decide(collection, catalogueState(collection), 'corrected', 'vérification'), null)
})

test('deux rejeux gardent deux décisions après rechargement et une double validation écrit une seule entrée', () => {
  const storage = fakeStorage()
  const memory = new Map()
  const first = decide(collection, replayDuplicate(collection, 'a'), 'corrected', 'Même fiche documentaire.', new Date('2026-12-03T19:00:00Z'))
  const second = decide(collection, replayDuplicate(collection, 'b'), 'pending', 'Comparer les deux bordereaux.', new Date('2026-12-03T20:00:00Z'))
  assert.equal(saveDecision(storage, first.record, memory), true)
  saveDecision(storage, { ...first.record, reason: 'Double clic' }, memory)
  saveDecision(storage, second.record, memory)
  const afterReload = readRegister(storage, new Map()).reverse()
  assert.equal(storage.length, 2)
  assert.deepEqual(afterReload.map(row => row.retained), [3, 4])
  assert.deepEqual(afterReload.map(row => row.reason), ['Même fiche documentaire.', 'Comparer les deux bordereaux.'])
  assert.equal(catalogueState(collection).retained, 3)
  assert.equal(replayDuplicate(collection, 'c').entries.length, 4)
})

test('un stockage bloqué conserve le registre de la session et une fiche illisible est isolée', () => {
  const record = decide(collection, replayDuplicate(collection, 'a'), 'pending', 'Retrouver la source.').record
  const memory = new Map()
  const brokenStorage = { get length() { throw new Error('interdit') }, getItem() { throw new Error('interdit') } }
  assert.equal(saveDecision(brokenStorage, record, memory), false)
  assert.deepEqual(readRegister(brokenStorage, memory), [record])
  const storage = fakeStorage()
  storage.setItem('ndi2026.musee.inventaire.v1.invalide', 'invalide')
  storage.setItem('autre-application', 'autre donnée')
  saveDecision(storage, record, new Map())
  assert.deepEqual(readRegister(storage, new Map()), [record])
})

test('le calcul suit les données du catalogue fourni', () => {
  const extended = [...collection, { id: 'EC-EXTRA', title: 'Autre pièce' }]
  const state = replayDuplicate(extended)
  assert.equal(state.before, 5)
  assert.equal(state.estimated, 4)
  assert.deepEqual(deduplicate(state.entries).map(row => row.id), extended.map(row => row.id))
})
