import * as T from './vendor/three.module.js';

// Portables et maquettes sont assemblés autour d'une origine au pied de la pièce.
// Leur face de présentation regarde le visiteur suivant l'axe +Z.
const orange = '#ff7900', ink = '#232522', paper = '#f2eee2', ivory = '#e2e1d6';
const timber = '#a58058', ply = '#c2a883', steel = '#8d938e', graphite = '#454b49';
const materials = new Map(), prints = new Map();
const cube = new T.BoxGeometry(1, 1, 1), drum = new T.CylinderGeometry(.5,.5,1,24);
const ball = new T.SphereGeometry(.5,16,12), panel = new T.PlaneGeometry(1,1);
function finish(tint) {
  if (!materials.has(tint)) materials.set(tint, new T.MeshStandardMaterial({color:tint, roughness:.83, metalness:tint===steel?.36:.02}));
  return materials.get(tint);
}
function part(parent, geometry, material, x=0,y=0,z=0, w=1,h=1,d=1) {
  const mesh = new T.Mesh(geometry, typeof material==='string' ? finish(material) : material);
  mesh.position.set(x,y,z); mesh.scale.set(w,h,d); parent.add(mesh);
  mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}
const box=(p,w,h,d,x,y,z,c)=>part(p,cube,c,x,y,z,w,h,d);
const cyl=(p,w,h,d,x,y,z,c)=>part(p,drum,c,x,y,z,w,h,d);
const ellipsoid=(p,w,h,d,x,y,z,c)=>part(p,ball,c,x,y,z,w,h,d);
function pivot(p,x,y,z) { const g=new T.Group(); g.position.set(x,y,z); p.add(g); return g; }
function rod(p,a,b,diam,color) {
  const axis=new T.Vector3().fromArray(b).sub(new T.Vector3().fromArray(a));
  const r=cyl(p,diam,axis.length(),diam,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,color);
  r.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),axis.normalize()); return r;
}
function pipe(p,points,width,color) { for(let i=1;i<points.length;i++) rod(p,points[i-1],points[i],width,color); }
function printMaterial(key,width,height,draw) {
  if (prints.has(key)) return prints.get(key);
  const canvas=document.createElement('canvas'); canvas.width=width; canvas.height=height;
  draw(canvas.getContext('2d'),width,height);
  const map=new T.CanvasTexture(canvas); map.colorSpace=T.SRGBColorSpace; map.anisotropy=4;
  const mat=new T.MeshBasicMaterial({map,side:T.DoubleSide, toneMapped:false}); prints.set(key,mat); return mat;
}
function text(ctx,value,x,y,size,color=ink,bold=false,maxWidth=Infinity) {
  ctx.font=`${bold?'700':'400'} ${size}px "Helvetica Neue", Arial, sans-serif`; ctx.fillStyle=color;
  ctx.fillText(value,x,y,Number.isFinite(maxWidth)?maxWidth:100000);
}
function sign(p,w,h,x,y,z,lines,{bg=paper,fg=ink,bar=false}={}) {
  const ratio=w/h, width=768, height=Math.max(64,Math.round(width/ratio));
  const key=JSON.stringify([lines,bg,fg,bar,ratio]);
  const mat=printMaterial(key,width,height,(c,W,H)=>{
    c.fillStyle=bg; c.fillRect(0,0,W,H); if(bar){c.fillStyle=orange;c.fillRect(0,0,W,.045*H);}
    const left=Math.max(W*.05,H*.09), space=H*.83/lines.length;
    lines.forEach((v,i)=>text(c,v,left,H*.07+space*(i+.79),space*(i===0?.73:.62),fg,i===0,W-left*1.6));
  });
  const face=part(p,panel,mat,x,y,z,w,h,1); face.castShadow=false; return face;
}
function flatPrint(p,w,d,x,y,z,lines,opts) { const face=sign(p,w,d,x,y,z,lines,opts); face.rotation.x=-Math.PI/2; return face; }
function blockBase(p,w,d,tag,name,{foot=.72,caption='Reconstitution'}={}) {
  const skirt=box(p,w*.89,.11,d*.87,0,.065,0,ink);
  box(p,w,foot-.13,d,0,(foot+.11)/2,0,'#b4b1a3');
  box(p,w+.026,.055,d+.026,0,foot,0,ply);
  box(p,w,.009,d,0,foot+.032,0,paper);
  sign(p,w*.66,.17,-w*.105,foot*.59,d/2+.003,[name,caption],{bg:'#d9d6cb'});
  sign(p,.37,.17,w*.385,foot*.59,d/2+.004,[tag],{bg:ink,fg:paper});
  return skirt;
}
function extrude(points,thickness) {
  const shape=new T.Shape(); points.forEach(([x,y],i)=>i?shape.lineTo(x,y):shape.moveTo(x,y)); shape.closePath();
  return new T.ExtrudeGeometry(shape,{depth:thickness,bevelEnabled:false,curveSegments:2});
}
function tapered(radiusTop,radiusBase,height) { return new T.CylinderGeometry(radiusTop,radiusBase,height,32); }

// L'épaisseur, la corde et le déport varient le long d'une pale, y compris au pied.
function rotorBlade() {
  const sections=[[0,.05,.040,0],[.12,.044,.034,-.006],[.24,.088,.032,-.022],[.47,.10,.028,-.045],[.88,.070,.019,-.082],[1.21,.041,.013,-.118],[1.47,.006,.003,-.15]];
  const positions=[],indices=[];
  for(const [y,width,depth,offset] of sections){
    const profile=[[-1,0],[-.50,.84],[.16,1],[1,.12],[.5,-.51],[-.4,-.54]];
    for (const [px,pz] of profile) positions.push(px*width+offset,y,pz*depth+.035*y*y);
  }
  for(let i=0;i<sections.length-1;i++) for(let j=0;j<6;j++) {
    const a=6*i+j,b=6*i+(j+1)%6; indices.push(a,b,a+6,b,b+6,a+6);
  }
  const geo=new T.BufferGeometry(); geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setIndex(indices); geo.computeVertexNormals(); return geo;
}
const blade=rotorBlade();
function hornsea(g) {
  const w=3.12,d=1.54;
  box(g,w-.16,.095,d-.13,0,.055,0,ink);
  box(g,w,.30,d,0,.246,0,'#b39874');
  box(g,w,.058,d,0,.407,0,ink);
  box(g,w,.19,d,0,.530,0,'#688482');
  box(g,w,.019,d,0,.633,0,'#9bafaa');
  // Deux coupes imprimées sont solidaires du socle, le câble parcourt ses strates.
  const cutMat=printMaterial('hornsea-strata',1024,180,(c,W,H)=>{
    c.fillStyle='#95836b';c.fillRect(0,0,W,H);
    for(const [i,tint] of ['#b2a084','#c4af8d','#a39276','#7f735f','#9a8265'].entries()){
      c.fillStyle=tint;c.beginPath();c.moveTo(0,H);
      for(let x=0;x<=W;x+=8)c.lineTo(x,(10+i*28)+10*Math.sin(x*.012+i*.78)+4*Math.cos(x*.033+i));
      c.lineTo(W,H);c.fill();
    }
    c.strokeStyle='#e7d4ae';c.lineWidth=1;
    for(let i=0;i<370;i++){const x=((i*547)%1021),y=((i*127)%173);c.beginPath();c.moveTo(x,y);c.lineTo(x+2+(i%6),y-1);c.stroke();}
  });
  part(g,panel,cutMat,0,.242,d/2+.004,w,.30,1);
  // Fines courbes de niveau, sérigraphiées sur le dessus aquatique.
  const surface=printMaterial('hornsea-water',1024,512,(c,W,H)=>{
    c.fillStyle='#829c99';c.fillRect(0,0,W,H);
    for(let i=0;i<19;i++){c.strokeStyle=i%4===0?'#afc2b9':'#90a9a2';c.lineWidth=i%4===0?2:1.2;c.beginPath();
      for(let x=0;x<=W;x+=8){const y=11+i*29+6*Math.cos(x*(.011+i*.0001)+i*.35);if(x===0)c.moveTo(x,y);else c.lineTo(x,y);};c.stroke();}
  });
  part(g,panel,surface,0,.644,0,w,d,1).rotation.x=-Math.PI/2;
  const mx=-.24,mz=-.05;
  cyl(g,.22,.28,.22,mx,.756,mz,'#e1aa48'); cyl(g,.28,.045,.28,mx,.883,mz,graphite);
  part(g,tapered(.060,.101,2.035),'#ecece5',mx,1.897,mz);
  for(let j=0;j<4;j++) cyl(g,.194-.012*j,.009,.194-.012*j,mx,1.025+j*.40,mz,'#bec3bf');
  rod(g,[mx-.056,.677,mz+.102],[mx-.056,.872,mz+.102],.012,ink);
  rod(g,[mx+.035,.677,mz+.102],[mx+.035,.872,mz+.102],.012,ink);
  for(let i=0;i<5;i++) box(g,.102,.008,.012,mx-.01,.697+i*.032,mz+.104,paper);
  // Nacelle facettée, flanc démontable avec grille et accès technique.
  const nacelle=extrude([[-.092,-.088],[.089,-.088],[.117,-.048],[.113,.055],[.072,.104],[-.072,.104],[-.117,.066],[-.118,-.048]],.43);
  part(g,nacelle,ivory,mx,2.95,mz-.265);
  for(let i=0;i<6;i++) box(g,.007,.086,.013,mx+.119,2.958,mz-.21+i*.027,graphite);
  box(g,.123,.060,.014,mx,2.955,mz-.270,graphite); box(g,.085,.011,.078,mx,3.057,mz-.01,'#b2b6af');
  const rotor=pivot(g,mx,2.955,mz+.195);
  ellipsoid(rotor,.248,.248,.199,0,0,.006,'#eeeee8');
  for(let i=0;i<3;i++){const hub=pivot(rotor,0,0,.005); hub.rotation.z=Math.PI*2*i/3;
    cyl(hub,.089,.129,.089,0,.113,0,'#c7ccc5'); part(hub,blade,'#eeeee8',0,.135,0);}
  const coupled=pivot(g,-1.13,.91,.56); box(g,.30,.31,.23,-1.13,.766,.49,graphite);
  const axle=cyl(coupled,.072,.16,.072,0,0,.085,steel); axle.rotation.x=Math.PI/2;
  box(coupled,.056,.184,.042,0,.080,.158,orange);
  const grip=cyl(coupled,.062,.14,.062,0,.175,.206,orange); grip.rotation.x=Math.PI/2;
  // Volet à charnière et logement gravé dans la coupe de mer.
  box(g,.79,.011,.40,.817,.650,.21,'#454e48');
  pipe(g,[[.445,.671,.24],[.61,.671,.18],[.78,.671,.20],[.95,.671,.28],[1.16,.671,.24]],.035,orange);
  const hatch=pivot(g,.815,.681,.002);
  box(hatch,.81,.032,.407,0,0,.206,'#a8b7ae');box(hatch,.19,.035,.038,0,.028,.358,orange);
  for(const x of [-.3,.3]) {const h=cyl(hatch,.046,.09,.046,x,0,.012,ink);h.rotation.z=Math.PI/2;}
  flatPrint(hatch,.46,.15,0,.018,.212,['Câble d’export'],{bg:'#a8b7ae'});
  sign(g,1.00,.162,-.91,.52,d/2+.005,['Hornsea 2 · 2022','Maquette de reconstitution'],{bg:ink,fg:paper});
  sign(g,.48,.115,1.17,.515,d/2+.006,['Fond marin'],{bg:'#d8d1b6'});
  return {crank:(v)=>{rotor.rotation.z=.21+v*Math.PI*4.62;coupled.rotation.z=-v*Math.PI*2.7;},flap:v=>hatch.rotation.x=-1.52*v};
}

function paris(g) {
  blockBase(g,2.28,1.38,'2015','Accord de Paris');
  const desk=pivot(g,0,.88,.01);desk.rotation.x=.22;
  box(desk,1.65,.085,.92,0,0,0,timber);box(desk,1.59,.061,.05,0,.063,.428,ply);
  for(const x of [-.64,.64]) {box(g,.084,.25,.14,x,.85,-.29,graphite);box(g,.084,.13,.14,x,.80,.30,graphite);}
  const book=pivot(desk,0,.054,0);book.rotation.y=-.065;
  box(book,1.294,.047,.76,0,0,0,'#44483e');
  for(const x of [-.31,.31]){box(book,.605,.057,.704,x,.041,0,'#d7cdb5');box(book,.602,.012,.697,x,.076,0,paper);}
  flatPrint(book,.519,.565,-.313,.084,-.014,['Accord de Paris','12 décembre 2015','Reconstitution'],{bg:paper});
  flatPrint(book,.514,.572,.314,.085,0,['Adopté à Paris','12 décembre 2015','Nettement sous 2 °C','Poursuivre les efforts vers 1,5 °C','Source · CCNUCC'],{bg:paper,bar:true});
  const leaf=pivot(book,.006,.09,0);box(leaf,.610,.009,.690,.305,0,0,paper);
  flatPrint(leaf,.50,.53,.30,.006,-.03,['Accord de Paris','Conférence des Parties','Tourner le feuillet'],{bg:paper});
  box(leaf,.067,.012,.16,.590,.005,.16,orange);
  return {page:v=>leaf.rotation.z=v*3.035};
}

function landscape(g,levels,w,d) {
  const footprint=[[-.5,-.35],[-.36,-.48],[-.13,-.45],[.05,-.50],[.35,-.43],[.50,-.22],[.47,.20],[.33,.45],[.07,.42],[-.14,.49],[-.43,.34],[-.47,.09]];
  levels.forEach(([factor,y,colour,dx,dz])=>{const contour=extrude(footprint.map(([x,z])=>[x*w*factor,-z*d*factor]),.055);
    const level=part(g,contour,colour,dx,y,dz); level.rotation.x=-Math.PI/2;});
}
function building(g,x,z,w,h,d,tint,roof,{panels=true,rotation=0}={}) {
  const hse=pivot(g,x,0,z); hse.rotation.y=rotation;
  box(hse,w,h,d,0,h/2,0,tint);
  const pitch=.40, rise=Math.tan(pitch)*d/2;
  const gable=extrude([[-d/2,0],[0,rise],[d/2,0]],w); const attic=part(hse,gable,tint,-w/2,h,0);attic.rotation.y=Math.PI/2;
  for(const side of [-1,1]){
    const r=pivot(hse,0,h+rise*.52,side*d*.254);r.rotation.x=side*pitch;
    box(r,w+.036,.016,d*.57,0,0,0,roof);
    if(panels && side===1){const pw=(w-.046)/3;for(let i=0;i<3;i++)box(r,pw-.007,.01,d*.41,-pw+i*pw,.015,-.004,'#394d51');}
  }
  for(const i of [-1,1])box(hse,w*.16,h*.24,.009,i*w*.30,h*.53,d*.5,'#485254');
  box(hse,w*.14,h*.58,.011,0,h*.29,d*.5,graphite);
  return hse;
}
function solar(g) {
  blockBase(g,2.54,1.52,'2041','La boucle solaire des Hauts',{caption:'Fiction prospective · 2041'});
  const land=pivot(g,0,.763,0);
  landscape(land,[[1,0,'#afa28a',0,0],[.90,.045,'#c2af8c',-.015,-.01],[.77,.088,'#aaa98a',-.045,-.02]],2.46,1.42);
  const town=pivot(land,0,.143,0);
  building(town,-.45,-.22,.55,.24,.31,paper,'#b4b7aa',{rotation:.04});
  building(town,.37,-.20,.42,.26,.34,'#cebea7','#aaa99a',{rotation:-.09});
  building(town,-.67,.22,.28,.16,.23,ivory,'#aeb1a8',{rotation:-.12});
  building(town,-.24,.24,.25,.15,.23,'#d9cbb6','#949f98');
  const battery=box(town,.24,.24,.19,.328,.12,.199,graphite);
  const batteryLevel=box(town,.152,.058,.014,.328,.14,.300,orange);
  sign(town,.22,.059,.328,.075,.298,['Batterie'],{bg:graphite,fg:paper});
  const panels=[];
  town.traverse(mesh=>{if(mesh.material===finish('#394d51'))panels.push(mesh);});
  box(town,.032,.04,.014,.418,.14,.3,ink);
  const feed=pivot(town,0,.008,0);
  pipe(feed,[[.32,0,.285],[.32,0,.39],[-.67,0,.39],[-.67,0,.33]],.018,orange);
  pipe(feed,[[-.24,0,.39],[-.24,0,.345]],.018,orange);
  pipe(feed,[[.32,0,.39],[.76,0,.39],[.76,0,-.17],[.57,0,-.17]],.018,orange);
  pipe(feed,[[-.08,0,.39],[-.08,0,-.15],[-.18,0,-.15]],.018,orange);
  sign(town,.26,.073,-.45,.077,-.055,['ÉCOLE'],{bg:paper});
  sign(town,.26,.072,.372,.075,-.023,['ATELIER'],{bg:ply});
  // Coulisseau de scénographie sur lequel se déplace la silhouette du nuage.
  rod(town,[-1.02,0,-.52],[-1.02,.960,-.52],.029,graphite);
  rod(town,[1.02,0,-.52],[1.02,.960,-.52],.029,graphite);
  rod(town,[-1.03,.96,-.52],[1.03,.96,-.52],.024,steel);
  const weather=pivot(town,0,.78,-.503);box(weather,.042,.20,.035,0,.112,0,orange);
  const cloudGeo=extrude([[-.275,-.07],[-.32,-.02],[-.30,.052],[-.24,.095],[-.17,.092],[-.13,.17],[-.037,.19],[.04,.161],[.093,.097],[.16,.125],[.23,.09],[.25,.04],[.30,.007],[.295,-.048],[.25,-.074]],.048);
  part(weather,cloudGeo,paper,0,0,.018);box(weather,.10,.053,.08,0,.18,-.008,orange);
  return {cloud:v=>{
    weather.position.x=.75-1.19*v;batteryLevel.scale.x=.152-.062*v;feed.visible=v>.33;
    battery.material=finish(v>.33?'#465347':graphite);
    for(const roof of panels)roof.material=finish(v>.5?'#2a3739':'#394d51');
  }};
}

function mapOfAfrica() {
  return printMaterial('WHO-Africa-field-map',768,425,(c,W,H)=>{
    c.fillStyle='#ded9bf';c.fillRect(0,0,W,H);
    c.strokeStyle='#c2bfa5';c.lineWidth=1;
    for(let i=0;i<24;i++){c.beginPath();c.moveTo(i*35,0);c.lineTo(i*35,H);c.stroke();}
    for(let j=0;j<14;j++){c.beginPath();c.moveTo(0,j*35);c.lineTo(W,j*35);c.stroke();}
    const coords=[[.22,.13],[.33,.09],[.45,.11],[.53,.14],[.61,.14],[.68,.37],[.79,.44],[.85,.40],[.80,.51],[.72,.60],[.68,.70],[.67,.81],[.55,.93],[.49,.92],[.44,.79],[.43,.67],[.37,.54],[.31,.51],[.28,.45],[.16,.46],[.10,.40],[.07,.31],[.12,.21]];
    c.beginPath();coords.forEach(([x,y],i)=>i?c.lineTo(22+x*438,y*H):c.moveTo(22+x*438,y*H));c.closePath();c.fillStyle='#829281';c.fill();
    c.beginPath();c.ellipse(382,H*.736,8,21,.43,0,Math.PI*2);c.fill();
    c.fillStyle=ink;c.fillRect(452,48,3,308);text(c,'CARNET',480,97,32,ink,true);text(c,'DE TERRAIN',480,139,32,ink,true);
    text(c,'Afrique',480,194,27);text(c,'Périmètre certifié',480,261,23,ink,true);text(c,'47 États de la Région',480,292,22);text(c,'africaine de l’OMS',480,323,22);text(c,'25 août 2020',480,367,24,ink,true);
  });
}
function polio(g) {
  blockBase(g,2.26,1.42,'2020','Un jalon contre le poliovirus sauvage');
  const casework=pivot(g,0,.807,0);casework.rotation.y=-.065;
  const w=1.52,d=.86,rim='#4b5148',caseColor='#797a63';
  box(casework,w,.28,d,0,.14,0,caseColor); box(casework,w+.014,.031,d+.014,0,.284,0,rim);
  box(casework,w-.054,.018,d-.05,0,.310,0,'#b9ad89');
  for(const x of [-.54,.54]){
    box(casework,.074,.27,d+.01,x,.145,0,'#929681');box(casework,.125,.11,.022,x,.22,d/2+.011,graphite);
    box(casework,.065,.044,.03,x,.250,d/2+.018,steel);
  }
  pipe(casework,[[-.154,.18,.435],[-.154,.18,.49],[.154,.18,.49],[.154,.18,.435]],.038,ink);
  const lid=pivot(casework,0,.325,-d/2);box(lid,w,.094,d,0,.047,d/2,caseColor);
  box(lid,w-.07,.014,d-.07,0,-.006,d/2,'#bdb595');
  const map=part(lid,panel,mapOfAfrica(),0,-.016,d/2,1.29,.708,1);map.rotation.x=Math.PI/2;
  for(const x of [-.54,.54]){box(lid,.074,.012,d+.006,x,.10,d/2,'#969783');box(lid,.115,.065,.028,x,.032,d,orange);}
  flatPrint(lid,.59,.22,0,.101,.43,['ÉQUIPES DE TERRAIN','Tournées · 2020'],{bg:'#c9c4a8'});
  // Carnet posé à droite dans le fond de la malle ; la couverture ouvre sur le relevé.
  const notebook=pivot(casework,.05,.319,.025);notebook.rotation.y=.07;
  box(notebook,.64,.029,.525,.20,0,0,timber);
  flatPrint(notebook,.594,.487,.201,.016,0,['25 août 2020','47 États de la Région africaine','de l’OMS certifiés exempts de','poliovirus sauvage autochtone','Tournées des équipes locales'],{bg:paper});
  const jacket=pivot(notebook,-.125,.030,0);box(jacket,.645,.016,.53,.322,0,0,'#354743');
  flatPrint(jacket,.487,.30,.32,.010,0,['Carnet de tournée','Équipes locales'],{bg:'#354743',fg:paper});
  box(jacket,.056,.013,.105,.63,.009,.12,orange);
  for(let i=0;i<4;i++){const pencil=cyl(casework,.023,.34,.023,-.54+i*.045,.329,.053,i%2?timber:'#b9814e');pencil.rotation.z=.09;pencil.rotation.x=-1.52;}
  return {lid:v=>lid.rotation.x=-1.84*v,book:v=>jacket.rotation.z=v*3.00};
}

function malaria(g) {
  blockBase(g,2.40,1.48,'2021','Un vaccin contre le paludisme');
  const filing=pivot(g,0,.758,-.146),metal='#a6afa8';
  // Caisson ouvert sur l'avant, traverses et glissières visibles.
  box(filing,1.69,.035,.68,0,.015,0,graphite);box(filing,1.69,.046,.68,0,.435,0,metal);
  for(const x of [-.823,.823]) box(filing,.045,.43,.68,x,.22,0,metal);
  box(filing,1.60,.41,.026,0,.219,-.332,graphite);
  for(let i=0;i<5;i++)box(filing,.22,.006,.02,-.606,.46,-.20+i*.047,graphite);
  flatPrint(filing,.70,.286,.274,.46,.014,['Programme pilote','Reconstitution'],{bg:'#d8dbd2'});
  const carriage=pivot(filing,0,.038,0);
  box(carriage,1.60,.033,.615,0,.037,.01,graphite);
  for(const x of [-.785,.785])box(carriage,.021,.111,.631,x,.083,.01,steel);
  box(carriage,1.628,.361,.048,0,.186,.333,metal);
  sign(carriage,.66,.14,-.27,.190,.360,['Vaccination','Programme pilote'],{bg:paper});
  pipe(carriage,[[.27,.21,.359],[.27,.21,.409],[.52,.21,.409],[.52,.21,.359]],.035,orange);
  const cards=[];
  ['Ghana','Kenya','Malawi'].forEach((country,i)=>{
    const hinge=pivot(carriage,(i-1)*.505,.094,.180);cards.push(hinge);
    box(hinge,.47,.439,.017,0,.218,0,paper);
    sign(hinge,.44,.304,0,.257,.012,[country,'Programme pilote'],{bg:paper,bar:true});
    box(hinge,.335,.012,.044,0,0,0,steel);
  });
  const answer=pivot(filing,0,.47,-.26);
  box(answer,.86,.325,.023,0,.161,0,ink);
  sign(answer,.83,.297,0,.164,.015,['6 octobre 2021','Recommandation de l’OMS'],{bg:ink,fg:paper,bar:true});
  return {drawer:v=>{
    carriage.position.z=.51*v; cards.forEach((card,i)=>{const a=T.MathUtils.clamp(v*3-i,0,1);card.rotation.x=-1.54+1.50*a;card.position.y=.094+.18*a;});
    answer.scale.y=.001+.999*T.MathUtils.smoothstep(v,.83,1);
  }};
}

function clinic(g) {
  blockBase(g,2.54,1.53,'2043','La clinique qui suit les saisons',{caption:'Fiction prospective · 2043'});
  const diorama=pivot(g,0,.756,0);
  box(diorama,2.38,.037,1.34,0,.023,0,'#c4b897');
  const road=[[-1.11,.048,.29],[-.72,.048,.38],[-.23,.048,.46],[.20,.048,.36],[.66,.048,.41],[1.08,.048,.25]];
  pipe(diorama,road,.045,'#91886d');
  const van=pivot(diorama,-.11,.047,-.20); van.rotation.y=-.13;
  box(van,1.22,.09,.43,.04,.173,0,graphite);
  box(van,.92,.411,.45,.18,.413,0,paper);
  box(van,.96,.035,.48,.18,.64,0,'#cdd0bf');
  const cabBody=extrude([[-.62,.220],[-.62,.37],[-.57,.412],[-.52,.548],[-.335,.563],[-.259,.536],[-.259,.220]],.431);
  part(van,cabBody,ivory,0,0,-.218);
  const glazing=extrude([[-.543,.414],[-.507,.522],[-.343,.528],[-.343,.414]],.008);
  part(van,glazing,'#576969',0,0,.215);part(van,glazing,'#576969',0,0,-.226);
  box(van,.027,.063,.425,-.622,.313,0,ink);
  for(const z of [-.157,.157])box(van,.016,.048,.066,-.637,.369,z,'#ddd0a0');
  for(const x of [-.45,.397])for(const z of [-.214,.214]) {
    const tyre=cyl(van,.235,.092,.235,x,.137,z,ink);tyre.rotation.x=Math.PI/2;
    const hub=cyl(van,.115,.099,.115,x,.137,z,steel);hub.rotation.x=Math.PI/2;
  }
  box(van,.366,.30,.013,.265,.419,.233,'#a8b7aa');box(van,.011,.30,.020,.268,.419,.239,paper);
  sign(van,.30,.116,-.094,.450,.238,['CLINIQUE','MOBILE'],{bg:paper});
  box(van,.866,.1,.036,.16,.598,.246,graphite);
  const canopy=pivot(van,.16,.605,.263), fabric=box(canopy,.85,.016,.39,0,-.045,.195,'#dfa56a');
  const valance=box(canopy,.85,.05,.014,0,-.071,.39,orange);
  const posts=[];
  for(const x of [-.395,.395]) posts.push(box(canopy,.016,.482,.017,x,-.313,.39,steel));
  const stops=[[-.88,.17],[.13,.53],[.91,.29]];
  for(let i=0;i<stops.length;i++) {const [x,z]=stops[i];cyl(diorama,.155,.013,.155,x,.064,z,ink);cyl(diorama,.104,.018,.104,x,.07,z,paper);}
  const marker=pivot(diorama,0,.078,0);cyl(marker,.10,.032,.10,0,.017,0,orange);cyl(marker,.02,.22,.02,0,.127,0,graphite);
  box(marker,.123,.082,.016,.049,.222,0,orange);
  ['Marché','École','Place'].forEach((stop,i)=>flatPrint(diorama,.28,.104,stops[i][0],.061,stops[i][1]+.122,[stop],{bg:'#c4b897'}));
  return {awning:v=>{
    const reach=.052+.34*v;fabric.scale.z=reach;fabric.position.z=reach/2;fabric.rotation.x=.14;
    valance.position.z=reach;valance.position.y=-.046-.037*v;
    for(const post of posts){post.position.z=reach;post.scale.y=.023+.47*v;post.position.y=valance.position.y-post.scale.y/2;}
  },stop:v=>{
    const ix=Math.min(1,Math.floor(v*2)), mix=v*2-ix;
    marker.position.x=T.MathUtils.lerp(stops[ix][0],stops[ix+1][0],mix);
    marker.position.z=T.MathUtils.lerp(stops[ix][1],stops[ix+1][1],mix);
  }};
}

function reserve(g) {
  const tabletop=1.00,w=3.92,d=1.64;
  for(const x of [-1.76,1.76]){
    box(g,.088,.98,.088,x,.50,-.65,graphite);box(g,.088,.98,.088,x,.50,.65,graphite);
    box(g,.094,.08,1.33,x,.25,0,graphite);
  }
  for(const z of [-.64,.64]) box(g,3.55,.14,.08,0,.901,z,graphite);
  box(g,w,.082,d,0,tabletop,0,timber);box(g,w,.014,d,0,tabletop+.052,0,ply);
  box(g,3.61,.043,.31,0,1.086,-.213,graphite);
  for(const z of [-.33,-.105]) {
    rod(g,[-1.80,1.133,z],[1.80,1.133,z],.043,steel);
    for(const x of [-1.79,1.79])box(g,.067,.112,.14,x,1.116,z,ink);
  }
  // Bac à doublons en tôle pliée, ouvert sur le haut. Le registre est à sa gauche.
  const basket=pivot(g,1.20,1.068,.43);
  box(basket,.98,.022,.49,0,0,0,graphite);
  for(const x of [-.47,.47]) box(basket,.022,.115,.48,x,.056,0,steel);
  for(const z of [-.238,.238])box(basket,.96,.115,.024,0,.056,z,steel);
  sign(basket,.59,.08,0,.063,.253,['Bac des doublons'],{bg:ink,fg:paper});
  const register=pivot(g,-.95,1.09,.446); register.rotation.y=.085;
  box(register,.81,.052,.456,0,0,0,graphite);box(register,.777,.022,.419,.01,.038,0,paper);
  flatPrint(register,.72,.354,.015,.05,0,['Registre des décisions','Réserve d’inventaire'],{bg:paper,bar:true});
  const hook=pivot(g,0,1.878,-.245);
  const crossbar=box(hook,1,.030,.037,0,0,0,orange);
  const claws=[];
  for(const pos of [-.5,.5]){
    const claw=pivot(hook,pos,0,0);claws.push(claw);
    box(claw,.028,.112,.035,0,-.055,0,orange);box(claw,.028,.03,.10,0,-.103,.034,orange);
  }
  const cards=[];let phase='catalogue',lastKey='';
  function updateCardTexture(slot,entry,isDuplicate){
    const title=entry.title || entry.id, id=entry.id;
    const key=JSON.stringify(['inventory-card',title,id,isDuplicate]);
    const m=printMaterial(key,680,484,(c,W,H)=>{
      c.fillStyle=paper;c.fillRect(0,0,W,H);
      c.fillStyle=isDuplicate?orange:'#b4b1a3';c.fillRect(0,0,W,72);
      text(c,isDuplicate?'Doublon':'Fiche de catalogue',33,51,38,ink,true,W-56);
      text(c,id,30,192,87,ink,true,W-58);
      c.fillStyle=ink;c.fillRect(32,231,W-64,5);
      text(c,title,32,325,51,ink,false,W-64);
      text(c,'Aile Énergie et climat',32,418,34,ink,false,W-64);
    });
    slot.face.material=m;
  }
  function slotAt(i){
    if(cards[i]) return cards[i];
    const carrier=pivot(g,0,1.138,-.17);box(carrier,.183,.072,.16,0,.03,0,ink);
    const sheet=pivot(carrier,0,.064,.016);
    box(sheet,.765,.535,.019,0,.277,0,'#d7cdb5');
    const face=part(sheet,panel,finish(paper),0,.278,.012,.757,.529,1);face.castShadow=false;
    const slot={carrier,sheet,face,from:new T.Vector3(),to:new T.Vector3(),angleFrom:0,angleTo:0,elapsed:1,duration:.64};cards.push(slot);return slot;
  }
  function advance(dt,instant=false){
    for(const card of cards){
      if(!card.carrier.visible)continue;
      card.elapsed=instant?card.duration:Math.min(card.duration,card.elapsed+dt);
      const v=T.MathUtils.smoothstep(card.elapsed,0,card.duration);
      card.carrier.position.lerpVectors(card.from,card.to,v);
      card.sheet.rotation.x=T.MathUtils.lerp(card.angleFrom,card.angleTo,v);
    }
  }
  function setInventory(state,instant=false){
    if (!state?.entries) return;
    const rows=state.entries;
    const key=JSON.stringify([state.phase,rows.map(r=>[r.id,r.title])]);
    if (key===lastKey) { if(instant)advance(0,true);return; }
    const fresh=lastKey==='' || (state.phase==='simulation' && phase!=='simulation');
    lastKey=key;phase=state.phase;
    const dup=state.duplicateId || 'EC-HORNSEA';
    const matches=rows.reduce((arr,row,i)=>row.id===dup?[...arr,i]:arr,[]);
    const linked=matches.length>1;
    const inBin=phase==='corrected'&&state.bin?.length>0;
    const spacing=.862,centre=(rows.length-1)/2;
    rows.forEach((entry,i)=>{
      const card=slotAt(i), isDuplicate=entry.id===dup&&linked;
      updateCardTexture(card,entry,isDuplicate);card.carrier.visible=true;
      const x=(i-centre)*spacing;
      if(fresh){card.carrier.position.set(x,1.138,-.22);card.sheet.rotation.x=-.30;}
      card.from.copy(card.carrier.position);card.angleFrom=card.sheet.rotation.x;
      card.to.set(x,1.138,-.22);card.angleTo=-.17;
      if(isDuplicate && !inBin){card.to.x+=i===matches[0]?.058:-.058;card.to.z+=.105;}
      if(inBin&&i===matches.at(-1)) {card.to.set(1.20,1.116,.665);card.angleTo=-1.52;}
      card.elapsed=instant?card.duration:0;
    });
    for(let i=rows.length;i<cards.length;i++)cards[i].carrier.visible=false;
    hook.visible=linked&&!inBin;
    if(hook.visible){
      const left=cards[matches[0]].to.x,right=cards[matches.at(-1)].to.x;
      crossbar.scale.x=right-left;hook.position.x=(left+right)/2;hook.position.z=-.234;
      hook.position.y=1.822;claws[0].position.x=(left-right)/2;claws[1].position.x=(right-left)/2;
    }
    advance(0,instant);
  }
  hook.visible=false;
  return {setInventory,advance};
}

const stations={paris,hornsea,solar,polio,malaria,clinic};
const durations={page:.36,crank:1.55,flap:.47,cloud:.6,lid:.62,book:.37,drawer:.84,awning:.6,stop:.50};

export function createExhibit(id) {
  const group=new T.Group();group.name=id;group.userData.exhibitId=id;group.userData.id=id;
  if(id==='reserve'){
    const parts=reserve(group);
    return {group,act(){},update(dt,reduced=false){parts.advance(dt,reduced);},inventory:parts.setInventory};
  }
  const builder=stations[id];if(!builder)throw new Error(`Pièce inconnue : ${id}`);
  const poses=builder(group), tracks={};
  for(const [name,pose] of Object.entries(poses)) {
    tracks[name]={pose,from:0,to:0,value:0,elapsed:durations[name],duration:durations[name]};pose(0);
  }
  function step(track,dt,instant=false){
    track.elapsed=instant?track.duration:Math.min(track.duration,track.elapsed+dt);
    track.value=T.MathUtils.lerp(track.from,track.to,T.MathUtils.smoothstep(track.elapsed,0,track.duration));
    track.pose(track.value);
  }
  function act(name,value,instant=false){
    const track=tracks[name]; if(!track || !Number.isFinite(value))return;
    track.from=track.value;
    track.to=name==='crank' && value>0 ? Math.max(track.value,track.to)+1 : T.MathUtils.clamp(value,0,1);
    track.elapsed=0;
    step(track,0,instant);
  }
  return {group,act,update(dt,reduced=false){
    for(const track of Object.values(tracks))if(track.elapsed<track.duration)step(track,dt,reduced);
  },inventory(){}};
}
