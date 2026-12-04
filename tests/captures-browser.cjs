/* NODE_PATH can point to an existing Playwright installation. */
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('playwright');

async function main() {
  const root = path.resolve(__dirname,'..');
  const runtime = await fs.mkdtemp(path.join(root,'.capture-browser-'));
  const captures = path.join(root,'captures');
  await fs.mkdir(captures,{recursive:true});
  const options = {
    headless:true, viewport:{width:1440,height:940}, deviceScaleFactor:1,
    args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-first-run','--disable-background-networking'],
    env:{...process.env,TMPDIR:runtime}
  };
  if (process.env.CHROME_PATH) options.executablePath=process.env.CHROME_PATH;
  else options.channel=process.env.CHROME_CHANNEL || 'chrome';
  let context;
  try {
    context = await chromium.launchPersistentContext(path.join(runtime,'profile'),options);
    const page = await context.newPage();
    page.setDefaultTimeout(25000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(process.env.MUSEUM_URL || 'http://127.0.0.1:4176/',{waitUntil:'networkidle'});
    await page.bringToFront();
    await page.waitForFunction(()=>document.querySelector('#world').width > 400 && !document.body.classList.contains('text-mode'));
    const snap = async name => {
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      await page.screenshot({path:path.join(captures,name+'.png')});
    };
    await snap('hall');
    await page.getByRole('button',{name:'Choisir une aile'}).click();
    await page.getByRole('dialog').getByRole('link',{name:/Énergie et climat/}).click();
    await page.locator('#skip-wrap').waitFor({state:'hidden',timeout:60000});
    await page.locator('.room-listing a[href="#hornsea"]').click();
    await page.locator('#skip-wrap').waitFor({state:'hidden',timeout:60000});
    await page.getByRole('button',{name:'Tourner la manivelle'}).click();
    await page.getByRole('button',{name:'Soulever le volet'}).click();
    await page.locator('#world').focus();
    await snap('hornsea-face');
    await page.getByRole('button',{name:'Pas de côté',exact:true}).click();
    await page.locator('#skip-wrap').waitFor({state:'hidden',timeout:60000});
    await page.locator('#world').focus();
    await snap('hornsea-revers');
    const canvas = page.locator('#world');
    async function selectPhysicalSign(x,y,destination) {
      const box = await canvas.boundingBox();
      await canvas.click({position:{x:box.width*x,y:box.height*y}});
      await page.waitForURL('**/#'+destination);
      await page.locator('#skip-wrap').waitFor({state:'hidden',timeout:60000});
    }
    await selectPhysicalSign(.22,.20,'hall');
    await selectPhysicalSign(.355,.265,'energy');
    await page.locator('#cartel').getByRole('link',{name:'Vérifier ce résultat'}).click();
    await page.locator('#skip-wrap').waitFor({state:'hidden',timeout:60000});
    await page.locator('[data-dd="replay"]').click();
    await page.getByRole('button',{name:'Agrandir la visite'}).click();
    await page.locator('#viewer:fullscreen, #viewer.expanded').waitFor();
    await page.waitForTimeout(1000); // Cartes et crochet terminent leur course.
    await snap('rail-3d');
    assert.deepEqual(errors,[]);
    console.log('Hall, trajet guidé, rotor, volet, pas latéral, sélection des deux faces du portique et rail d’inventaire vérifiés.');
  } finally {
    await context?.close();
    await fs.rm(runtime,{recursive:true,force:true});
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
