const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const base = process.env.MUSEUM_URL || 'http://127.0.0.1:4176/';
const round = value => Math.round(value * 10) / 10;

function summarize(frames) {
  assert.ok(frames.length > 1, 'Plusieurs images du trajet sont nécessaires.');
  const intervals = [];
  let maximumTurn = 0;
  for (let index = 1; index < frames.length; index++) {
    const previous = frames[index - 1];
    const current = frames[index];
    const delta = current.yaw - previous.yaw;
    const turn = Math.atan2(Math.sin(delta), Math.cos(delta)) * 180 / Math.PI;
    maximumTurn = Math.max(maximumTurn, Math.abs(turn));
    if (current.time > previous.time) intervals.push(current.time - previous.time);
  }
  intervals.sort((a, b) => a - b);
  return {
    frames: frames.length,
    durationMs: round(frames.at(-1).time - frames[0].time),
    frameMedianMs: round(intervals[Math.floor(intervals.length / 2)]),
    frameP95Ms: round(intervals[Math.floor(0.95 * (intervals.length - 1))]),
    maximumTurnPerFrameDeg: round(maximumTurn),
    averageDrawCalls: round(frames.reduce((sum, frame) => sum + frame.calls, 0) / frames.length)
  };
}

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

async function waitForStep(page, origin, minimum) {
  await page.waitForFunction(({ origin, minimum }) => {
    const current = window.museumTestFrames.at(-1);
    return current && Math.hypot(current.x - origin.x, current.z - origin.z) > minimum;
  }, { origin, minimum }, { timeout: 10000 });
}

async function waitForRest(page) {
  await page.waitForFunction(() => {
    const frame = window.museumTestFrames.at(-1);
    return frame && performance.now() - frame.time > 400;
  }, null, { timeout: 10000 });
  return page.evaluate(() => window.museumTestFrames.at(-1));
}

async function measure(page, width, touch) {
  await page.goto(base, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.querySelector('#world').width > 300 && !document.body.classList.contains('text-mode'));
  // Read the camera used for each rendered frame, including frames between map updates.
  await page.evaluate(async () => {
    const three = await import(new URL('./vendor/three.module.js', document.baseURI));
    const frames = window.museumTestFrames = [];
    const gl = WebGL2RenderingContext.prototype;
    let calls = 0;
    document.querySelector('#walk-controls').addEventListener('pointerup', event => {
      window.museumRelease = { pose: frames.at(-1), pointer: event.pointerType, trusted: event.isTrusted };
    }, true);
    for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
      const draw = gl[name];
      gl[name] = function (...args) {
        calls++;
        return draw.apply(this, args);
      };
    }
    const before = three.Scene.prototype.onBeforeRender;
    const after = three.Scene.prototype.onAfterRender;
    three.Scene.prototype.onBeforeRender = function (renderer, scene, camera, ...args) {
      if (camera.isPerspectiveCamera) calls = 0;
      before.call(this, renderer, scene, camera, ...args);
    };
    three.Scene.prototype.onAfterRender = function (renderer, scene, camera, ...args) {
      after.call(this, renderer, scene, camera, ...args);
      if (camera.isPerspectiveCamera) {
        frames.push({ time: performance.now(), x: camera.position.x, z: camera.position.z, yaw: camera.rotation.y, calls });
      }
    };
  });

  async function route(selector) {
    await page.locator(selector).click();
    await page.locator('#skip-wrap').waitFor({ state: 'hidden', timeout: 90000 });
    return page.evaluate(() => window.museumTestFrames.splice(0));
  }
  const outward = await route('#room-list a[href="#energy"]');
  assert.ok(outward.at(-1).z < -2.72, 'La caméra doit entrer dans la salle Énergie.');
  const back = await route('#room-list a[href="#hall"]');
  assert.ok(back.at(-1).z > -2.72, 'La caméra doit revenir dans le hall.');
  const hornseaToHall = summarize(back);
  assert.ok(hornseaToHall.maximumTurnPerFrameDeg < 45, 'Le retour au hall doit tourner progressivement.');

  const start = back.at(-1);
  const right = page.locator('[data-move="right"]');
  await page.locator('#walk-toggle').click();
  if (touch) await right.tap();
  else await right.click();
  await waitForStep(page, start, 0.64);
  const afterStep = await waitForRest(page);
  const step = await page.evaluate(() => window.museumTestFrames.slice());
  const intermediate = step.filter(frame => distance(frame, start) > 0.01 && distance(frame, start) < 0.63).length;
  assert.ok(intermediate > 0, 'Un pas latéral doit comporter au moins une position intermédiaire.');
  assert.ok(Math.abs(distance(afterStep, start) - 0.7) < 0.015, 'Un appui bref doit produire un seul pas.');

  // Playwright's touchscreen.tap cannot hold a finger down. CDP produces trusted
  // browser touch events and the compatibility click that follows touchend.
  const box = await right.boundingBox();
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  const session = touch ? await page.context().newCDPSession(page) : null;
  if (touch) {
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  } else {
    await page.mouse.move(x, y);
    await page.mouse.down();
  }
  await waitForStep(page, afterStep, 1);
  if (touch) {
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await session.detach();
  } else {
    await page.mouse.up();
  }
  const released = await page.evaluate(() => window.museumRelease);
  assert.ok(released.trusted && released.pointer === (touch ? 'touch' : 'mouse'));
  const afterHold = await waitForRest(page);
  const brakeDistance = distance(released.pose, afterHold);
  assert.ok(brakeDistance < 0.55, `Le relâchement a ajouté ${brakeDistance.toFixed(2)} m.`);

  await right.press('Enter');
  await waitForStep(page, afterHold, 0.64);
  const afterEnter = await waitForRest(page);
  const keyboardDistance = distance(afterHold, afterEnter);
  assert.ok(Math.abs(keyboardDistance - 0.7) < 0.015, 'Entrée doit produire exactement un pas.');
  console.log(JSON.stringify({ width, hallToHornsea: summarize(outward), hornseaToHall,
    sideStepIntermediateFrames: intermediate, heldDistanceM: round(distance(afterStep, released.pose)),
    brakingDistanceM: round(brakeDistance), keyboardDistanceM: round(keyboardDistance) }));
}

(async () => {
  const temp = await fs.mkdtemp(path.join(root, '.mesure-mouvement-'));
  process.env.TMPDIR = temp;
  let browser;
  try {
    browser = await chromium.launch({
      channel: process.env.CHROME_CHANNEL || 'chrome', headless: true,
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'], downloadsPath: temp
    });
    for (const width of [1120, 390]) {
      const touch = width === 390;
      const page = await browser.newPage({ viewport: { width, height: 800 }, hasTouch: touch,
        reducedMotion: 'no-preference', deviceScaleFactor: 1 });
      await measure(page, width, touch);
      await page.close();
    }
  } finally {
    try {
      await browser?.close();
    } finally {
      await fs.rm(temp, { recursive: true, force: true });
    }
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
