// Recette au clavier dans Chrome, sur le serveur statique du musée.
// Installer Playwright ou le rendre disponible dans NODE_PATH avant l'exécution.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const base = process.env.MUSEUM_URL || 'http://127.0.0.1:4176/';

// Le test n'affecte pas le profil Chrome personnel du visiteur.
const scratch = fs.mkdtempSync(path.resolve(__dirname, '../.recette-visite-'));
process.env.TMPDIR = scratch;

async function tabTo(page, selector) {
  const target = page.locator(selector).first();
  await target.waitFor({state:'visible'});
  for (let i=0; i<85; i++) {
    if (await target.evaluate(el => el === document.activeElement)) return;
    await page.keyboard.press('Tab');
  }
  throw Error('Commande inaccessible par tabulation : ' + selector);
}
async function activate(page, selector) {
  await tabTo(page, selector);
  await page.keyboard.press('Enter');
}
async function at(page, id) { await page.waitForFunction(id => location.hash === '#' + id, id); }
async function openStation(page, id) {
  await activate(page, '#cartel .room-listing a[href="#' + id + '"]');
  await at(page, id);
}
async function checkWebGL(page) {
  await page.waitForFunction(() => !!document.querySelector('#page-title') && document.querySelectorAll('#room-list small').length === 4);
  await page.waitForFunction(() => document.querySelector('#world').width > 320 && !document.body.classList.contains('text-mode'));
}
async function tick(page, key, phrase) {
  await activate(page, '[data-action="' + key + '"]');
  assert.match(await page.locator('[data-legend="' + key + '"]').innerText(), phrase);
}
async function slider(page, key, phrase) {
  const selector='input[data-action="' + key + '"]';
  await tabTo(page, selector);
  await page.keyboard.press('ArrowRight');
  assert.match(await page.locator('[data-legend="' + key + '"]').innerText(), phrase);
}
async function backToWing(page, room) {
  await activate(page, '#cartel .object-back[href="#' + room + '"]'); await at(page,room);
}
async function keyboardVisit(page) {
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto(base, {waitUntil:'networkidle'}); await checkWebGL(page);
  await activate(page, '[data-dialog="wings"]');
  await activate(page, '#dialog a[href="#energy"]'); await at(page,'energy');
  assert.equal(await page.locator('#skip-wrap').isHidden(),true);
  await openStation(page,'hornsea');
  await tick(page,'crank',/trois pales/); await tick(page,'crank',/trois pales/);
  await tick(page,'flap',/câble sous-marin/);
  await tabTo(page,'#world');
  const canvas=page.locator('#world');
  const before=await canvas.screenshot();
  await page.keyboard.down('d'); await page.waitForTimeout(650); await page.keyboard.up('d');
  assert.equal(before.equals(await canvas.screenshot()),false,'Le déplacement latéral doit changer le cadrage.');
  await backToWing(page,'energy');
  await openStation(page,'paris'); await tick(page,'page',/12 décembre 2015/); await backToWing(page,'energy');
  await openStation(page,'solar'); await slider(page,'cloud',/batterie prend le relais/);
  assert.match(await page.locator('.catalog-code').innerText(),/Fiction prospective/i);
  await activate(page,'#room-list a[href="#health"]'); await at(page,'health');
  await openStation(page,'polio');
  assert.equal(await page.locator('[data-action="book"]').isDisabled(),true);
  await tick(page,'lid',/carnet/); await tick(page,'book',/47 États/); await backToWing(page,'health');
  await openStation(page,'malaria');
  for(const name of [/Ghana/,/Kenya/,/Malawi/]) await slider(page,'drawer',name);
  await backToWing(page,'health');
  await openStation(page,'clinic'); await tick(page,'awning',/ombre/);
  await slider(page,'stop',/école/i); await slider(page,'stop',/place/);
  await activate(page,'#room-list a[href="#reserve"]'); await at(page,'reserve');
  assert.match(await page.locator('#inventory-panel').innerText(),/Rejouer le doublon/i);
  await activate(page,'#room-list a[href="#hall"]'); await at(page,'hall');
  console.log('OK · visite libre au clavier, six pièces, quatre espaces, pas de côté et mouvement réduit');
}
async function guidedVisit(page) {
  await activate(page,'[data-guide="start"]');
  for(const [index,id] of ['hornsea','counter','polio','clinic'].entries()) {
    await at(page,id);
    assert.match(await page.locator('.guide-status').innerText(),new RegExp((index+1)+' / 4'));
    await activate(page,'[data-guide="next"]');
  }
  await at(page,'hall');
  console.log('OK · visite guidée entre les deux ailes et retour au hall');
}
async function lossOfContext(page) {
  await page.locator('#world').evaluate(canvas=>{
    const extension=canvas.getContext('webgl2').getExtension('WEBGL_lose_context');
    if(!extension)throw Error('Extension WEBGL_lose_context indisponible');
    extension.loseContext();
  });
  await page.locator('.text-mode .fallback-note').waitFor({state:'visible'});
  await activate(page,'#room-list a[href="#health"]'); await openStation(page,'clinic');
  await slider(page,'stop',/place/); // Le dernier cran précédemment retenu reste lisible.
  await activate(page,'#mode-toggle'); await checkWebGL(page);
  assert.equal(await page.locator('#view-mode').textContent(),'Visite 3D');
  console.log('OK · perte réelle du contexte WebGL, continuité de la visite et réinitialisation 3D');
}
async function withoutWebGL(context) {
  const page=await context.newPage();
  await page.addInitScript(()=>{
    const original=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(type,...args){
      if(type==='webgl2'||type==='webgl'||type==='experimental-webgl')return null;
      return original.call(this,type,...args);
    };
  });
  try {
    await page.goto(base+'#solar',{waitUntil:'networkidle'});
    await page.locator('.text-mode .fallback-note').waitFor({state:'visible'});
    assert.match(await page.locator('#text-view').innerText(),/Fiction prospective · 2041/i);
    await slider(page,'cloud',/batterie prend le relais/);
    await activate(page,'#cartel a[href="#reserve"]');await at(page,'reserve');
    assert.match(await page.locator('#inventory-panel').innerText(),/Rejouer le doublon/i);
    console.log('OK · démarrage sans WebGL, fiche prospective, mécanisme et accès à la réserve');
  } finally {await page.close();}
}
(async()=>{
 let browser;
 try {
   browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true,
     args:['--use-angle=swiftshader','--enable-unsafe-swiftshader'],downloadsPath:scratch});
   const context=await browser.newContext({viewport:{width:1080,height:840},reducedMotion:'reduce'});
   const page=await context.newPage();const issues=[]; page.on('pageerror',e=>issues.push(e.message));
   await keyboardVisit(page);await guidedVisit(page);await lossOfContext(page);await page.close();
   await withoutWebGL(context);assert.deepEqual(issues,[]);await context.close();
 } finally {try {await browser?.close();} finally {fs.rmSync(scratch,{recursive:true,force:true});}}
})().catch(err=>{console.error(err);process.exitCode=1;});
