import * as T from './vendor/three.module.js';
import { documents } from './documents-musee.mjs';

const C = {
  orange: 0xff7900, ink: 0x222522, steel: 0x45473e, iron: 0x62645c,
  plaster: 0xe7e4dc, paper: 0xeee9db, stone: 0xbeb8aa, wood: 0xa68059
};
const WORLD_UP = new T.Vector3(0, 1, 0);
const cube = new T.BoxGeometry(1, 1, 1);
const panelPlane = new T.PlaneGeometry(1, 1);
const materials = new Map();

function material(color, roughness = .88, metalness = 0) {
  const key = [color, roughness, metalness].join('/');
  if (!materials.has(key)) materials.set(key, new T.MeshStandardMaterial({ color, roughness, metalness }));
  return materials.get(key);
}

function block(parent, x, y, z, w, h, d, mat, casts = false) {
  const mesh = new T.Mesh(cube, typeof mat === 'number' ? material(mat) : mat);
  mesh.position.set(x, y, z);
  mesh.scale.set(w, h, d);
  mesh.castShadow = casts;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function rod(parent, a, b, size, mat) {
  const start = new T.Vector3(...a), end = new T.Vector3(...b);
  const mid = start.clone().lerp(end, .5);
  const mesh = block(parent, mid.x, mid.y, mid.z, size, start.distanceTo(end), size, mat);
  mesh.quaternion.setFromUnitVectors(WORLD_UP, end.sub(start).normalize());
  return mesh;
}

function canvasMap(width, height, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext('2d');
  paint(g, width, height);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function print(parent, x, y, z, w, h, paint, ry = 0, rx = 0) {
  const resolution = Math.min(256, Math.max(100, 1024 / Math.max(w, h)));
  const map = canvasMap(Math.max(100, Math.round(w * resolution)), Math.max(70, Math.round(h * resolution)), (g, a, b) => {
    g.scale(a / w, b / h);
    paint(g, w, h);
  });
  const mesh = new T.Mesh(panelPlane, new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }));
  mesh.scale.set(w, h, 1);
  mesh.position.set(x, y, z);
  mesh.rotation.order = 'YXZ';
  mesh.rotation.set(rx, ry, 0, 'YXZ');
  parent.add(mesh);
  return mesh;
}

function type(g, content, x, y, size, color = '#222421', weight = 700, font = 'Helvetica Neue, Arial, sans-serif') {
  g.fillStyle = color;
  g.font = weight + ' ' + size + 'px ' + font;
  g.fillText(content, x, y);
}

function rule(g, x, y, w, h, color) {
  g.fillStyle = color;
  g.fillRect(x, y, w, h);
}

function line(g, pts, width, color) {
  g.beginPath();
  pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y));
  g.lineWidth = width;
  g.strokeStyle = color;
  g.stroke();
}

function arrow(g, x, y, s, color) {
  line(g, [[x, y+s], [x+s, y], [x+s*.2, y]], .10*s, color);
  line(g, [[x+s, y], [x+s, y+s*.8]], .10*s, color);
}

function randomStream(seed) {
  return () => { seed = (1664525 * seed + 1013904223) >>> 0; return seed / 4294967296; };
}

function timberGrain() {
  const rand = randomStream(44);
  return canvasMap(512, 512, (g, w, h) => {
    g.fillStyle = '#b49770';
    g.fillRect(0,0,w,h);
    for (let i=0; i<270; i++) {
      const y=rand()*h, q=rand()*9, amplitude=rand()*4;
      g.beginPath(); g.moveTo(0,y);
      for (let x=0;x<=w;x+=8) g.lineTo(x,y+Math.sin(x/90+q)*amplitude+Math.sin(x/31+q)*.55);
      g.strokeStyle=rand()>.38?'rgba(75,50,27,.14)':'rgba(242,218,183,.19)';
      g.lineWidth=rand()*2+.35; g.stroke();
    }
  });
}

function scannedMaterial(loader, surface, color, roughness, relief, invalidate) {
  const result = new T.MeshStandardMaterial({color, roughness});
  const channels = {map:'diff', roughnessMap:'rough'};
  if (relief) {
    channels.normalMap='nor';
    result.normalScale.set(relief,relief);
  }
  let disposed=false;
  result.addEventListener('dispose',()=>{disposed=true;});
  for (const [channel,suffix] of Object.entries(channels)) {
    const url = new URL('./assets/materials/' + surface + '_' + suffix + '.webp', import.meta.url);
    loader.load(url.href, texture => {
      if (disposed) {texture.dispose();return;}
      texture.wrapS=texture.wrapT=T.RepeatWrapping;
      texture.anisotropy=4;
      if (channel==='map') texture.colorSpace=T.SRGBColorSpace;
      result[channel]=texture;
      result.needsUpdate=true;
      invalidate();
    });
  }
  return result;
}

// Four walls of different lengths still show plaster grains of the same size.
function masonryGeometry(boxes) {
  const positions=[], normals=[], uv=[];
  const point=cube.attributes.position, normal=cube.attributes.normal;
  for (const {x,y,z,w,h,d} of boxes) {
    for (const vertex of cube.index.array) {
      const px=x+point.getX(vertex)*w, py=y+point.getY(vertex)*h, pz=z+point.getZ(vertex)*d;
      const nx=normal.getX(vertex), ny=normal.getY(vertex), nz=normal.getZ(vertex);
      positions.push(px,py,pz);
      normals.push(nx,ny,nz);
      uv.push((nx ? pz : px)/3.2,(ny ? pz : py)/3.2);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  return geo;
}

function softShadow(parent, x, z, w, d, opacity=.16) {
  if (!softShadow.map) softShadow.map=canvasMap(96,96,(g) => {
    const grad=g.createRadialGradient(48,48,3,48,48,48);
    grad.addColorStop(0,'rgba(39,34,27,.93)'); grad.addColorStop(.58,'rgba(39,34,27,.55)'); grad.addColorStop(1,'rgba(39,34,27,0)');
    g.fillStyle=grad; g.fillRect(0,0,96,96);
  });
  const mesh=new T.Mesh(panelPlane,new T.MeshBasicMaterial({map:softShadow.map,transparent:true,opacity,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}));
  mesh.scale.set(w,d,1); mesh.position.set(x,.012,z); mesh.rotation.x=-Math.PI/2; parent.add(mesh);
}

function bench(parent,x,z,ry,wood) {
  const bench=new T.Group(); bench.position.set(x,0,z); bench.rotation.y=ry; parent.add(bench);
  softShadow(bench,0,.03,4.7,1.9,.45);
  for (const legX of [-1.44,1.44]) {
    for (const legZ of [-.29,.29]) block(bench,legX,.292,legZ,.09,.55,.09,C.ink,true);
    block(bench,legX,.064,0,.125,.095,.72,C.ink,true);
    block(bench,legX,.52,0,.1,.08,.77,C.ink);
  }
  block(bench,0,.36,-.245,3.38,.09,.075,C.steel,true);
  for (let i=0;i<5;i++) {
    const z=(i-2)*.155;
    const slat=block(bench,0,.594,z,3.89,.12,.143,wood,true);
    for(const xx of [-1.45,1.45]) block(bench,xx,.656,z,.023,.004,.023,C.iron);
    slat.material=wood;
  }
  for(const x of [-1.44,1.44]) {
    rod(bench,[x,.50,-.27],[x,1.078,-.405],.065,C.ink);
  }
  for(const yy of [.882,1.05]) {
    const back=block(bench,0,yy,-.38,3.89,.131,.079,wood,true);
    back.rotation.x=-.19;
    for(const xx of [-1.45,1.45]) block(bench,xx,yy,-.334,.022,.022,.009,C.iron);
  }
  print(bench,1.38,.59,.381,.46,.075,(g,w,h)=>{
    rule(g,0,0,w,h,'#252620');type(g,'M.R.H.  /  MOBILIER',.02,.054,.037,'#f4eedf');
  });
}

function hallTable(parent, wood) {
  const group=new T.Group();group.position.set(4.79,0,3.21);group.rotation.y=-.23;group.userData.id='hall';parent.add(group);
  softShadow(group,0,0,3.4,1.9,.34);
  block(group,0,.49,0,1.86,.94,.66,C.ink,true);
  block(group,0,1.03,0,2.68,.17,1.25,wood,true);
  block(group,-.23,1.13,-.04,1.66,.034,.94,C.paper);
  for(const [x,z,w,d] of [[-.36,.16,.68,.29],[-.65,-.19,.47,.29],[.02,-.19,.48,.29]]) {
    block(group,x,1.166,z,w,.049,d,0xaaa79a);
    block(group,x-w/2+.03,1.211,z,.047,.09,d,C.paper);
    block(group,x,1.211,z-d/2,w,.09,.047,C.paper);
  }
  block(group,-.39,1.209,-.01,.26,.055,.039,C.orange);
  const ticket=new T.Group();ticket.position.set(.9,1.15,.03);ticket.rotation.y=-.2;group.add(ticket);
  block(ticket,0,0,0,.57,.018,.68,C.paper);
  print(ticket,0,.011,0,.57,.68,(g,w,h)=>{
    rule(g,0,0,w,h,'#f1e7d4');rule(g,0,0,w,.08,'#ff7900');
    type(g,'BILLET DE VISITE',.035,.059,.044);
    type(g,'Retour',.035,.23,.112);type(g,'de 2046',.035,.344,.112);
    rule(g,.035,.40,.48,.008,'#272823');type(g,'COLLECTION   /   01',.035,.48,.043);
    for(let i=0;i<26;i++) if(i%3!==1) rule(g,.035+i*.017,.53,.008,.085,'#252721');
  },0,-Math.PI/2);
  print(group,0,.77,.344,1.68,.25,(g,w,h)=>{
    type(g,'Table d’orientation',.08,.176,.142,'#eee8d8');
  });
}

function poster(parent,x,y,z,w,h,kind,ry=0) {
  const g0=new T.Group();g0.position.set(x,y,z);g0.rotation.y=ry;parent.add(g0);
  block(g0,0,0,0,w+.047,h+.047,.058,C.steel);
  print(g0,0,0,.033,w,h,(g,w,h)=>{
    const dark=kind==='sea';
    const ink=dark?'#f0ede2':'#24251f', accent='#ff7900', bg=dark?'#484c49':'#e5e1d3';
    rule(g,0,0,w,h,bg);
    rule(g,w*.068,h*.075,w*.86,h*.005,ink);
    type(g,'MUSÉE DES RÉUSSITES',w*.07,h*.13,h*.035,ink);
    if(kind==='sea') {
      type(g,'Mer du Nord',w*.068,h*.26,w*.126,ink);
      type(g,'YORKSHIRE   /   ROYAUME-UNI',w*.07,h*.322,w*.052,ink,500);
      for(let j=0;j<21;j++) {
        const pts=[];
        for(let i=0;i<=70;i++) {
          const X=i/70,Y=.47+j*.019+.047*Math.sin(X*8+j*.16)+.033*Math.sin(X*12+j*.09);
          pts.push([X*w,Y*h]);
        }
        line(g,pts,h*.0016,'#90968e');
      }
      rule(g,w*.07,h*.885,w*.87,h*.005,ink);
      type(g,'HORNSEA 2      /      2022',w*.07,h*.947,w*.055,ink);
    } else if(kind==='health') {
      type(g,'ÉQUIPES',w*.07,h*.27,w*.154,ink);type(g,'DE TERRAIN',w*.07,h*.37,w*.123,ink);
      for(let i=0;i<6;i++) for(let j=0;j<3;j++) {
        const cx=w*(.16+j*.35+(i%2)*.06),cy=h*(.47+i*.047);
        rule(g,cx-.053*w,cy-.012*h,.106*w,.024*h,i===2&&j===1?accent:'#757b70');
        rule(g,cx-.016*w,cy-.038*h,.032*w,.076*h,i===2&&j===1?accent:'#757b70');
      }
      type(g,'CARNETS DE TOURNÉE',w*.07,h*.91,w*.048,ink);
    } else {
      type(g,'2006',w*.055,h*.34,w*.315,ink); type(g,'2046',w*.055,h*.54,w*.315,ink);
      rule(g,w*.07,h*.61,w*.86,h*.012,ink);
      type(g,'MUSÉE DES',w*.07,h*.72,w*.108,ink);type(g,'RÉUSSITES',w*.07,h*.8,w*.108,ink);
      type(g,'DE L’HUMANITÉ',w*.07,h*.88,w*.082,ink);
      rule(g,w*.07,h*.93,w*.16,h*.023,accent);
    }
  });
}

function photographicPrint(parent, images, id, label, date, x, y, z, width, rotation=0) {
  const frame=new T.Group();
  frame.position.set(x,y,z);
  frame.rotation.y=rotation;
  frame.userData.id='doc-'+id;
  parent.add(frame);

  const height=width*.74;
  block(frame,0,0,0,width,height,.085,C.ink,true);
  block(frame,0,0,.048,width-.045,height-.045,.017,C.paper);
  const photoMaterial=new T.MeshBasicMaterial({color:0xffffff});
  const photo=new T.Mesh(panelPlane,photoMaterial);
  photo.position.z=.061;
  frame.add(photo);
  images(id, texture => {
    const scale=Math.min((width-.21)/texture.image.width,(height-.18)/texture.image.height);
    photo.scale.set(texture.image.width*scale,texture.image.height*scale,1);
    photoMaterial.map=texture;
    photoMaterial.needsUpdate=true;
  });
  const caption=print(frame,0,-height*.5-.147,.019,width,.22,(g,w,h)=>{
    rule(g,0,0,w,h,'#e8e4d7');
    rule(g,0,0,.036,h,'#ff7900');
    type(g,date,.11,.153,.113,'#242622',700);
    type(g,label,.56,.153,.111,'#242622',500);
  });
  caption.userData.id='doc-'+id;
}

function trackLighting(parent,x,z,target) {
  // Swivel heads and the actual light share the same aiming point.
  const railHeight=5.39;
  for (const end of [-1,1]) {
    block(parent,x+end,5.63,z,.032,.47,.032,C.steel);
  }
  block(parent,x,railHeight,z,2.38,.064,.065,C.ink);
  const lampMaterial=new T.MeshBasicMaterial({color:0xfff0cc});
  for (const offset of [-.72,.72]) {
    const head=new T.Group();
    head.position.set(x+offset,railHeight-.16,z);
    head.lookAt(target.x,target.y,target.z);
    parent.add(head);
    block(head,0,0,0,.16,.17,.26,C.ink);
    block(head,0,0,.131,.127,.135,.009,lampMaterial);
    block(parent,x+offset,railHeight-.074,z,.041,.14,.046,C.steel);
  }
  const lamp=new T.SpotLight(0xffedce,27,12,.64,.65,2);
  lamp.position.set(x,railHeight-.14,z);
  lamp.target.position.copy(target);
  parent.add(lamp,lamp.target);
}

function gateway(parent,x,z,w,id,title,number,reverse) {
  const group=new T.Group();group.position.set(x,0,z);group.userData.id=id;parent.add(group);
  const orange=id==='energy';const col=orange?C.orange:0x4f5653;
  const top=5.28, jamb=.28, high=.88;
  for(const s of [-1,1]) {
    block(group,s*(w/2-jamb/2),top/2,0,jamb,top,.64,col,true);
    block(group,s*(w/2-.055),.10,.01,.15,.2,.76,C.steel);
    for(const yy of [.3,2.28,4.18]) block(group,s*(w/2-jamb/2),yy,.325,.043,.043,.019,orange?0xa95a22:C.ink);
  }
  block(group,0,top-high/2,0,w,high,.66,col,true);
  print(group,0,top-high/2,.335,w-.07,high-.03,(g,w,h)=>{
    const fg=orange?'#181a16':'#f6f1e6';
    type(g,number,w*.036,h*.69,h*.51,fg);
    rule(g,w*.154,h*.19,.012,h*.63,fg);
    type(g,title,w*.195,h*.69,Math.min(w*(orange?.085:.061),h*.58),fg);
    arrow(g,w*.908,h*.31,h*.32,fg);
  });
  const backSign=print(group,0,top-high/2,-.335,w-.07,high-.03,(g,w,h)=>{
    type(g,reverse,.24,h*.69,h*.52,orange?'#181a16':'#f6f1e6');arrow(g,w*.89,h*.32,h*.3,orange?'#181a16':'#f6f1e6');
  },Math.PI);
  backSign.userData.id='hall';
  // A floor sill and a metal reveal give the opening measurable depth.
  block(group,0,.012,0,w,.023,.12,orange?C.orange:C.steel);
}

function floorPatch(parent,coords,color,opacity) {
  const geo=new T.BufferGeometry();
  const positions=[];
  for(const index of [0,2,1,0,3,2]) positions.push(coords[index][0],.008,coords[index][1]);
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false,side:T.DoubleSide}));
  parent.add(mesh);
}

export function buildArchitecture(scene, count=3, invalidate=()=>{}) {
  const group=new T.Group();scene.add(group);
  const blockers=[];
  const oak=new T.MeshStandardMaterial({map:timberGrain(),color:0xf4dcc0,roughness:.82});
  const loader=new T.TextureLoader();
  const parquet=scannedMaterial(loader,'parquet',0xf3eddf,.94,.46,invalidate);
  const limestone=scannedMaterial(loader,'marble',0xf8f8f2,.95,0,invalidate);
  const cement=scannedMaterial(loader,'plaster',0xfaf8f1,.99,.14,invalidate);
  const plasterWalls=[];
  function wall(x,y,z,w,h,d,mat=cement,collide=true) {
    if(mat === cement) plasterWalls.push({x,y,z,w,h,d});
    else block(group,x,y,z,w,h,d,mat);
    if(collide) blockers.push({x,z,halfX:w/2,halfZ:d/2});
  }
  function floor(x,z,w,d,mat,tile) {
    const geo=new T.PlaneGeometry(w,d);
    const uv=geo.attributes.uv;
    for(let i=0;i<uv.count;i++) {
      uv.setXY(i,(x+(uv.getX(i)-.5)*w)/tile,(z+(uv.getY(i)-.5)*d)/tile);
    }
    const mesh=new T.Mesh(geo,mat);
    mesh.position.set(x,0,z);mesh.rotation.x=-Math.PI/2;mesh.receiveShadow=true;group.add(mesh);
  }
  floor(.65,5.19,23.5,15.92,parquet,3.2);
  floor(.65,-9.68,23.5,13.82,limestone,2.4);
  floor(-15.2,-9.6,8.4,13.8,limestone,2.4);
  wall(.65,3.1,13.1,23.5,6.2,.25);
  print(group,-4.55,2.50,12.962,7.04,2.45,(g,w,h)=>{
    rule(g,0,.08,w,.032,'#777a71');type(g,'MUSÉE DES RÉUSSITES DE L’HUMANITÉ',.02,.37,.18);
    type(g,'Hall d’accueil',-.02,1.26,.77);rule(g,0,1.48,w,.026,'#777a71');
    rule(g,0,1.70,.96,.46,'#ff7900');type(g,'2026',.08,2.03,.29);
    type(g,'Point de départ de la visite',1.17,2.015,.255,'#333733',500);
  },Math.PI);
  wall(12.32,3.1,-1.72,.24,6.2,29.8);
  wall(.65,3.1,-16.55,23.5,6.2,.25,material(0x989d90));
  wall(2.36,3.1,-9.55,.23,6.2,13.75);
  wall(-11.0,3.1,5.1,.22,6.2,16.0,material(0xd0cec1));
  wall(-11.0,3.1,-5.24,.23,6.2,4.72);
  wall(-11.0,3.1,-13.93,.23,6.2,5.25);
  wall(-19.42,3.1,-9.7,.22,6.2,13.9);
  wall(-15.21,3.1,-16.55,8.42,6.2,.24);
  wall(-15.21,3.1,-2.83,8.42,6.2,.24);
  // Three masonry piers separate two open galleries. Direction signs are printed on the lintels.
  wall(-8.80,3.05,-2.72,4.4,6.1,.53);
  wall(.87,3.05,-2.72,3.45,6.1,.53);
  wall(10.23,3.05,-2.72,4.22,6.1,.53);
  wall(-3.74,5.72,-2.72,5.98,.96,.53,cement,false);
  wall(5.34,5.72,-2.72,5.68,.96,.53,cement,false);
  const masonry=new T.Mesh(masonryGeometry(plasterWalls),cement);
  masonry.receiveShadow=true;
  group.add(masonry);
  gateway(group,-3.74,-2.68,6.05,'energy','Énergie et climat','01','Hall d’accueil');
  gateway(group,5.33,-2.68,5.65,'health','Santé et solidarités','02','Hall d’accueil');
  // Dado rails and board-form construction joints.
  for(const [x,w] of [[-8.8,4.4],[.87,3.45],[10.23,4.22]]) {
    block(group,x,.09,-2.44,w,.18,.075,0xa9a396);
    for(const y of [2.28,4.18]) block(group,x,y,-2.449,w,.012,.008,0xb1aa9d);
  }
  for(const seamX of [-9.47,-7.72,.18,1.71,9.53,11.4]){
    block(group,seamX,3.04,-2.441,.012,6.08,.014,0xb9b8b0);
    for(const sy of [.59,1.87,2.65,3.79,4.58,5.65]) {
      block(group,seamX+.13,sy,-2.44,.027,.027,.019,0x93958e);
    }
  }
  poster(group,.98,2.38,-2.416,1.18,1.75,'date');
  // The return wall of the hall forms an accessible row of four photographic prints.
  const imagePromises=new Map();
  function photograph(id,paint) {
    if (!imagePromises.has(id)) {
      const url=new URL('./assets/documents/'+id+'.jpg',import.meta.url);
      imagePromises.set(id,loader.loadAsync(url.href).then(texture=>{
        texture.colorSpace=T.SRGBColorSpace;
        texture.anisotropy=4;
        return texture;
      }));
    }
    imagePromises.get(id).then(texture=>{paint(texture);invalidate();}).catch(()=>{});
  }
  print(group,5.28,3.98,12.962,7.36,.70,(g,w,h)=>{
    rule(g,0,.007,w,.019,'#514f45');
    type(g,'Archives photographiques',0,.52,.408,'#262821');
  },Math.PI);
  const printNames={
    iphone:'Premier iPhone', cop21:'Accord de Paris', falcon:'Falcon 9 en mer', webb:'Webb · photo de 2011',
  };
  documents.forEach(({key,title,year},index)=>{
    photographicPrint(group,photograph,key,printNames[key] || title,year,9.71-index*2.88,2.42,12.917,2.46,Math.PI);
  });
  const parisPrint=documents.find(doc=>doc.key==='cop21');
  if (parisPrint) photographicPrint(group,photograph,parisPrint.key,'Séance plénière',parisPrint.year,-7.72,2.26,-16.13,2.48);
  // Ribbed wall liner at the back of the wind gallery catches the profile of the white blades.
  block(group,-4.65,2.73,-16.31,13.0,5.45,.12,0x444c4c);
  for(let i=0;i<42;i++) block(group,-10.85+i*.31,2.65,-16.235,.028,5.28,.032,0x5c6360);
  poster(group,-2.36,2.75,-16.14,3.1,3.45,'sea');
  poster(group,6.35,2.65,-16.34,2.75,3.25,'health');
  poster(group,12.15,2.4,2.55,1.55,2.18,'date',-Math.PI/2);
  poster(group,-8.84,2.53,-2.41,1.63,2.18,'sea');
  // Long bands of daylight and steel casements in the western wall.
  for(let zz=-.4;zz<=11.7;zz+=3.18) {
    block(group,-10.83,3.73,zz,.07,3.27,2.82,C.steel);
    const glass=new T.MeshBasicMaterial({color:0xf1f0df});
    block(group,-10.77,3.73,zz,.04,3.12,2.65,glass);
    for(const zOff of [-1.30,0,1.30]) block(group,-10.70,3.73,zz+zOff,.11,3.19,.045,C.iron,true);
    for(const yy of [2.21,3.39,5.25]) block(group,-10.70,yy,zz,.11,.047,2.7,C.iron,true);
    block(group,-10.65,2.10,zz,.31,.095,2.98,C.stone,true);
  }
  // The healthcare gallery has an acoustic canopy over the open field kit.
  for(let i=0;i<17;i++) {
    const x=3.35+i*.47;
    const drop=.22+.20*Math.sin(i*Math.PI/16);
    block(group,x,5.75-drop*.5,-9.49,.072,drop,10.05,0xb3936c);
  }
  trackLighting(group,-6.42,-6.45,new T.Vector3(-5.72,1.77,-8.38));
  trackLighting(group,5.75,-6.30,new T.Vector3(5.54,1.14,-8.65));
  const ceilingMat=material(0xd3d3cc);
  block(group,.65,6.24,-1.7,23.5,.20,29.8,ceilingMat);
  block(group,-15.25,6.24,-9.7,8.4,.20,13.8,ceilingMat);
  const conduit=material(0x454b48,.55,.18);
  for(const x of [-7.93,-7.72,2.81]){
    block(group,x,5.85,-1.65,.054,.064,29.3,conduit);
    for(let z=-14;z<12;z+=3.66) block(group,x,5.94,z,.10,.24,.066,conduit);
  }
  const stripMat=new T.MeshBasicMaterial({color:0xfff8df});
  for(let z=-15.3;z<13;z+=3.66) {
    block(group,.61,6.04,z,23.4,.27,.12,0x6a6d67);
    block(group,.61,5.89,z,23.4,.075,.22,0x6a6d67);
    for(const x of [-7,6.7]) {
      block(group,x,5.77,z,1.84,.12,.18,C.ink);
      block(group,x,5.699,z,1.63,.022,.13,stripMat);
    }
  }
  for(const x of [-8.52,-2.15,4.55,9.78]) block(group,x,6.068,-1.63,.10,.079,29.35,0xaba99b);
  // Window mullions break the strips of late-afternoon light on the mineral floor.
  for(const zz of [3.3,6.6,9.9]) for(const o of [0,1.06]) {
    floorPatch(group,[[-10.8,zz+o],[-1.22,zz-4.85+o],[.24,zz-4.19+o],[-10.8,zz+o+.91]],0xfff0cc,.17);
  }
  bench(group,-1.2,4.81,-.19,oak);
  blockers.push({x:-1.2,z:4.81,halfX:1.75,halfZ:.43});
  hallTable(group,oak); blockers.push({x:4.79,z:3.21,halfX:1.24,halfZ:.66});
  print(group,.79,.014,1.25,1.64,.72,(g,w,h)=>{
    const ink='#555951';rule(g,0,.033,1.64,.019,ink);
    type(g,'01',.005,.46,.39,ink);type(g,'ÉNERGIE',.54,.27,.11,ink);
    type(g,'ET CLIMAT',.54,.41,.11,ink);arrow(g,1.27,.17,.24,ink);
  },-.65,-Math.PI/2);
  // Reserve opening between two existing walls, with an enamel jamb sign.
  for(const z of [-11.21,-7.67]) block(group,-10.975,2.18,z,.39,4.36,.16,C.steel,true);
  block(group,-10.975,4.35,-9.44,.39,.39,3.68,C.orange,true);
  print(group,-10.77,4.35,-9.44,3.46,.36,(g,w,h)=>{type(g,'03   Réserve d’inventaire',.09,.255,.218);arrow(g,3.19,.11,.13,'#232520');},Math.PI/2);
  const exitSign=print(group,-11.18,4.35,-9.44,3.46,.36,(g,w,h)=>{
    type(g,'Retour au compteur',.09,.255,.218);arrow(g,3.19,.11,.13,'#232520');
  },-Math.PI/2);
  exitSign.userData.id='counter';
  for(const z of [-14.45,-11.95,-6.65]) {
    block(group,-18.95,1.53,z,.65,3.04,1.9,C.ink);
    for(let y=.30;y<3.12;y+=.66) {
      block(group,-18.53,y,z,.95,.056,1.95,0x98988a);
      for(let n=0;n<3;n++) {
        const boxZ=z+.6*(n-1);
        block(group,-18.58,y+.25,boxZ,.69,.43,.50,(n+Math.round(y))%2?0xa49276:0xc2b39a);
        block(group,-18.227,y+.25,boxZ,.01,.105,.23,C.paper);
      }
    }
  }
  const counter=new T.Group();counter.position.set(-9.75,0,-6.45);counter.rotation.y=.83;counter.userData.id='counter';group.add(counter);
  softShadow(counter,0,0,2,1.2,.24);
  block(counter,0,.55,0,.60,1.08,.41,C.ink,true);
  block(counter,0,1.53,0,1.70,1.28,.22,C.ink,true);
  print(counter,0,1.53,.115,1.65,1.23,(g,w,h)=>{
    rule(g,0,0,w,h,'#242622');type(g,'INVENTAIRE  /  AILE 01',.075,.145,.081,'#eeeadd');
    rule(g,.075,.20,1.5,.009,'#b3b1a3');
    type(g,String(count).padStart(2,'0'),.059,.82,.66,'#ff7900');
    type(g,'Réussites dans cette salle',.075,.958,.105,'#f0ece1');
    rule(g,.075,1.027,1.49,.15,'#ff7900');type(g,'Vérifier ce résultat  →',.13,1.14,.093);
  });
  const checkButton=new T.Mesh(panelPlane,new T.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false}));
  checkButton.scale.set(1.49,.15,1);checkButton.position.set(0,1.043,.121);checkButton.userData.id='reserve';counter.add(checkButton);
  blockers.push({x:-9.75,z:-6.45,halfX:.53,halfZ:.56});
  // A cutaway sample in its own display lets visitors identify the three cable cores.
  const sample=new T.Group();sample.position.set(-3.43,0,-9.61);sample.rotation.y=2.69;sample.userData.id='hornsea';group.add(sample);
  softShadow(sample,0,0,1.39,.9,.27);
  block(sample,0,.49,0,.52,.96,.41,0x74776e,true);
  block(sample,0,1.008,0,.99,.095,.64,C.ink,true);
  const casing=new T.CylinderGeometry(.132,.132,.49,32);
  const sheath=new T.Mesh(casing,material(0x373c39));sheath.rotation.x=Math.PI/2;sheath.position.set(.17,1.18,.012);sample.add(sheath);
  for(const [x,y] of [[-.052,-.026],[.052,-.026],[0,.058]]) {
    const core=new T.Mesh(new T.CylinderGeometry(.041,.041,.044,16),material(0xb6753a,.7,.25));
    core.rotation.x=Math.PI/2;core.position.set(.17+x,1.18+y,.271);sample.add(core);
  }
  print(sample,-.25,1.059,.028,.29,.45,(g,w,h)=>{
    rule(g,0,0,w,h,'#eae6d9');rule(g,.023,.029,.24,.018,'#ff7900');
    type(g,'Câble',.02,.148,.073);type(g,'d’export',.02,.221,.060);rule(g,.02,.28,.25,.006,'#262822');
    type(g,'Coupe',.02,.345,.042);type(g,'reconstituée',.02,.398,.039);
  },0,-Math.PI/2);
  blockers.push({x:-3.43,z:-9.61,halfX:.46,halfZ:.31});
  // Small wall heading marks the workroom from the inventory table.
  print(group,-14.67,3.26,-16.408,4.2,1.25,(g,w,h)=>{
    type(g,'03   /   RÉSERVE',.05,.35,.22);rule(g,.05,.45,4,.015,'#393b35');type(g,'Inventaire',.04,1.04,.52);
  });
  const light=new T.DirectionalLight(0xfff2dd,2.04);
  light.position.set(-12,18,8);light.target.position.set(-2,0,-5);
  light.castShadow=true;light.shadow.mapSize.set(2048,2048);
  Object.assign(light.shadow.camera,{left:-22,right:22,top:21,bottom:-21,near:1,far:62});
  light.shadow.bias=-.00043;light.shadow.normalBias=.018;light.shadow.radius=3;
  scene.add(light,light.target);
  scene.add(new T.HemisphereLight(0xf7f8fb,0xb4b2a9,1.67));
  const fill=new T.DirectionalLight(0xe4eff7,.63);fill.position.set(8,7,-13);scene.add(fill);
  // The repeated fittings share a draw call whenever their material and pick target match.
  group.updateMatrixWorld(true);
  const batches=new Map();
  group.traverse(mesh=>{
    if(!mesh.isMesh || mesh.geometry!==cube) return;
    let ancestor=mesh;
    while(ancestor && !ancestor.userData.id) ancestor=ancestor.parent;
    const id=ancestor?.userData.id || '';
    const key=[mesh.material.uuid, mesh.castShadow, mesh.receiveShadow, id].join('/');
    if(!batches.has(key)) batches.set(key,{id,meshes:[]});
    batches.get(key).meshes.push(mesh);
  });
  for (const {id,meshes} of batches.values()) {
    if(meshes.length<2) continue;
    const first=meshes[0], batch=new T.InstancedMesh(cube,first.material,meshes.length);
    batch.castShadow=first.castShadow; batch.receiveShadow=first.receiveShadow;
    if(id) batch.userData.id=id;
    meshes.forEach((mesh,i)=>{batch.setMatrixAt(i,mesh.matrixWorld);mesh.removeFromParent();});
    batch.computeBoundingSphere();group.add(batch);
  }
  return {group,blockers,shadowAt(x,z,w,d){softShadow(group,x,z,w,d,.38);}};
}
