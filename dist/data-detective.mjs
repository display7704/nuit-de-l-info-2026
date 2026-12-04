const DUPLICATE = 'EC-HORNSEA'
const REGISTER_KEY = 'ndi2026.musee.inventaire.v1.'
const sessionDecisions = new Map()
const choiceLabels = {
  corrected: 'Appliquer la correction',
  pending: 'Laisser à vérifier'
}

export function countEntries(entries) {
  return entries.length
}

export function deduplicate(entries) {
  const seen = new Set()
  return entries.filter(entry => {
    if (seen.has(entry.id)) return false
    seen.add(entry.id)
    return true
  })
}

function snapshot(collection, entries, phase, runId = null) {
  const unique = deduplicate(entries)
  const kept = new Set(unique)
  const corrected = phase === 'corrected'
  const rail = corrected ? unique : entries
  return {
    phase, runId, entries, rail,
    bin: corrected ? entries.filter(entry => !kept.has(entry)) : [],
    catalogueCount: countEntries(deduplicate(collection)),
    duplicateId: DUPLICATE,
    before: countEntries(entries),
    estimated: countEntries(unique),
    retained: phase === 'simulation' ? null : countEntries(rail)
  }
}

export function catalogueState(collection) {
  return snapshot(collection, collection.map(entry => ({ ...entry })), 'catalogue')
}

function newRunId() {
  return globalThis.crypto?.randomUUID?.() ??
    Date.now().toString(36) + '-' + Math.random().toString(36).slice(2)
}

export function replayDuplicate(collection, runId = newRunId()) {
  const entries = collection.map(entry => ({ ...entry }))
  const original = entries.find(entry => entry.id === DUPLICATE)
  if (!original) throw new Error('La fiche EC-HORNSEA manque au catalogue Énergie.')
  entries.push({ ...original })
  return snapshot(collection, entries, 'simulation', runId)
}

export function decide(collection, state, choice, reason, date = new Date()) {
  const motif = typeof reason === 'string' ? reason.trim() : ''
  if (state.phase !== 'simulation' || !Object.hasOwn(choiceLabels, choice) || !motif) return null
  const next = snapshot(collection, state.entries, choice, state.runId)
  return {
    state: next,
    record: {
      runId: state.runId,
      date: date.toISOString(),
      choice, reason: motif, id: state.duplicateId,
      before: next.before, estimated: next.estimated, retained: next.retained
    }
  }
}

function validRecord(record) {
  return record && Object.hasOwn(choiceLabels, record.choice)
    && typeof record.runId === 'string' && typeof record.reason === 'string'
    && typeof record.id === 'string' && Number.isFinite(Date.parse(record.date))
    && [record.before, record.estimated, record.retained].every(Number.isInteger)
}

export function readRegister(storage, memory = sessionDecisions) {
  const records = new Map(memory)
  try {
    for (let i = 0; i < (storage?.length ?? 0); i++) {
      const key = storage.key(i)
      if (!key?.startsWith(REGISTER_KEY)) continue
      try {
        const record = JSON.parse(storage.getItem(key))
        if (validRecord(record)) records.set(record.runId, record)
      } catch {
        // Une fiche illisible ne bloque pas la consultation des autres décisions.
      }
    }
  } catch {
    // Une navigation privée peut désactiver le stockage local.
  }
  return [...records.values()].sort((a, b) => b.date.localeCompare(a.date))
}

export function saveDecision(storage, record, memory = sessionDecisions) {
  if (!validRecord(record)) throw new TypeError('Décision incomplète.')
  const key = REGISTER_KEY + record.runId
  const first = memory.get(record.runId) ?? record
  try {
    if (storage) {
      const previous = storage.getItem(key)
      if (previous !== null) {
        const existing = JSON.parse(previous)
        if (validRecord(existing)) {
          memory.set(record.runId, existing)
          return true
        }
      }
      storage.setItem(key, JSON.stringify(first))
      memory.set(record.runId, first)
      return true
    }
  } catch {
    // La décision reste consultable dans le registre de la session en cours.
  }
  memory.set(record.runId, first)
  return false
}

const htmlEntities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => htmlEntities[char])
const plural = (value, one, many) => value + ' ' + (value === 1 ? one : many)

function source(entry) {
  if (entry.fiction) return '<span>Fiction prospective' + (entry.date ? ' · ' + escape(entry.date) : '') + '</span>'
  try {
    const url = new URL(entry.sourceUrl)
    if (['https:', 'http:'].includes(url.protocol)) {
      return '<a rel="noopener noreferrer" target="_blank" href="' + escape(url.href) + '">'
        + escape(entry.sourceLabel || 'Source documentaire') + '<span aria-hidden="true"> ↗</span></a>'
    }
  } catch {
    // Une pièce peut n’être documentée que par son cartel.
  }
  return escape(entry.sourceLabel || 'Cartel du musée')
}

function sourceRows(state) {
  return state.entries.map((entry, index) => {
    const duplicate = state.phase !== 'catalogue' && entry.id === state.duplicateId
    const inBin = state.bin.includes(entry)
    return `<tr>
      <td>${String(index + 1).padStart(2, '0')}</td>
      <th scope="row"><code>${escape(entry.id)}</code>${duplicate ? '<small class="dd-table-tag">Doublon</small>' : ''}</th>
      <td>${escape(entry.title)}${inBin ? '<small class="dd-table-tag">Versée au bac</small>' : ''}</td>
      <td>${source(entry)}</td>
    </tr>`
  }).join('')
}

function railCard(entry, index, state) {
  const duplicate = state.phase !== 'catalogue' && entry.id === state.duplicateId
  return `<li class="dd-card${duplicate ? ' dd-match' : ''}" style="--slot:${index}">
    <span class="dd-card-tab">${String(index + 1).padStart(2, '0')}</span>
    <code>${escape(entry.id)}</code>
    ${duplicate ? '<span class="dd-stamp">Doublon</span>' : '<span class="dd-card-title">' + escape(entry.title) + '</span>'}
  </li>`
}

function railMarkup(state) {
  const first = state.rail.findIndex(row => row.id === state.duplicateId)
  const last = state.rail.map(row => row.id).lastIndexOf(state.duplicateId)
  const showHook = last > first
  const lastPercent = (last + .5) / state.rail.length * 100
  const firstPercent = (first + .5) / state.rail.length * 100
  const hook = showHook ? `<div aria-hidden="true" class="dd-hook" style="left:${firstPercent}%;right:${100 - lastPercent}%"></div>` : ''
  return `<div class="dd-machine${showHook ? ' dd-linked' : ''}">
    ${hook}<ol class="dd-rail" aria-label="Fiches présentes sur le rail" style="--slots:${state.rail.length}">
    ${state.rail.map((entry, i) => railCard(entry, i, state)).join('')}</ol>
    <div class="dd-guide" aria-hidden="true"></div>
  </div>`
}

function figures(state) {
  return `<div class="dd-figures">
    <div><span>Avant contrôle</span><strong aria-label="${state.before} entrées">${state.before}<small>entrées</small></strong></div>
    <div><span>Estimation après correction</span><strong aria-label="${state.estimated} réussites">${state.estimated}<small>réussites</small></strong></div>
  </div>`
}

function decisionForm() {
  return `<form class="dd-form">
    <fieldset><legend>Décider du sort de la fiche</legend>
      <div class="dd-choices">
        <label><input required type="radio" name="decision" value="corrected"><span>Appliquer la correction</span></label>
        <label><input required type="radio" name="decision" value="pending"><span>Laisser à vérifier</span></label>
      </div>
    </fieldset>
    <label class="dd-motif"><span>Motif de la décision <small>(obligatoire)</small></span>
      <textarea required name="reason" rows="2" placeholder="Qu’est-ce qui motive votre choix ?"></textarea>
    </label>
    <button class="dd-primary" type="submit">Valider la décision <span aria-hidden="true">→</span></button>
  </form>`
}

const dateFormat = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })

function registerMarkup(records) {
  if (!records.length) return '<p class="dd-empty">Le registre attend sa première décision.</p>'
  return '<ol class="dd-records">' + records.map(row => `<li>
    <div class="dd-record-title"><strong>${escape(choiceLabels[row.choice])}</strong>
    <time datetime="${escape(row.date)}">${escape(dateFormat.format(new Date(row.date)))}</time></div>
    <p class="dd-reason">${escape(row.reason)}</p>
    <dl><div><dt>Identifiant</dt><dd><code>${escape(row.id)}</code></dd></div>
    <div><dt>Avant contrôle</dt><dd>${row.before}</dd></div>
    <div><dt>Estimation</dt><dd>${row.estimated}</dd></div>
    <div><dt>Retenu</dt><dd>${row.retained}</dd></div></dl>
  </li>`).join('') + '</ol>'
}

function getLocalStorage() {
  try { return window.localStorage } catch { return null }
}

export function mountDetective(container, { collection, onState, onReturn }) {
  const storage = getLocalStorage()
  let state = catalogueState(collection)
  let storageWarning = false
  let registerOpen = false
  let disposed = false

  function refreshRegister() {
    const records = readRegister(storage)
    container.querySelector('[data-register-body]').innerHTML = registerMarkup(records)
    container.querySelector('[data-register-count]').textContent = plural(records.length, 'décision', 'décisions')
  }

  function render(focus) {
    const simulation = state.phase !== 'catalogue'
    const finished = simulation && state.phase !== 'simulation'
    const notice = state.phase === 'corrected'
      ? 'La fiche supplémentaire a rejoint le bac des doublons.'
      : 'Le crochet garde les deux fiches ensemble sur le rail pour un nouvel examen.'
    container.innerHTML = `<section class="dd" aria-label="Contrôle du compteur Énergie">
      <header class="dd-header"><div><p class="dd-context">Réserve d’inventaire</p><h2>Table d’inventaire</h2></div>
      <button type="button" class="dd-return" data-dd="return"><span aria-hidden="true">←</span> Retour au compteur</button></header>
      <div class="dd-body">
        <p class="dd-rule">Une réussite par identifiant de catalogue<span aria-hidden="true">.</span></p>
        <p class="dd-count">Catalogue Énergie et climat <span aria-hidden="true">·</span> <strong>${plural(state.catalogueCount, 'réussite', 'réussites')}</strong></p>
        <div class="dd-rail-title"><h3 tabindex="-1" data-rail-heading>Rail des fiches</h3>
        <span class="dd-phase">${simulation ? 'Simulation' : 'Catalogue'}</span></div>
        ${railMarkup(state)}
        <p class="dd-caption">${state.phase === 'corrected' ? 'Le crochet a libéré la fiche supplémentaire.'
          : simulation ? 'Le crochet relie les deux fiches portant l’identifiant EC-HORNSEA.'
          : 'Le rail présente les fiches de l’aile Énergie et climat dans l’ordre du catalogue.'}</p>
        ${state.phase === 'corrected' ? '<div class="dd-bin"><strong>Bac des doublons</strong><span class="dd-filed"><code>' + escape(state.duplicateId) + '</code> · Doublon</span></div>' : ''}
        ${simulation ? figures(state) : ''}
        <details class="dd-details dd-sources"${simulation ? ' open' : ''}><summary>Fiches sources <span>${plural(state.entries.length, 'entrée', 'entrées')}</span></summary>
          <div class="dd-table-wrap" role="region" aria-label="Données des fiches sources" tabindex="0"><table>
          <caption class="dd-sr">Fiches de ${simulation ? 'la simulation' : 'la collection Énergie'}, dans l’ordre d’arrivée sur le rail</caption>
          <thead><tr><th scope="col">N°</th><th scope="col">Identifiant</th><th scope="col">Pièce</th><th scope="col">Source</th></tr></thead>
          <tbody>${sourceRows(state)}</tbody></table></div>
        </details>
        ${state.phase === 'simulation' ? decisionForm() : ''}
        ${finished ? `<div class="dd-result"><h3 data-result-heading tabindex="-1">Résultat retenu · ${plural(state.retained, 'réussite', 'réussites')}</h3>
        <p>${notice}</p></div>` : ''}
        ${state.phase !== 'simulation' ? '<button type="button" class="dd-primary dd-replay" data-dd="replay">Rejouer le doublon <span aria-hidden="true">↻</span></button>' : ''}
        <details class="dd-details dd-register"${registerOpen ? ' open' : ''}><summary>Registre des décisions <span data-register-count></span></summary>
        <div data-register-body></div></details>
        ${storageWarning ? '<p class="dd-warning" role="status">Le stockage de ce navigateur est indisponible. Le registre conserve cette décision pendant la visite en cours.</p>' : ''}
        <p class="dd-credit">Défi Data Detective de BGH Experts &amp; Conseils</p>
        <p class="dd-sr" role="status" aria-live="polite">${finished ? 'Décision enregistrée. Résultat retenu : ' + state.retained + '.' : ''}</p>
      </div></section>`
    refreshRegister()
    onState?.(state)
    if (focus) container.querySelector(focus)?.focus({ preventScroll: true })
  }

  function onClick(event) {
    const button = event.target.closest('button[data-dd]')
    if (!button || !container.contains(button)) return
    if (button.dataset.dd === 'return') onReturn?.()
    if (button.dataset.dd === 'replay') {
      registerOpen = container.querySelector('.dd-register').open
      state = replayDuplicate(collection)
      render('[data-rail-heading]')
      container.querySelector('[data-rail-heading]')?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
    }
  }
  function onInput(event) {
    if (event.target.name === 'reason') event.target.setCustomValidity('')
  }
  function onSubmit(event) {
    if (!event.target.matches('.dd-form')) return
    event.preventDefault()
    if (state.phase !== 'simulation') return
    const form = event.target
    const reason = form.elements.reason
    if (!reason.value.trim()) reason.setCustomValidity('Précisez le motif de votre décision.')
    if (!form.reportValidity()) return
    const result = decide(collection, state, form.elements.decision.value, reason.value)
    if (!result) return
    state = result.state
    storageWarning = !saveDecision(storage, result.record)
    registerOpen = true
    render('[data-result-heading]')
    container.querySelector('[data-result-heading]')?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
  }
  function onStorage(event) {
    if (event.key === null || event.key?.startsWith(REGISTER_KEY)) refreshRegister()
  }

  container.addEventListener('click', onClick)
  container.addEventListener('submit', onSubmit)
  container.addEventListener('input', onInput)
  window.addEventListener('storage', onStorage)
  render()
  return {
    refresh() { if (!disposed) refreshRegister() },
    dispose() {
      disposed = true
      container.removeEventListener('click', onClick)
      container.removeEventListener('submit', onSubmit)
      container.removeEventListener('input', onInput)
      window.removeEventListener('storage', onStorage)
      container.replaceChildren()
    }
  }
}
