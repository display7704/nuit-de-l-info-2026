import * as T from './vendor/three.module.js';
import { buildArchitecture } from './scene-architecture.mjs';
import { createExhibit } from './exhibits.mjs';
import { approachVelocity, planWalk } from './mouvement.mjs';

const placements = {
  hornsea: {x:-5.72,z:-8.38,angle:.12,w:3.46,d:2.08},
  paris: {x:-7.9,z:-12.85,angle:.46,w:2.5,d:1.55},
  solar: {x:-1.04,z:-13.85,angle:-.27,w:3.2,d:1.78},
  polio: {x:5.54,z:-8.65,angle:-.10,w:2.5,d:1.55},
  malaria: {x:9.66,z:-12.81,angle:-.48,w:2.65,d:1.55},
  clinic: {x:4.83,z:-13.90,angle:.12,w:2.9,d:1.66},
  reserve: {x:-14.64,z:-11.16,angle:.36,w:4.2,d:1.85},
};
const poses = {
  hall:    {at:[2.38,1.69,8.48],aim:[-.78,2.10,-4.2]},
  'hall-archives': {at:[5.39,1.70,2.02],aim:[5.39,2.55,12.92]},
  hornsea: {at:[-4.05,1.72,-3.29],aim:[-5.73,2.08,-8.38]},
  'hornsea-side': {at:[-2.37,1.77,-11.98],aim:[-5.73,2.1,-8.38]},
  paris:   {at:[-6.57,1.58,-10.0],aim:[-7.9,1.14,-12.85]},
  solar:   {at:[-1.6,1.72,-10.32],aim:[-1.04,1.12,-13.85]},
  polio:   {at:[5.05,1.66,-5.45],aim:[5.54,1.12,-8.65]},
  malaria: {at:[8.15,1.55,-9.99],aim:[9.66,1.13,-12.81]},
  clinic:  {at:[5.90,1.62,-10.52],aim:[4.83,1.12,-13.9]},
  counter: {at:[-7.63,1.65,-4.84],aim:[-9.75,1.44,-6.45]},
  reserve: {at:[-13.11,1.99,-7.59],aim:[-14.64,1.28,-11.16]},
};
const point=(i)=>new T.Vector3(...i);
const normalizeAngle = (n) => Math.atan2(Math.sin(n),Math.cos(n));
const motionPreference=window.matchMedia('(prefers-reduced-motion: reduce)');
const reducedMotion=()=>motionPreference.matches;
const region=(x,z)=> x < -11 ? 'reserve' : z > -2.72 ? 'hall' : x < 2.36 ? 'energy' : 'health';
const canonicalId=(id)=> id==='energy'?'hornsea':id==='health'?'polio':id;
const transitionNodes = {
  reserve: [[-12.14,1.72,-9.36],[-9.91,1.72,-9.36]],
  energy: [[-3.24,1.72,-3.40],[-2.90,1.72,-1.81]],
  health: [[5.34,1.72,-3.50],[5.34,1.72,-1.70]],
};

function passage(from,to) {
  const links={hall:['energy','health'],energy:['hall','reserve'],reserve:['energy'],health:['hall']};
  const queue=[[from]], seen=new Set([from]);
  while(queue.length) {
    const path=queue.shift(),last=path.at(-1);
    if(last===to) return path;
    for(const n of links[last]) if(!seen.has(n)) {seen.add(n);queue.push([...path,n]);}
  }
  return [];
}

function lookAngles(position,target) {
  const delta=target.clone().sub(position);
  return {yaw:Math.atan2(delta.x,-delta.z),pitch:Math.atan2(delta.y,Math.hypot(delta.x,delta.z))};
}

export function createMuseum(canvas, {onSelect=()=>{},onReady=()=>{},onLost=()=>{},onPose=()=>{},catalogueCount=3}={}) {
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'low-power'});
  renderer.setClearColor(0xe9e5d7);
  renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.toneMapping=T.NoToneMapping;
  renderer.shadowMap.enabled=true;
  // All lights are fixed. Camera movement alone leaves the shadow map valid.
  renderer.shadowMap.autoUpdate=false;
  renderer.shadowMap.needsUpdate=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  const scene=new T.Scene();
  scene.background=new T.Color(0xe9e5d7);
  scene.fog=new T.FogExp2(0xe0dccd,.013);
  const camera=new T.PerspectiveCamera(54,1,.08,82);
  camera.rotation.order='YXZ';
  const world=buildArchitecture(scene,catalogueCount,wake);
  const pieces=new Map();
  let activeId='hall',yaw=0,pitch=0,flight=null,frame=0,lastTime=0,disposed=false,lost=false,hidden=false;
  let latestInventory=null,pointer=null,haltWhenHidden=false;
  const keys=new Set(), held=new Set();
  const nudges=[];
  const velocity={strafe:0,forward:0,yaw:0};
  const radius=.17;
  const obstructions=[
    ...world.blockers.map(p=>({x:p.x,z:p.z,halfX:p.halfX+radius,halfZ:p.halfZ+radius,cos:1,sin:0})),
    ...Object.values(placements).map(p=>({x:p.x,z:p.z,halfX:p.w/2+radius,halfZ:p.d/2+radius,cos:Math.cos(p.angle),sin:Math.sin(p.angle)}))
  ];
  let manualWasMoving=false;
  const raycaster=new T.Raycaster();
  let lastPoseTime=0;
  let resized=false, animationRemaining=0;
  const listeners=[];
  function listen(node,event,fn,opts) {
    node.addEventListener(event,fn,opts);
    listeners.push(()=>node.removeEventListener(event,fn,opts));
  }
  function rotation(){
    camera.rotation.set(pitch,-yaw,0,'YXZ');
    camera.updateMatrixWorld();
  }
  function notifyPose(moving=false) {
    onPose({id:activeId,room:region(camera.position.x,camera.position.z),x:camera.position.x,y:camera.position.y,z:camera.position.z,yaw,pitch,moving});
  }
  function ensure(id) {
    if(pieces.has(id)) return pieces.get(id);
    const placement=placements[id];
    if(!placement) return null;
    const piece=createExhibit(id);
    piece.group.position.set(placement.x,0,placement.z);
    piece.group.rotation.y=placement.angle;
    piece.group.userData.id=id;
    scene.add(piece.group);
    renderer.shadowMap.needsUpdate=true;
    pieces.set(id,piece);
    world.shadowAt(placement.x,placement.z,placement.w*1.35,placement.d*1.63);
    if(id==='reserve'&&latestInventory) piece.inventory?.(latestInventory,true);
    return piece;
  }
  function reveal() {
    const {x,z}=camera.position;
    if(z<3.2 && x<2.8) {ensure('paris');ensure('solar');}
    if(z<3.2 && x>1.5) {ensure('clinic');ensure('malaria');}
    if(x<-6.8 && z<-3.0) ensure('reserve');
  }
  function comingTo(id) {
    ensure('hornsea');ensure('polio');
    if(['hornsea','hornsea-side','paris','solar','counter','reserve'].includes(id)) {ensure('paris');ensure('solar');}
    if(['polio','malaria','clinic'].includes(id)) {ensure('malaria');ensure('clinic');}
    if(id==='reserve') ensure('reserve');
  }
  function resize() {
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h) {resized=false;return;}
    camera.aspect=w/h;
    // Maintain enough horizontal coverage for both entrances on a portrait screen.
    camera.fov=Math.max(52,Math.min(83,T.MathUtils.radToDeg(2*Math.atan(Math.tan(T.MathUtils.degToRad(35))/camera.aspect))));
    camera.updateProjectionMatrix();
    const ratio = Math.min(window.devicePixelRatio || 1,w < 650 ? 1.35 : 1.7);
    if (renderer.getPixelRatio() !== ratio) renderer.setPixelRatio(ratio);
    if (canvas.width !== Math.floor(w * ratio) || canvas.height !== Math.floor(h * ratio)) {
      renderer.setSize(w,h,false);
    }
    resized=true;
  }
  function targetPose(id) {
    const p=poses[id];
    const eye=point(p.at), aim=point(p.aim);
    if(id==='hall'&&camera.aspect<1.20) {eye.z+=1.17; aim.x+=.66;}
    // Narrow canvases leave some breathing room around the ends of the rotor.
    if(id==='hornsea' && camera.aspect<1.1) eye.z+=.45;
    return {eye,aim,...lookAngles(eye,aim)};
  }
  function finish() {
    if(!flight) return;
    camera.position.copy(flight.end.eye);
    yaw=flight.end.yaw;pitch=flight.end.pitch;flight=null;
    rotation();reveal();notifyPose(false);wake();
  }
  function itinerary(end) {
    const start=camera.position.clone();
    const points=[start], from=region(start.x,start.z), to=region(end.eye.x,end.eye.z);
    const path=passage(from,to);
    if(from==='hall'&&to!=='hall'&&start.z>4.6) {
      // The visitor walks along the aisle beside the bench before crossing the portal.
      points.push(point([1.42,1.72,3.98]));
    }
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i];
      if(a==='energy'&&b==='reserve') points.push(point([-8.39,1.72,-8.82]));
      if(a==='reserve'&&b==='energy') points.push(...transitionNodes.reserve.map(point));
      else if(b==='reserve') points.push(...transitionNodes.reserve.slice().reverse().map(point));
      else if(a==='hall') points.push(...transitionNodes[b].slice().reverse().map(point));
      else if(b==='hall') points.push(...transitionNodes[a].map(point));
      if(a==='reserve'&&b==='energy'&&to!=='reserve') points.push(point([-8.09,1.72,-7.78]));
    }
    // Guide routes around low exhibition plinths when crossing the galleries.
    if(to==='energy' && Math.min(start.z,end.eye.z)<-8.6 &&
       Math.max(start.z,end.eye.z)>-7.1) {
      const side=end.eye.x < -5.7 ? -8.13 : start.x < -5.7 ? -8.13 : -3.15;
      points.push(point([side,1.69,-7.57]));
    }
    if(to==='health' && Math.min(start.z,end.eye.z)<-9.5 &&
       Math.max(start.z,end.eye.z)>-7.2) points.push(point([7.47,1.66,-8.57]));
    if(to==='hall'&&end.eye.z>5.9&&from!=='hall') points.push(point([1.47,1.72,3.96]));
    points.push(end.eye);
    return points.filter((p,i)=>!i||p.distanceTo(points[i-1])>.10);
  }
  function go(id,{instant=false,pose=null}={}) {
    const destination=canonicalId(id);
    if(!poses[destination]) return;
    activeId=id; comingTo(destination);resetInput();
    const end=targetPose(destination);
    if(pose && ['x','y','z','yaw','pitch'].every(k=>Number.isFinite(pose[k])) && free(pose.x,pose.z)) {
      end.eye.set(pose.x,pose.y,pose.z);
      end.yaw=pose.yaw;end.pitch=pose.pitch;
    }
    if (instant || reducedMotion()) {flight={end};finish();return;}
    const points=itinerary(end);
    const path=points.length>1 ? walkingPath(points) : null;
    if (!path && Math.abs(normalizeAngle(end.yaw-yaw))+Math.abs(end.pitch-pitch)<.002) {
      flight={end};finish();return;
    }
    flight={end,elapsed:0,...planWalk(path,yaw,pitch,end.yaw,end.pitch)};
    notifyPose(true);wake();
  }
  function inBounds(x,z) {
    return x>-19.1&&x<12.1&&z<12.85&&z>-16.25;
  }
  function free(x,z) {
    if (!inBounds(x,z)) return false;
    for(const p of obstructions) {
      const dx=x-p.x,dz=z-p.z;
      if(Math.abs(dx*p.cos-dz*p.sin)<p.halfX && Math.abs(dx*p.sin+dz*p.cos)<p.halfZ) return false;
    }
    return true;
  }
  function clearLine(a,b) {
    if (!inBounds(a.x,a.z)||!inBounds(b.x,b.z)) return false;
    for (const p of obstructions) {
      // Intersect the segment with the padded obstacle in its local coordinates.
      const ax=(a.x-p.x)*p.cos-(a.z-p.z)*p.sin, az=(a.x-p.x)*p.sin+(a.z-p.z)*p.cos;
      const dx=(b.x-a.x)*p.cos-(b.z-a.z)*p.sin, dz=(b.x-a.x)*p.sin+(b.z-a.z)*p.cos;
      let enter=0,exit=1;
      if (Math.abs(dx)<1e-10) {if (Math.abs(ax)>=p.halfX) continue;}
      else {
        const left=(-p.halfX-ax)/dx, right=(p.halfX-ax)/dx;
        enter=Math.max(enter,Math.min(left,right));exit=Math.min(exit,Math.max(left,right));
        if (enter>=exit) continue;
      }
      if (Math.abs(dz)<1e-10) {if (Math.abs(az)>=p.halfZ) continue;}
      else {
        const near=(-p.halfZ-az)/dz, far=(p.halfZ-az)/dz;
        enter=Math.max(enter,Math.min(near,far));exit=Math.min(exit,Math.max(near,far));
      }
      if (enter<exit) return false;
    }
    return true;
  }
  function detour(start,end) {
    if(clearLine(start,end)) return [end];
    // Landmarks lying in the clear aisles form a small visibility graph.
    const corners=[
      [-7.92,-6.76],[-8.26,-9.95],[-6.58,-10.65],[-3.48,-6.65],[-3.06,-10.42],
      [-1.23,-10.58],[-9.32,-8.36],[-11.52,-9.37],[-12.65,-9.36],
      [-3.23,-3.04],[-2.90,-1.7],[.73,3.8],[2.25,4.91],[5.3,-1.57],[5.3,-3.35],
      [3.42,-6.74],[7.54,-6.74],[7.59,-10.56],[3.37,-10.53],
    ].map(([x,z])=>new T.Vector3(x,1.69,z));
    const nodes=[start,end,...corners], costs=nodes.map(()=>Infinity), parents=nodes.map(()=>-1), visited=new Set();
    costs[0]=0;
    while(visited.size<nodes.length) {
      let next=-1;
      for(let i=0;i<nodes.length;i++) if(!visited.has(i)&&costs[i]<Infinity&&(next<0||costs[i]<costs[next])) next=i;
      if(next<0) break;
      if(next===1) {
        const route=[];
        for(let i=1;i>0;i=parents[i]) route.unshift(nodes[i]);
        return route;
      }
      visited.add(next);
      for(let i=1;i<nodes.length;i++) {
        const cost=costs[next]+nodes[next].distanceTo(nodes[i]);
        if(!visited.has(i)&&cost<costs[i]&&clearLine(nodes[next],nodes[i])) {costs[i]=cost;parents[i]=next;}
      }
    }
    return [end];
  }
  function walkingPath(points) {
    const safe=[points[0]];
    for(let i=1;i<points.length;i++) safe.push(...detour(safe.at(-1),points[i]));
    const curve=new T.CurvePath();
    let cursor=safe[0];
    const straight=(a,b)=>{if(a.distanceToSquared(b)>.000001) curve.add(new T.LineCurve3(a,b));};
    for(let i=1;i<safe.length-1;i++) {
      const a=safe[i-1],b=safe[i],c=safe[i+1];
      const r=Math.min(1.05,a.distanceTo(b)*.40,b.distanceTo(c)*.40);
      const entry=b.clone().lerp(a,r/a.distanceTo(b)),exit=b.clone().lerp(c,r/b.distanceTo(c));
      const corner=new T.QuadraticBezierCurve3(entry,b,exit);
      const samples=corner.getPoints(12);
      if(!samples.slice(1).every((p,j)=>clearLine(samples[j],p))) {straight(cursor,b);cursor=b;continue;}
      straight(cursor,entry);curve.add(corner);cursor=exit;
    }
    straight(cursor,safe.at(-1));return curve;
  }
  function applyMove(strafe,forward) {
    if(!Number.isFinite(strafe)||!Number.isFinite(forward)||(!strafe&&!forward)) return;
    flight=null;
    const p=camera.position;
    const dx=Math.cos(yaw)*strafe+Math.sin(yaw)*forward;
    const dz=Math.sin(yaw)*strafe-Math.cos(yaw)*forward;
    // Substeps also prevent a rapid sequence of touch commands from crossing a wall.
    const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.15));
    for(let i=0;i<steps;i++){
      if(free(p.x+dx/steps,p.z)) p.x+=dx/steps;
      if(free(p.x,p.z+dz/steps)) p.z+=dz/steps;
    }
  }
  function queueStep(strafe,forward,angle) {
    if (![strafe,forward,angle].every(Number.isFinite)) return;
    flight=null;
    if (reducedMotion()) {
      yaw=normalizeAngle(yaw+angle);
      applyMove(strafe,forward);rotation();reveal();notifyPose(false);
    } else {
      const duration=Math.max(.22,Math.hypot(strafe,forward)/2.5,Math.abs(angle)/1.8);
      nudges.push({strafe,forward,angle,duration,elapsed:0,progress:0});
    }
    wake();
  }
  function move(strafe,forward) {queueStep(strafe,forward,0);}
  function turn(angle) {queueStep(0,0,angle);}
  function hold(command,pressed) {
    if (pressed) {flight=null;held.add(command);} else held.delete(command);
    wake();
  }
  function stepFlight(dt) {
    const f=flight; f.elapsed+=dt;
    if (f.elapsed>=f.duration) {finish();return;}
    const angle=f.sample(f.elapsed,camera.position);
    yaw=angle.yaw;pitch=angle.pitch;
    rotation();reveal();
  }
  function findPick(clientX,clientY) {
    const r=canvas.getBoundingClientRect();
    raycaster.setFromCamera({x:(clientX-r.left)/r.width*2-1,y:-(clientY-r.top)/r.height*2+1},camera);
    const hits=raycaster.intersectObjects(scene.children,true);
    for(const h of hits) {
      let obj=h.object;
      while(obj) {
        if(obj.userData.id || obj.userData.exhibitId) return obj.userData.id || obj.userData.exhibitId;
        obj=obj.parent;
      }
      // A wall or another physical volume occludes objects behind it.
      if(h.object.isMesh && h.object.material?.opacity!==0 && !h.object.material?.transparent) break;
    }
    return null;
  }
  function pointerDown(ev) {
    if(ev.button!==0||pointer) return;
    canvas.focus({preventScroll:true});
    pointer={id:ev.pointerId,startX:ev.clientX,startY:ev.clientY,x:ev.clientX,y:ev.clientY,drag:false};
    canvas.setPointerCapture?.(ev.pointerId);
  }
  function pointerMove(ev) {
    if(!pointer||pointer.id!==ev.pointerId) return;
    const p=pointer;
    if(!p.drag && Math.hypot(ev.clientX-p.startX,ev.clientY-p.startY)>4) p.drag=true;
    if(p.drag) {
      flight=null;
      const sens=ev.pointerType==='touch'?.006:.004;
      yaw=normalizeAngle(yaw-(ev.clientX-p.x)*sens);
      pitch=T.MathUtils.clamp(pitch+(ev.clientY-p.y)*sens,-1.14,1.12);
      rotation();wake();
    }
    p.x=ev.clientX;p.y=ev.clientY;
  }
  function pointerUp(ev) {
    if(!pointer||pointer.id!==ev.pointerId) return;
    const p=pointer;pointer=null;
    if(canvas.hasPointerCapture?.(ev.pointerId)) canvas.releasePointerCapture(ev.pointerId);
    if(p.drag) notifyPose(false);
    else {const id=findPick(ev.clientX,ev.clientY);if(id) onSelect(id==='counter'&&activeId==='counter'?'reserve':id);}
  }
  const motionKeys=new Set(['w','z','s','a','q','d','arrowup','arrowdown','arrowleft','arrowright']);
  function keyDown(ev) {
    if(ev.target!==canvas||ev.altKey||ev.ctrlKey||ev.metaKey) return;
    const key=ev.key.toLowerCase();
    if(motionKeys.has(key)) {ev.preventDefault();keys.add(key);wake();}
  }
  function resetInput() {
    keys.clear();held.clear();nudges.length=0;
    velocity.strafe=velocity.forward=velocity.yaw=0;manualWasMoving=false;
  }
  function stepControls(dt,instant) {
    if (!keys.size&&!held.size&&!nudges.length&&!velocity.strafe&&!velocity.forward&&!velocity.yaw) return false;
    const has=(command,...buttons)=>held.has(command)||buttons.some(key=>keys.has(key));
    let sideways=Number(has('right','d'))-Number(has('left','a','q'));
    let forward=Number(has('forward','w','z','arrowup'))-Number(has('back','s','arrowdown'));
    const direction=Number(has('lookRight','arrowright'))-Number(has('lookLeft','arrowleft'));
    const speed=3/Math.max(1,Math.hypot(sideways,forward));
    function integrate(axis,target) {
      if (instant) {velocity[axis]=target;return target*dt;}
      const next=approachVelocity(velocity[axis],target,dt);
      velocity[axis]=next.velocity;return next.distance;
    }
    sideways=integrate('strafe',sideways*speed);
    forward=integrate('forward',forward*speed);
    let angle=integrate('yaw',direction*1.64);
    for (let i=nudges.length-1;i>=0;i--) {
      const n=nudges[i];
      n.elapsed=instant?n.duration:Math.min(n.duration,n.elapsed+dt);
      const t=n.elapsed/n.duration, progress=t*t*(3-2*t);
      const delta=progress-n.progress;n.progress=progress;
      sideways+=n.strafe*delta;forward+=n.forward*delta;angle+=n.angle*delta;
      if (t===1) nudges.splice(i,1);
    }
    if (sideways||forward||angle) {
      flight=null;yaw=normalizeAngle(yaw+angle);
      applyMove(sideways,forward);rotation();reveal();
    }
    return !!(keys.size||held.size||nudges.length||velocity.strafe||velocity.forward||velocity.yaw);
  }
  function render(now) {
    if(disposed||lost||document.hidden||hidden||haltWhenHidden) {frame=0;lastTime=0;return;}
    const elapsed=lastTime ? Math.max(0,(now-lastTime)/1000) : 0;
    lastTime=now;
    // A long rendering stall must not teleport the visitor several steps ahead.
    const dt=Math.min(.075,elapsed), reduced=reducedMotion();
    if(!resized) resize();
    const manual=stepControls(dt,reduced);
    if(flight) {if(reduced) finish();else stepFlight(dt);}
    if ((manual||flight||pointer?.drag) && now-lastPoseTime>80) {
      notifyPose(!!flight);lastPoseTime=now;
    } else if (manualWasMoving && !manual) notifyPose(false);
    manualWasMoving=manual;
    if (animationRemaining>0) {
      const animationDt=Math.min(.3,elapsed);
      for(const item of pieces.values()) item.update?.(animationDt,reduced);
      animationRemaining=Math.max(0,animationRemaining-animationDt);
      renderer.shadowMap.needsUpdate=true;
    }
    if(resized) renderer.render(scene,camera);
    frame=0;
    if(flight||manual||animationRemaining) frame=requestAnimationFrame(render);
    else lastTime=0;
  }
  function wake() {
    if(!frame&&!disposed&&!lost&&!document.hidden&&!hidden&&!haltWhenHidden) frame=requestAnimationFrame(render);
  }
  function stop() {if(frame) cancelAnimationFrame(frame);frame=0;lastTime=0;resetInput();}
  const resizeObserver=new ResizeObserver(()=>{resize();wake();});
  resizeObserver.observe(canvas);
  const visibility=typeof IntersectionObserver!=='undefined'?new IntersectionObserver(entries=>{
    haltWhenHidden=!entries[0]?.isIntersecting;
    if(haltWhenHidden) stop(); else wake();
  }):null;
  visibility?.observe(canvas);
  listen(canvas,'pointerdown',pointerDown);listen(canvas,'pointermove',pointerMove);listen(canvas,'pointerup',pointerUp);
  listen(canvas,'pointercancel',()=>{pointer=null;});listen(canvas,'lostpointercapture',()=>{pointer=null;});
  listen(canvas,'keydown',keyDown);listen(window,'keyup',ev=>keys.delete(ev.key.toLowerCase()));listen(canvas,'blur',()=>keys.clear());
  listen(window,'blur',resetInput);
  listen(document,'visibilitychange',()=>document.hidden?stop():wake());
  listen(canvas,'webglcontextlost',ev=>{ev.preventDefault();lost=true;stop();onLost();});
  if(!canvas.hasAttribute('tabindex')) canvas.tabIndex=0;
  canvas.style.touchAction='none';
  resize();go('hall',{instant:true});renderer.render(scene,camera);onReady();wake();
  return {
    go,move,turn,hold,resize,skip:finish,
    act(id,action,value){const piece=ensure(canonicalId(id));piece?.act?.(action,value,reducedMotion());animationRemaining=reducedMotion()?0:Math.max(animationRemaining,1.75);renderer.shadowMap.needsUpdate=true;wake();},
    inventory(state){
      latestInventory=state;
      const reserve=pieces.get('reserve');
      if(reserve){reserve.inventory(state,reducedMotion());animationRemaining=reducedMotion()?0:Math.max(animationRemaining,1.1);renderer.shadowMap.needsUpdate=true;wake();}
    },
    setVisible(value){hidden=!value;if(hidden) stop();else {resize();wake();}},
    dispose(){
      disposed=true;stop();visibility?.disconnect();resizeObserver.disconnect();listeners.forEach(clean=>clean());
      const geometries=new Set(),mats=new Set(),maps=new Set();
      scene.traverse(obj=>{
        if(obj.geometry) geometries.add(obj.geometry);
        if(obj.material) for(const mat of Array.isArray(obj.material)?obj.material:[obj.material]) {
          mats.add(mat);for(const field of Object.values(mat)) if(field?.isTexture) maps.add(field);
        }
        if(obj.isInstancedMesh) obj.dispose();
      });
      maps.forEach(t=>t.dispose());mats.forEach(m=>m.dispose());geometries.forEach(g=>g.dispose());
      renderer.dispose();
    }
  };
}
