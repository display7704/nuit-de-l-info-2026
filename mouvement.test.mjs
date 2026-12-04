import test from 'node:test';
import assert from 'node:assert/strict';
import { CurvePath, LineCurve3, Vector3 } from './vendor/three.module.js';
import { approachVelocity, planWalk } from './mouvement.mjs';

const wrapped = angle => Math.atan2(Math.sin(angle),Math.cos(angle));

test('le retour dans le hall traverse la coupure de cap sans retournement brusque', () => {
  const path = new CurvePath();
  const start = new Vector3(0,1.7,-8), end = new Vector3(-.2,1.7,5);
  path.add(new LineCurve3(start,end));
  const startYaw = Math.PI-.15, endYaw = -Math.PI+.24;
  const walk = planWalk(path,startYaw,.12,endYaw,-.18);
  for (const frequency of [30,60,120]) {
    const eye = start.clone(), previousEye = start.clone();
    let previousYaw = startYaw;
    for (let frame=1; frame<=Math.ceil(walk.duration*frequency); frame++) {
      const current = walk.sample(frame/frequency,eye);
      assert.ok(Math.abs(current.yaw-previousYaw)*frequency <= 1.851);
      assert.ok(eye.distanceTo(previousEye)*frequency <= 4.201);
      previousYaw = current.yaw;
      previousEye.copy(eye);
    }
    assert.ok(eye.distanceTo(end)<1e-8);
    assert.ok(Math.abs(wrapped(previousYaw-endYaw))<1e-8);
  }
});

test('la visite peut orienter le regard sur place', () => {
  const eye = new Vector3(2,1.7,3), start = eye.clone();
  const walk = planWalk(null,0,.2,Math.PI,-.4);
  const mid = walk.sample(walk.duration/2,eye);
  assert.ok(mid.yaw>0 && mid.yaw<Math.PI);
  const final = walk.sample(walk.duration,eye);
  assert.equal(eye.distanceTo(start),0);
  assert.ok(Math.abs(final.yaw-Math.PI)<1e-8);
  assert.ok(Math.abs(final.pitch+.4)<1e-8);
});

test('le clavier conserve la même distance à 30, 60 et 120 images par seconde', () => {
  function travel(frequency) {
    let velocity = 0, distance = 0;
    for (let i=0; i<1.6*frequency; i++) {
      const next = approachVelocity(velocity,i<frequency?3:0,1/frequency);
      if (i===0) assert.ok(next.distance>0 && next.distance<3/frequency);
      velocity = next.velocity;
      distance += next.distance;
    }
    assert.equal(velocity,0);
    return distance;
  }
  const at30 = travel(30);
  assert.ok(Math.abs(at30-travel(60))<.001);
  assert.ok(Math.abs(at30-travel(120))<.001);
});
