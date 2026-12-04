export const rooms = [
  { key: 'hall', code: '00', title: 'Hall d’accueil', type: 'Orientation', short: 'Hall' },
  { key: 'energy', code: '01', title: 'Énergie et climat', type: '3 pièces', short: 'Énergie' },
  { key: 'health', code: '02', title: 'Santé et solidarités', type: '3 pièces', short: 'Santé' },
  { key: 'reserve', code: '03', title: 'Réserve d’inventaire', type: 'Data Detective', short: 'Réserve' }
];

export const pieces = [
  {
    key:'paris', id:'EC-PARIS', room:'energy', title:'Accord de Paris', date:'2015',
    kind:'Reconstitution', place:'Paris, France',
    text:'Sur le pupitre, un feuillet reprend l’article 2 de l’accord. Ce texte entre au musée pour l’engagement commun qu’il donne aux pays face au réchauffement.',
    sourceLabel:'CCNUCC · L’Accord de Paris', sourceUrl:'https://unfccc.int/fr/a-propos-des-ndcs/l-accord-de-paris',
    actions:[{key:'page',label:'Tourner le feuillet',back:'Refermer le feuillet',states:['Le feuillet repose sur le pupitre.','Adopté le 12 décembre 2015, l’accord vise à contenir le réchauffement nettement sous 2 °C et à poursuivre les efforts pour le limiter à 1,5 °C par rapport à l’ère préindustrielle.']}]
  },
  {
    key:'hornsea', id:'EC-HORNSEA', room:'energy', title:'Hornsea 2', date:'2022',
    kind:'Maquette de reconstitution', place:'Mer du Nord, Royaume-Uni',
    text:'À 89 km des côtes du Yorkshire, 165 éoliennes composent ce parc en mer, pleinement opérationnel en août 2022. La coupe du socle montre le travail souvent invisible qui relie leurs pales au réseau terrestre.',
    sourceLabel:'Ørsted · Mise en service de Hornsea 2', sourceUrl:'https://orsted.co.uk/media/newsroom/news/2022/08/hornsea-2-the-worlds-largest-windfarm-enters-full-operation',
    actions:[{key:'crank',label:'Tourner la manivelle',repeat:true,states:['La manivelle commande le rotor.','L’axe de la manivelle entraîne les trois pales autour du moyeu.']},{key:'flap',label:'Soulever le volet',back:'Rabattre le volet',states:['Le volet couvre la coupe du fond marin.','Sous le volet, le câble sous-marin poursuit sa route vers la terre.']}]
  },
  {
    key:'solar', id:'EC-SOLAIRE', room:'energy', title:'La boucle solaire des Hauts', date:'2041', fiction:true,
    kind:'Fiction prospective', place:'Les Hauts, La Réunion',
    text:'Dans cette maquette imaginée pour 2041, l’école, les maisons et l’atelier partagent l’énergie de leurs toits. La batterie rend visible ce que le village doit organiser ensemble quand un nuage passe.',
    actions:[{key:'cloud',label:'Déplacer le nuage',steps:2,stops:['Ciel dégagé','Sous le nuage'],states:['Les panneaux des toits alimentent les bâtiments et chargent la batterie.','Les toits passent à l’ombre. La batterie prend le relais pour l’école, les maisons et l’atelier.']}]
  },
  {
    key:'polio', id:'SS-POLIO', room:'health', title:'Un jalon contre le poliovirus sauvage', date:'2020',
    kind:'Reconstitution', place:'Région africaine de l’OMS',
    text:'La carte et le carnet évoquent les tournées de vaccination et de surveillance. Cette malle rend hommage aux équipes locales qui ont permis de documenter, village après village, un jalon de santé publique.',
    sourceLabel:'OMS Afrique · Certification du 25 août 2020',sourceUrl:'https://www.afro.who.int/news/africa-eradicates-wild-poliovirus',
    actions:[{key:'lid',label:'Ouvrir la malle',back:'Fermer la malle',states:['La malle de terrain est fermée.','La carte situe les pays de la Région africaine de l’OMS. Le carnet repose à côté.']},{key:'book',requires:'lid',label:'Feuilleter le carnet',back:'Refermer le carnet',states:['Le carnet de tournée est fermé.','Le 25 août 2020, les 47 États de la Région africaine de l’OMS sont certifiés exempts de poliovirus sauvage autochtone. Les équipes vaccinent, repèrent les cas suspects et transmettent les prélèvements aux laboratoires.']}]
  },
  {
    key:'malaria', id:'SS-PALU', room:'health', title:'Un vaccin contre le paludisme', date:'2021',
    kind:'Reconstitution', place:'Ghana, Kenya et Malawi',
    text:'Ce tiroir rassemble les trois pays où a été mené le programme pilote de vaccination. Il montre comment l’expérience des familles et des services de santé a éclairé une recommandation internationale.',
    sourceLabel:'OMS · Recommandation du 6 octobre 2021',sourceUrl:'https://www.who.int/fr/news/item/06-10-2021-who-recommends-groundbreaking-malaria-vaccine-for-children-at-risk',
    actions:[{key:'drawer',label:'Tirer le tiroir',steps:4,stops:['Fermé','Ghana','Kenya','Malawi'],states:['Le tiroir métallique est fermé.','Premier volet · Ghana. Les services de santé y introduisent le vaccin dans des zones pilotes.','Deuxième volet · Kenya. Les équipes suivent sa mise en œuvre dans les soins courants.','Troisième volet · Malawi. Le 6 octobre 2021, l’OMS recommande le RTS,S/AS01 pour les enfants des régions où la transmission du paludisme à P. falciparum est modérée ou forte.']}]
  },
  {
    key:'clinic', id:'SS-CLINIQUE', room:'health', title:'La clinique qui suit les saisons', date:'2043', fiction:true,
    kind:'Fiction prospective', place:'Circuit de villages imaginé',
    text:'Cette clinique mobile imaginée pour 2043 change de halte avec les saisons. Son itinéraire entre au musée parce que les habitantes et habitants participent aux décisions sur les lieux de soins.',
    actions:[{key:'awning',label:'Déplier l’auvent',back:'Replier l’auvent',states:['L’auvent est rangé contre la carrosserie.','L’auvent déployé crée un espace de consultation à l’ombre.']},{key:'stop',label:'Déplacer le repère',steps:3,stops:['Le marché','L’école','La place'],states:['Au marché, les vendeuses indiquent les jours où les familles peuvent se déplacer.','À l’école, les parents proposent une halte avant la saison des pluies.','Sur la place, le village et l’équipe de soins arrêtent ensemble le prochain passage.']}]
  }
];
export const energyCollection = pieces.filter(piece => piece.room === 'energy');
export const roomFor = key => pieces.find(piece => piece.key === key)?.room ?? (key === 'counter' ? 'energy' : key);
