const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname,'..');
const base = process.env.MUSEUM_URL || 'http://127.0.0.1:4176/';
const outcomes = [
  {choice:'corrected',reason:'Les deux fiches renvoient à la même pièce et à la même source.',retained:3},
  {choice:'pending',reason:'Je conserve les deux fiches pour comparer leurs notices avant classement.',retained:4}
];

async function reachByTab(page, selector) {
  const target = page.locator(selector).first();
  await target.waitFor({state:'visible'});
  for (let steps=0;steps<100;steps++) {
    if (await target.evaluate(el=>el===document.activeElement)) return;
    await page.keyboard.press('Tab');
  }
  throw Error('Commande inaccessible par tabulation : '+selector);
}

async function visit(browser,mobile) {
  const context = await browser.newContext({
    viewport: mobile ? {width:375,height:812} : {width:1440,height:940},
    isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1,reducedMotion:'reduce'
  });
  const page = await context.newPage();
  const issues = [];
  page.on('pageerror',err=>issues.push(err.message));
  page.setDefaultTimeout(16000);
  const act = async selector=>{
    if (mobile) await page.locator(selector).first().tap();
    else {await reachByTab(page,selector); await page.keyboard.press('Enter');}
  };
  try {
    await page.goto(base,{waitUntil:'networkidle'});
    await act('#room-list a[href="#energy"]');
    assert.equal(await page.locator('.energy-counter strong').innerText(),'3');
    await act('.energy-counter a');
    for (const [i,outcome] of outcomes.entries()) {
      await act('[data-dd="replay"]');
      const ids = await page.locator('.dd-card code').allTextContents();
      assert.deepEqual(ids,['EC-PARIS','EC-HORNSEA','EC-SOLAIRE','EC-HORNSEA']);
      assert.deepEqual(await page.locator('.dd-table-wrap tbody th code').allTextContents(),ids);
      assert.equal(await page.locator('.dd-match').count(),2);
      assert.equal(await page.locator('.dd-phase').textContent(),'Simulation');
      assert.match(await page.locator('.dd-figures').innerText(),/4\s*entrées[\s\S]*3\s*réussites/i);
      if (i===0) {
        if (mobile) {
          const fits=await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth);
          assert.equal(fits,true,'Débordement sur écran étroit');
          await page.locator('.dd-rail-title').scrollIntoViewIfNeeded();
          await page.screenshot({path:path.join(root,'captures/mobile-enquete.png')});
        } else {
          await page.evaluate(()=>{
            window.scrollTo(0,0);
            return new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
          });
          await page.screenshot({path:path.join(root,'captures/reserve-inventaire.png')});
        }
      }
      if (mobile) {
        await page.locator('[name=decision][value='+outcome.choice+']').tap();
        await page.locator('textarea[name=reason]').tap();
      } else {
        await reachByTab(page,'[name=decision][value=corrected]');
        if (outcome.choice==='pending') await page.keyboard.press('ArrowRight');
        else await page.keyboard.press('Space');
        await reachByTab(page,'textarea[name=reason]');
      }
      // The focused textarea receives the same text event as a device keyboard.
      await page.keyboard.insertText(outcome.reason);
      await act('.dd-form button[type=submit]');
      // A repeated Enter must leave a single decision for this replay.
      await page.keyboard.press('Enter');
      assert.match(await page.locator('[data-result-heading]').innerText(),new RegExp(outcome.retained+' réussites','i'));
      assert.equal(await page.locator('.dd-card').count(),outcome.retained);
      assert.equal(await page.locator('.dd-records li').count(),i+1);
      assert.equal(await page.locator('.dd-bin').count(),outcome.choice==='corrected'?1:0);
    }
    await page.reload({waitUntil:'networkidle'});
    await act('.dd-register summary');
    const records=page.locator('.dd-records li');
    assert.equal(await records.count(),2);
    for(const outcome of outcomes) {
      const row=records.filter({hasText:outcome.reason});
      assert.equal(await row.count(),1);
      assert.deepEqual(await row.locator('dd').allTextContents(),['EC-HORNSEA','4','3',String(outcome.retained)]);
      assert.ok(await row.locator('time').getAttribute('datetime'));
    }
    await act('[data-dd=return]');
    assert.equal(new URL(page.url()).hash,'#counter');
    assert.equal(await page.locator('.energy-counter strong').innerText(),'3');
    assert.deepEqual(issues,[]);
    console.log('OK · '+(mobile?'Écran tactile émulé 375 × 812':'Clavier ordinateur')+' · correction puis report, rail et table, deux motifs persistants, compteur 3.');
  } finally {await context.close();}
}
(async()=>{
  const scratch=await fs.mkdtemp(path.join(root,'.recette-inventaire-'));
  process.env.TMPDIR=scratch;
  let browser;
  try {
    browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true,
      args:['--use-angle=swiftshader','--enable-unsafe-swiftshader'],downloadsPath:scratch});
    await visit(browser,true); await visit(browser,false);
  } finally {try {await browser?.close();} finally {await fs.rm(scratch,{recursive:true,force:true});}}
})().catch(err=>{console.error(err);process.exitCode=1;});
