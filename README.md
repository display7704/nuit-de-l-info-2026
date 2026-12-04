# Musée des réussites de l’Humanité

Une visite en perspective de quatre espaces, avec six pièces manipulables et une enquête Data Detective. Three.js r170 est livré dans le projet. Un serveur HTTP local et un navigateur suffisent pour visiter le musée.

## Lancer la visite

Depuis ce dossier, lancer le serveur puis ouvrir [le musée](http://127.0.0.1:4176/).

```sh
python3 -m http.server 4176 --bind 127.0.0.1
```

## Parcours court pour le jury

1. Dans le hall, choisir **Énergie et climat** sur le plan, dans **Choisir une aile** ou directement sur le portique orange. Le trajet contourne le banc et s’arrête devant Hornsea 2.
2. Sélectionner **Hornsea 2**, tourner la manivelle et soulever le volet. **Pas de côté** contourne le socle jusqu’à la coupe du câble. Depuis cet angle, la nacelle et la porte du hall sont visibles.
3. À côté du compteur **3 réussites dans cette salle**, choisir **Vérifier ce résultat**, puis **Rejouer le doublon**. Comparer les fiches du rail et du tableau. Choisir une décision, saisir son motif et valider.
4. Rejouer avec l’autre décision puis recharger la page. Le **Registre des décisions** conserve les deux motifs et les résultats retenus. **Retour au compteur** ramène dans l’aile Énergie.

La **Visite guidée** relie Hornsea 2, le compteur, la malle de terrain et la clinique mobile. Le bouton **Collection** ouvre directement les six cartels. Les deux pièces prospectives portent leur date et la mention « Fiction prospective ».

## Apports de Mémoire 2046

L’archive fournie présente huit salles et 31 œuvres. Son guide lit les notices, sa minicarte suit la position du visiteur et sa chasse aux souvenirs garde une progression commune aux visites 2D et 3D. Ces idées ont été adaptées aux six pièces et aux gestes de notre exposition.

- **Plan** situe le visiteur et son orientation en direct. Les quatre salles, les six pièces et le compteur sont des destinations sélectionnables. Le mode texte présente également un index de liens.
- **Carnet** conserve une observation par pièce. À Hornsea, il faut tourner la manivelle et découvrir le câble pour recueillir la trace. Les observations et les étapes partielles se retrouvent après rechargement. Les deux pièces prospectives sont identifiées sur les feuillets.
- **Audioguide** propose onze pistes en français pour le hall, les ailes, les pièces, le compteur et la réserve. **Écouter** charge la narration de l’étape et surligne le paragraphe en cours. **Pause** et **Reprendre** conservent la position de lecture. Les MP3 sont livrés avec le musée, y compris pour la visite en mode texte.
- **Le fonds photographique** réunit le premier iPhone, la tribune de la COP21, le retour en mer de Falcon 9 et les essais des miroirs de James Webb. Dans le hall, **Voir l’accrochage en 3D** conduit face aux quatre tirages. Le pupitre de Paris donne également accès à la notice du cliché d’Arnaud Bouissou. Chaque photographie est accompagnée de son crédit, de sa licence et de ses sources.
- Le parquet du hall, le dallage des ailes et le plâtre des murs utilisent les textures Poly Haven sous CC0 fournies dans l’archive. La scénographie conserve les seuils orange et les lignes de vue vers les pièces.

Le carnet et le fonds documentaire ont leurs propres entrées. Le compteur Énergie continue de compter les trois identifiants de son catalogue.

Les narrations utilisent la voix française SIWIS de Piper. Le corpus de Junichi Yamagishi, Pierre-Edouard Honnet, Philip Garner et Alexandros Lazaridis est diffusé sous CC BY 4.0. [Fiche de la voix](https://huggingface.co/rhasspy/piper-voices/blob/v1.0.0/fr/fr_FR/siwis/medium/MODEL_CARD) · [Corpus SIWIS](https://doi.org/10.7488/ds/1705)

Pour réenregistrer les textes de `audio-textes.mjs`, installer `piper-tts==1.3.0` et `lameenc==1.8.1` dans un environnement Python, puis exécuter `python scripts/generer-audio.py chemin/vers/fr_FR-siwis-medium.onnx`. Le modèle de la version v1.0.0 et son fichier `.onnx.json` doivent être placés côte à côte. Le script régénère les MP3 et les repères de transcription. La visite utilise directement les pistes distribuées.

## Commandes

- Faire glisser la scène pour regarder autour de soi. Cliquer ou toucher une pièce pour l’examiner.
- Donner le focus à la scène pour marcher avec ZQSD ou WASD. Les flèches haut et bas avancent et reculent. Les flèches gauche et droite tournent la caméra. Dans **Déplacement**, un appui bref fait un pas de 70 cm ou une rotation de 30°. Maintenir le bouton permet de marcher ou de tourner en continu, puis de freiner au relâchement.
- Utiliser Tab, Entrée et les flèches des curseurs pour manipuler les objets et remplir le registre. **Mode texte** donne accès aux mêmes cartels, mécanismes et décisions.
- La préférence système de réduction des animations rend les trajets et les gestes instantanés. **Passer le trajet** permet aussi de rejoindre directement la destination.
- Le registre est conservé dans le stockage local du navigateur pour cette adresse. Les décisions concernent la copie de simulation. Le catalogue Énergie contient toujours trois pièces.

## Tests et distribution

Avec Node.js 18 ou ultérieur, ces commandes exécutent les tests du carnet, de l’inventaire et du mouvement puis contrôlent la syntaxe des modules et produisent la version statique dans `dist/`.

```sh
node --test *.test.mjs
node scripts/build.mjs
```

Les recettes de navigateur utilisent Playwright et Chrome avec un profil de test. L’adresse par défaut est celle du serveur ci-dessus. La variable `MUSEUM_URL` permet d’en choisir une autre. Avec le serveur en marche et les dépendances de développement installées, exécuter `npm run test:visite` pour la visite au clavier et les scénarios WebGL, `npm run test:enquete` pour les décisions au toucher et au clavier, `npm run test:enrichissements` pour le carnet, le plan, les photographies et la lecture, `npm run test:mouvement` pour les virages et les commandes de marche, puis `npm run captures` pour les vues du hall, de Hornsea et du rail.

Les cartels et leurs sources documentaires figurent dans `catalogue.mjs` et dans le menu **Sources et crédits**. Les documents du sujet et de la charte se trouvent dans `contexte/`. Seuls les fichiers nécessaires à l’application sont copiés dans la distribution.

## Recette réalisée

La visite a été ouverte depuis son point d’entrée HTTP dans Chrome. Les six pièces ont été manipulées au clavier, les quatre espaces parcourus et les deux faces du portique sélectionnées dans la scène. Les essais ont couvert le mouvement réduit, le passage d’une aile à l’autre en visite guidée, le démarrage sans WebGL et la reprise de la 3D après une perte de contexte.

Lors de la recette initiale de Data Detective, sur un écran tactile émulé de 375 × 812 pixels puis au clavier sur ordinateur, la simulation a produit quatre fiches dont deux `EC-HORNSEA`. L’application de la correction a retenu trois réussites. Un deuxième rejeu, laissé à vérifier avec un autre motif, en a retenu quatre. Après rechargement, les deux entrées du registre étaient présentes et le compteur de l’aile affichait trois réussites. Le test d’inventaire vérifie aussi l’unicité de la décision lors d’une double validation.

Sur la distribution enrichie, Chrome a permis de vérifier les gestes de Hornsea, le retour par le portique, la simulation sur le rail, les six traces conservées au rechargement, la position et la direction sur le plan, et la consultation des tirages avec leurs sources. Les commandes du carnet, du plan et du fonds photographique ont également été utilisées sur une vue tactile émulée de 375 × 812 pixels. La recette de l’audioguide décode les onze MP3, vérifie le signal de chaque paragraphe et exerce la pause, la reprise, le changement de piste et la lecture sur un navigateur dépourvu de synthèse vocale.

À 60 images par seconde, le plus grand changement de cap calculé sur le retour de Hornsea au hall est passé de 96,78° à 1,77° par image. Dans Chrome avec rendu logiciel, à 390 et 1120 px, les appels de dessin ont diminué d’environ 60 % sur ce trajet. Le test tactile vérifie aussi le pas de 70 cm, la marche continue et le freinage après relâchement.

Les captures proviennent de ces parcours dans Chrome.

- [Vue du hall](captures/hall.png)
- [Hornsea 2 de face](captures/hornsea-face.png) et [après le pas de côté](captures/hornsea-revers.png)
- [Les deux identifiants sur le rail en 3D](captures/rail-3d.png)
- [Réserve avec les fiches sources](captures/reserve-inventaire.png) et [enquête sur écran étroit](captures/mobile-enquete.png)

- [Accrochage des quatre tirages](captures/accrochage.png) et [notice de la COP21](captures/photo-cop21.png)
- [Plan interactif](captures/plan-interactif.png), [carnet de visite](captures/carnet.png) et [hall sur écran étroit](captures/accueil-mobile.png)
