const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const base = process.env.MUSEUM_URL || 'http://127.0.0.1:4176/';
const captures = path.join(root, 'captures');
const button = (page, selector) => page.locator(selector + ':visible').first();

async function shot(page, name) {
  if (process.env.MUSEUM_SKIP_CAPTURES) return;
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await page.screenshot({path: path.join(captures, name + '.png')});
}

async function room(page, id) {
  await page.waitForFunction(key => location.hash === '#' + key, id);
  await page.locator('#dialog').waitFor({state:'hidden'});
}

async function openNotebook(page) {
  await button(page, '[data-dialog="notebook"]').click();
  await page.locator('#dialog .notebook').waitFor();
}

async function examine(page, key) {
  await openNotebook(page);
  await page.locator('#dialog .notebook-entry a[href="#' + key + '"]').click();
  await room(page,key);
}

async function interact(page, name) {
  const target = page.locator('#cartel [data-action="' + name + '"]');
  if (await target.getAttribute('type') === 'range') await target.press('End');
  else await target.click();
}

async function checkRecordings(page) {
  return page.evaluate(async () => {
    const { recordings } = await import(new URL('./audio-reperes.mjs', document.baseURI));
    const { tracks } = await import(new URL('./audio-textes.mjs', document.baseURI));
    const decoder = new OfflineAudioContext(1, 1, 22050);
    const results = [];
    for (const [id, lines] of Object.entries(tracks)) {
      const file = await fetch(new URL('./assets/audio/' + id + '.mp3', document.baseURI));
      if (!file.ok) throw new Error(id + ' HTTP ' + file.status);
      const buffer = await decoder.decodeAudioData(await file.arrayBuffer());
      const starts = recordings[id].starts;
      if (lines.length !== starts.length || Math.abs(buffer.duration - recordings[id].seconds) > 0.2) throw new Error('Repères de piste : ' + id);
      const values = buffer.getChannelData(0);
      for (let i = 0; i < starts.length; i++) {
        const begin = Math.round(starts[i] * buffer.sampleRate);
        const end = Math.floor((starts[i + 1] ?? buffer.duration) * buffer.sampleRate);
        let energy = 0;
        for (let j = begin; j < end; j++) energy += values[j] ** 2;
        if (!(Math.sqrt(energy / (end - begin)) > 0.01)) throw new Error('Paragraphe silencieux : ' + id);
      }
      results.push(id);
    }
    return results;
  });
}

async function desktop(browser) {
  const context = await browser.newContext({viewport:{width:1440,height:1000},reducedMotion:'reduce'});
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  page.on('console', message => { if (message.text().includes('Visite textuelle activée')) console.error(message.text()); });
  const requests = [];
  page.on('request', request => { if (request.url().endsWith('.mp3')) requests.push(request.url()); });
  page.setDefaultTimeout(15000);
  try {
    await page.goto(base,{waitUntil:'networkidle'});
    await page.waitForFunction(() => /Visite 3D/i.test(document.querySelector('#view-mode').textContent) && document.querySelector('#world').width > 400, undefined, {polling:100,timeout:45000});

    const player = page.locator('#audio-guide');
    await page.locator('#audio-toggle').click();
    assert.match(await player.locator('h2').innerText(), /hall/i);
    assert.deepEqual(requests, [], 'L’ouverture du panneau seule doit rester silencieuse.');
    await player.locator('[data-playback]').click();
    await page.waitForFunction(() => document.querySelector('#audio-guide audio').currentTime > 0.15);
    assert.ok(requests.some(url => url.endsWith('/assets/audio/hall.mp3')));
    assert.match(await player.locator('.reading').innerText(),/banc/);
    await player.locator('[data-playback]').click();
    assert.ok(await player.locator('audio').evaluate(audio => audio.paused && audio.currentTime > 0));
    assert.equal(await player.locator('[data-playback]').innerText(), 'Reprendre');
    await player.locator('[data-playback]').click();
    await page.evaluate(async () => {
      const { recordings } = await import(new URL('./audio-reperes.mjs', document.baseURI));
      document.querySelector('#audio-guide audio').currentTime = recordings.hall.starts[1] + 0.2;
    });
    await page.waitForFunction(() => document.querySelector('#audio-guide .reading')?.textContent.includes('malle'));

    await button(page, '[data-dialog="plan"]').click();
    const modal = page.locator('#dialog');
    await modal.locator('.fp-drawing').waitFor();
    assert.ok(await player.locator('audio').evaluate(audio => audio.paused));
    assert.equal(await modal.locator('svg [data-fp-piece]').count(),7);
    await shot(page,'plan-interactif');
    await modal.locator('svg [data-fp-piece="hornsea"] .fp-tag').click();
    await room(page,'hornsea');
    assert.ok(await player.locator('audio').evaluate(audio => audio.paused && !audio.hasAttribute('src')));
    assert.match(await page.locator('#map-compact [data-fp-status]').innerText(),/Énergie/);
    const marker = page.locator('#map-compact .fp-visitor');
    const before = await marker.getAttribute('transform');
    await page.locator('#walk-toggle').click();
    await page.locator('[data-move="lookLeft"]').click();
    await page.waitForFunction(old => document.querySelector('#map-compact .fp-visitor').getAttribute('transform') !== old,before);
    await page.locator('#walk-toggle').click();
    await page.locator('#audio-toggle').click();
    assert.match(await player.locator('h2').innerText(),/Hornsea/);
    await player.locator('[data-playback]').click();
    await page.waitForFunction(() => document.querySelector('#audio-guide audio').currentTime > 0.15);
    assert.match(await player.locator('.reading').innerText(),/moyeu/);
    await player.locator('[data-close-audio]').click();
    assert.equal(await page.locator('#audio-toggle').getAttribute('aria-expanded'),'false');
    assert.ok(await player.locator('audio').evaluate(audio => audio.paused));
    assert.equal((await checkRecordings(page)).length, 11);
    console.log('OK · Onze MP3 décodés et audibles dans chaque paragraphe. Lecture du hall et de Hornsea, pause, reprise, synchronisation et interruption à la navigation.');

    await openNotebook(page);
    assert.equal(await modal.locator('.notebook-entry[data-found="true"]').count(),0);
    await modal.locator('a[href="#hornsea"]').click();
    await interact(page,'crank');
    await openNotebook(page);
    assert.equal(await modal.locator('.notebook-entry[data-found="true"]').count(),0);
    await modal.locator('a[href="#hornsea"]').click();
    await interact(page,'flap');

    await examine(page,'paris');
    await page.locator('#cartel [data-document="cop21"]').click();
    const sheet = modal.locator('.archive-sheet');
    const photo = sheet.locator('img');
    await photo.evaluate(image => image.decode());
    assert.match(await sheet.locator('h2').innerText(), /COP21/);
    assert.ok(await photo.evaluate(image => image.naturalWidth > 100 && image.alt.length > 10));
    assert.match(await sheet.locator('figcaption').innerText(), /Arnaud Bouissou.*CC0/i);
    assert.ok(await modal.evaluate(el=>el.clientWidth>=el.scrollWidth),'La photographie doit tenir dans le dossier.');
    await shot(page,'photo-cop21');
    const browse = modal.locator('.archive-browse');
    await browse.getByRole('button',{name:'Suivante'}).click();
    assert.match(await sheet.locator('h2').innerText(),/mer/);
    await browse.getByRole('button',{name:'Précédente'}).click();
    assert.match(await sheet.locator('h2').innerText(),/COP21/);
    await sheet.locator('a[href="#paris"]').click();
    await room(page,'paris');
    await interact(page,'page');
    console.log('OK · Dossier photographique depuis le pupitre, fichier local, crédit, licence, navigation entre photographies et retour à Paris.');

    await page.locator('#mode-toggle').click();
    await page.locator('body.text-mode').waitFor();
    for (const [piece,actions] of [
      ['solar',['cloud']], ['polio',['lid','book']], ['malaria',['drawer']], ['clinic',['awning','stop']]
    ]) {
      await examine(page,piece);
      for (const action of actions) await interact(page,action);
    }
    await page.reload({waitUntil:'networkidle'});
    await openNotebook(page);
    assert.equal(await modal.locator('.notebook-entry[data-found="true"]').count(),6);
    assert.match(await modal.locator('.notebook-cover').innerText(), /six traces sont réunies/i);
    assert.equal(await modal.locator('.notebook-fiction').count(),2);
    await shot(page,'carnet');
    console.log('OK · Six traces persistantes partagées entre 3D et mode texte, aucun déblocage à la simple arrivée, bilan et deux fictions identifiées.');
    assert.deepEqual(errors,[]);
  } catch (error) {
    console.error('État de la visite', await page.locator('#view-mode').textContent(), await page.locator('#world').evaluate(c => c.width), errors);
    throw error;
  } finally { await context.close(); }
}

async function mobile(browser) {
  const context = await browser.newContext({viewport:{width:375,height:812},isMobile:true,hasTouch:true,deviceScaleFactor:1,reducedMotion:'reduce'});
  await context.addInitScript(()=>{
    Object.defineProperty(window,'speechSynthesis',{configurable:true,value:undefined});
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror',err=>errors.push(err.message));
  try {
    await page.goto(base,{waitUntil:'networkidle'});
    await button(page, '[data-dialog="plan"]').waitFor({state:'attached'});
    await shot(page,'accueil-mobile');
    await button(page, '[data-dialog="plan"]').tap();
    const modal = page.locator('#dialog');
    await modal.locator('[data-fp-index="solar"]').tap();
    await room(page,'solar');
    await page.locator('#mode-toggle').tap();
    await page.locator('#audio-toggle').tap();
    const player=page.locator('#audio-guide');
    assert.match(await player.locator('ol').innerText(),/fiction prospective/i);
    await page.route('**/assets/audio/solar.mp3', route => route.fulfill({status:503,body:'Indisponible'}), {times:1});
    await player.locator('[data-playback]').tap();
    await player.getByRole('button', {name:'Réessayer'}).waitFor();
    assert.match(await player.locator('[data-voice-status]').innerText(), /transcription/);
    await player.locator('[data-playback]').tap();
    await page.waitForFunction(() => document.querySelector('#audio-guide audio').currentTime > 0.15);
    assert.match(await player.locator('.reading').innerText(), /fiction prospective/);
    await player.locator('[data-close-audio]').tap();

    await button(page, '[data-dialog="notebook"]').tap();
    assert.equal(await modal.locator('.notebook-entry').count(),6);
    assert.ok(await modal.evaluate(el=>el.clientWidth>=el.scrollWidth));
    assert.ok(await page.evaluate(()=>document.documentElement.clientWidth>=document.documentElement.scrollWidth));
    await modal.locator('a[href="#paris"]').tap();
    await room(page,'paris');
    await page.locator('#cartel [data-document="cop21"]').tap();
    assert.ok(await modal.evaluate(el=>el.clientWidth>=el.scrollWidth));
    await modal.getByRole('button',{name:'Suivante'}).tap();
    assert.match(await modal.locator('.archive-sheet h2').innerText(),/mer/);
    assert.deepEqual(errors,[]);
    console.log('OK · Écran tactile émulé 375 × 812, plan, carnet et dossiers en mode texte, lecture MP3 et transcription sur appareil sans synthèse vocale.');
  } finally { await context.close(); }
}

(async()=>{
  const scratch = await fs.mkdtemp(path.join(root,'.recette-enrichissements-'));
  process.env.TMPDIR=scratch;
  let browser;
  try {
    const options={headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader'],downloadsPath:scratch};
    if (process.env.CHROME_PATH) options.executablePath=process.env.CHROME_PATH;
    else options.channel=process.env.CHROME_CHANNEL || 'chrome';
    await fs.mkdir(captures,{recursive:true});
    browser=await chromium.launch(options);
    await desktop(browser);
    await mobile(browser);
  } finally {try {await browser?.close();} finally {await fs.rm(scratch,{recursive:true,force:true});}}
})().catch(err=>{console.error(err);process.exitCode=1;});
