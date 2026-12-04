const commons = 'https://commons.wikimedia.org/wiki/File:';
const cc0 = {license:'CC0',licenseUrl:'https://creativecommons.org/publicdomain/zero/1.0/deed.fr'};

export const documents = [
  {
    key:'iphone', year:'2007', title:'Le premier iPhone', field:'Usages numériques', location:'San Francisco',
    alt:'Un iPhone de première génération vu de trois quarts sur un fond blanc.',
    caption:'Un écran presque nu, un bouton rond et une bordure métallique. Le 9 janvier 2007, Apple présente un téléphone sur lequel les doigts commandent aussi bien la musique que le navigateur web.',
    detail:'Observez la place laissée à l’écran. Le clavier apparaît seulement quand il faut écrire. Le même espace peut alors servir de clavier, de carte ou de page à lire.',
    author:'Carl Berkeley', license:'CC BY-SA 2.0', licenseUrl:'https://creativecommons.org/licenses/by-sa/2.0/deed.fr',
    source:commons+'IPhone_First_Generation_(cropped).jpg', edition:'Tirage d’après la version recadrée publiée sur Wikimedia Commons.',
    ref:'https://www.apple.com/newsroom/2007/01/09Apple-Reinvents-the-Phone-with-iPhone/',refLabel:'Apple · Présentation du 9 janvier 2007'
  },
  {
    key:'cop21', year:'2015', title:'Les mains levées de la COP21', field:'Diplomatie climatique',location:'Le Bourget',
    alt:'À la tribune de la COP21, des responsables lèvent ensemble les bras devant les délégations.',
    caption:'Le 12 décembre 2015, Arnaud Bouissou photographie la séance d’adoption de l’Accord de Paris. Sur la tribune, les bras se lèvent après des années de négociation.',
    detail:'Sur le mur, le nom de la conférence situe la scène. Dans l’aile Énergie, le feuillet du pupitre permet de lire ce que les délégations viennent d’adopter.',
    author:'Arnaud Bouissou – MEDDE', ...cc0,
    source:commons+'S%C3%A9ance_pleini%C3%A8re_de_la_COP21_pour_l%E2%80%99adoption_de_l%E2%80%99accord_de_Paris_2015.jpg',
    ref:'https://unfccc.int/fr/a-propos-des-ndcs/l-accord-de-paris',refLabel:'CCNUCC · L’Accord de Paris'
  },
  {
    key:'falcon',year:'2016',title:'Un retour en pleine mer',field:'Vol spatial',location:'Océan Atlantique',
    alt:'Le premier étage de Falcon 9 se pose debout sur une plateforme entourée d’eau, dans un nuage de fumée.',
    caption:'Le 8 avril 2016, une Falcon 9 envoie le vaisseau de ravitaillement Dragon vers la Station spatiale internationale. Son premier étage revient se poser sur une plateforme en mer.',
    detail:'Cherchez la silhouette verticale au milieu de l’océan. Ramener un étage intact permet de l’inspecter et prépare sa réutilisation pour un autre vol.',
    author:'SpaceX',...cc0,source:commons+'Falcon_9_first_stage_landing_on_Droneship.jpg',
    ref:'https://www.nasa.gov/image-article/dragon-falcon-9-lift-off-spacex-crs-8/',refLabel:'NASA · Mission de ravitaillement CRS-8'
  },
  {
    key:'webb',year:'2022',title:'Les miroirs de James Webb',field:'Astronomie',location:'Centre spatial Marshall',
    alt:'Six segments dorés du miroir de Webb forment un groupe d’hexagones au fond d’une chambre d’essai.',
    caption:'Ce cliché de 2011 montre six des dix-huit segments du miroir primaire avant des essais à très basse température. Onze ans plus tard, en juillet 2022, les premières images et données spectrales du télescope sont rendues publiques.',
    detail:'Les hexagones seront alignés pour fonctionner comme un seul miroir. Le tirage montre le travail d’essai sur Terre qui précède les observations dans l’espace.',
    author:'NASA/MSFC/David Higginbotham',license:'Domaine public (États-Unis)',licenseUrl:'https://commons.wikimedia.org/wiki/Template:PD-USGov-NASA',
    source:commons+'James_Webb_Primary_Mirror.jpg',ref:'https://science.nasa.gov/mission/webb/webb-mission-timeline/',refLabel:'NASA · Chronologie du télescope Webb'
  }
];
const docByKey = new Map(documents.map(doc=>[doc.key,doc]));
const img = doc => './assets/documents/'+doc.key+'.jpg';
export function printGrid() {
  return documents.map(d=>'<button type="button" class="photo-print" data-document="'+d.key+'"><img loading="lazy" decoding="async" src="'+img(d)+'" alt=""><span class="print-year">'+d.year+'</span><strong>'+d.title+'</strong><span class="print-field">'+d.field+'</span></button>').join('');
}
export function archiveSheet(key) {
  const d=docByKey.get(key);
  if (!d) return '';
  const i=documents.indexOf(d);
  return '<article class="archive-sheet"><figure><img src="'+img(d)+'" alt="'+d.alt+'"><figcaption>'+d.author+' · <a target="_blank" rel="noopener" href="'+d.licenseUrl+'">'+d.license+'</a></figcaption></figure>'
    +'<div class="archive-copy"><p class="eyebrow"><i></i>'+d.field+'</p><h2 class="dialog-title" id="dialog-title">'+d.title+'</h2><p class="archive-date">'+d.year+' <span>/</span> '+d.location+'</p><p>'+d.caption+'</p><p>'+d.detail+'</p>'
    +(d.key==='cop21'?'<a class="source" href="#paris">Rejoindre le pupitre de l’Accord de Paris</a>':'')
    +'<details class="photo-sources"><summary>Sources du document</summary><p><a href="'+d.source+'" target="_blank" rel="noopener">Notice photographique · Wikimedia Commons</a></p><p><a href="'+d.ref+'" target="_blank" rel="noopener">'+d.refLabel+'</a></p>'+(d.edition?'<p>'+d.edition+'</p>':'')+'</details>'
    +'</div></article><nav class="archive-browse" aria-label="Parcourir les photographies"><button type="button" data-document="'+documents[(i+documents.length-1)%documents.length].key+'">Précédente</button><span>'+(i+1)+' / '+documents.length+'</span><button type="button" data-document="'+documents[(i+1)%documents.length].key+'">Suivante</button></nav>';
}
