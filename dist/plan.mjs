import { rooms, pieces, roomFor } from './catalogue.mjs';

// Le plan reprend les unités de la scène. X croît vers la droite et Z vers le bas.
const areas = {
  hall:   {x:-11, z:-2.72, w:23.32, h:15.82, label:[-6.25,8.52]},
  energy: {x:-11, z:-16.55,w:13.36, h:13.83, label:[-2.82,-5.34]},
  health: {x:2.36,z:-16.55,w:9.96, h:13.83, label:[8.52,-5.34]},
  reserve:{x:-19.42,z:-16.55,w:8.42,h:13.72,label:[-15.15,-6.03]}
};
const displays = {
  paris:   [-7.90,-12.85, 2.50,1.55, .46,'A'],
  hornsea: [-5.72, -8.38, 3.46,2.08, .12,'B'],
  solar:   [-1.04,-13.85, 3.20,1.78,-.27,'C'],
  polio:   [ 5.54, -8.65, 2.50,1.55,-.10,'D'],
  malaria: [ 9.66,-12.81, 2.65,1.55,-.48,'E'],
  clinic:  [ 4.83,-13.90, 2.90,1.66, .12,'F']
};
const roomData = new Map(rooms.map(room=>[room.key,room]));

function roomShape(room,detailed) {
  const {x,z,w,h,label:[lx,lz]}=areas[room.key];
  const code=detailed ? room.short : room.code;
  return `<a href="#${room.key}" data-fp-room="${room.key}" aria-label="Rejoindre ${room.title}">
    <title>${room.code} · ${room.title}</title>
    <rect class="fp-floor" x="${x}" y="${z}" width="${w}" height="${h}"/>
    <text class="fp-room-name" x="${lx}" y="${lz}">${code}</text>
  </a>`;
}

function exhibitMarker(piece,detailed) {
  const [x,z,width,depth,angle,letter]=displays[piece.key];
  const plinth=`<rect class="fp-plinth" x="${-width/2}" y="${-depth/2}" width="${width}" height="${depth}" transform="rotate(${-angle*180/Math.PI})"/>`;
  if (!detailed) return `<g class="fp-block" transform="translate(${x} ${z})">${plinth}</g>`;
  return `<a href="#${piece.key}" data-fp-piece="${piece.key}" aria-label="Examiner ${piece.title}" transform="translate(${x} ${z})">
    <title>${piece.title} · ${piece.date}</title>
    <circle class="fp-hit" r="1.80"/>${plinth}
    <circle class="fp-tag" r=".83"/><text class="fp-letter" y=".035">${letter}</text>
  </a>`;
}

function walls() {
  // Traits interrompus aux trois seuils. Les deux ailes ouvrent sur le hall.
  return `<g class="fp-architecture" aria-hidden="true">
    <path class="fp-partition" d="M-19.42 -16.55H12.32V13.10H-11V-2.83H-19.42Z M-11 -16.55V-11.21 M-11 -7.67V-2.83 M2.36 -16.55V-2.72 M-11 -2.72H-6.60 M-.85 -2.72H2.60 M8.12 -2.72H12.32"/>
    <path class="fp-door" d="M-6.60 -2.72H-.85 M2.60 -2.72H8.12 M-11 -11.21V-7.67"/>
    <path class="fp-window" d="M-11 -.4V1.75 M-11 2.78V4.93 M-11 5.96V8.11 M-11 9.14V11.29"/>
    <g class="fp-shelves"><path d="M-18.95 -15.38v1.86m0 .64v1.86m0 3.39v1.86"/></g>
    <g transform="translate(-1.20 4.81) rotate(10.9)">
      <rect class="fp-furnishing" x="-1.94" y="-.42" width="3.88" height=".84"/>
      <path class="fp-furniture-line" d="M-1.94 -.15h3.88M-1.94 .15h3.88"/>
    </g>
    <rect class="fp-furnishing" x="3.45" y="2.58" width="2.68" height="1.25" transform="rotate(13.2 4.79 3.21)"/>
    <rect class="fp-furnishing" x="-16.74" y="-12.08" width="4.20" height="1.84" transform="rotate(-20.6 -14.64 -11.16)"/>
  </g>`;
}

function mapDrawing(detailed) {
  const counter=detailed ? `<a href="#counter" data-fp-piece="counter" aria-label="Rejoindre le compteur Énergie">
    <title>Compteur de l’aile Énergie</title><circle class="fp-hit" cx="-9.75" cy="-6.45" r="1.23"/>
    <path class="fp-counter" d="M-9.75 -7.09l.66 .64-.66 .64-.66-.64Z"/>
  </a>` : '';
  return `<svg class="fp-drawing" viewBox="-21.2 -18.4 35.4 33.25" role="group" aria-label="Plan des quatre espaces, vus du dessus">
    ${rooms.map(room=>roomShape(room,detailed)).join('')}
    ${walls()}
    ${pieces.map(piece=>exhibitMarker(piece,detailed)).join('')}
    ${counter}
    <g class="fp-visitor" hidden aria-hidden="true">
      <path class="fp-sight" d="M0 0L-1.24 -2.27Q0 -2.83 1.24 -2.27Z"/>
      <path class="fp-cursor" d="M0 -1.05L.69 .70L0 .41L-.69 .70Z"/>
    </g>
  </svg>`;
}

function indexRoom(room) {
  const row=piece=>`<li><a href="#${piece.key}" data-fp-index="${piece.key}">
    <span class="fp-index-key" aria-hidden="true">${displays[piece.key][5]}</span><span>${piece.title}</span>
  </a></li>`;
  const list=pieces.filter(p=>p.room===room.key);
  return `<div class="fp-index-room">
    <a class="fp-index-heading" href="#${room.key}" data-fp-index="${room.key}">
      <span class="fp-index-code">${room.code}</span> ${room.title}
    </a>
    ${list.length ? '<ul>'+list.map(row).join('')+(room.key==='energy' ? '<li><a href="#counter" data-fp-index="counter"><span class="fp-counter-key" aria-hidden="true"></span><span>Compteur de la salle</span></a></li>' : '')+'</ul>' : ''}
  </div>`;
}

function planMarkup(detailed) {
  return `<div class="fp ${detailed?'fp-detailed':'fp-compact'}">
    <figure class="fp-sheet">
      ${mapDrawing(detailed)}
      <figcaption class="fp-status"><span class="fp-status-mark" aria-hidden="true"></span><span data-fp-status></span></figcaption>
    </figure>
    ${detailed?'<nav class="fp-index" aria-label="Destinations sur le plan">'+rooms.map(indexRoom).join('')+'</nav>':''}
  </div>`;
}

// Les coordonnées suivent directement onPose, sans boucle d’animation supplémentaire.
export function mountPlan(container,{detailed=false,onNavigate}={}) {
  container.innerHTML=planMarkup(detailed);
  const marker=container.querySelector('.fp-visitor');
  const status=container.querySelector('[data-fp-status]');
  const destinations=Array.from(container.querySelectorAll('[data-fp-room],[data-fp-piece],[data-fp-index]'));
  let currentRoom, currentPlace, previousLabel;

  function update({place='hall',pose=null}={}) {
    const hasPose=pose && [pose.x,pose.z,pose.yaw].every(Number.isFinite);
    const room=roomData.get(hasPose && pose.room) ?? roomData.get(roomFor(place)) ?? roomData.get('hall');
    if (room.key!==currentRoom || currentPlace!==place) {
      for (const link of destinations) {
        const key=link.dataset.fpRoom || link.dataset.fpPiece || link.dataset.fpIndex;
        const isCurrent=roomData.has(key) ? key===room.key : key===place && roomFor(place)===room.key;
        link.classList.toggle('fp-current',isCurrent);
        if (isCurrent) link.setAttribute('aria-current','location');
        else link.removeAttribute('aria-current');
      }
      currentRoom=room.key;
      currentPlace=place;
    }
    const label=(hasPose?'Vous êtes ici · ':'Espace sélectionné · ')+room.title;
    if (label!==previousLabel) {
      status.textContent=label;
      status.parentElement.classList.toggle('fp-static',!hasPose);
      previousLabel=label;
    }
    if (hasPose) {
      marker.setAttribute('transform',`translate(${pose.x.toFixed(3)} ${pose.z.toFixed(3)}) rotate(${(pose.yaw*180/Math.PI).toFixed(2)})`);
      marker.removeAttribute('hidden');
    } else marker.setAttribute('hidden','');
  }

  function navigate(event) {
    const link=event.target.closest('a[href^="#"]');
    if (!link || !container.contains(link)) return;
    if (onNavigate && !event.defaultPrevented && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey && event.button===0) {
      event.preventDefault();
      event.stopPropagation();
      onNavigate(link.getAttribute('href').slice(1));
    } else if (link.namespaceURI==='http://www.w3.org/2000/svg') {
      // Un lien SVG exprime son fragment dans href.baseVal, contrairement aux ancres HTML.
      event.stopPropagation();
    }
  }
  container.addEventListener('click',navigate);
  update();
  return {update,dispose(){container.removeEventListener('click',navigate);container.replaceChildren();}};
}
