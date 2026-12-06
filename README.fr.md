# Gladys IziLo Lorient

[English](README.md) · **Français** · [Deutsch](README.de.md) · [Español](README.es.md)

[![Licence : Apache-2.0](https://img.shields.io/badge/licence-Apache--2.0-blue.svg)](LICENSE)
[![Dernière version](https://img.shields.io/github/v/release/William-De71/gladys-izilo-lorient?sort=semver)](https://github.com/William-De71/gladys-izilo-lorient/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/William-De71/gladys-izilo-lorient/release.yml?branch=main&label=CI)](https://github.com/William-De71/gladys-izilo-lorient/actions/workflows/release.yml)
[![Gladys](https://img.shields.io/badge/Gladys-%E2%89%A5%205.3.0-2f6fb5)](https://gladysassistant.com)

![IziLo Lorient pour Gladys Assistant](cover.jpg)

Intégration externe [Gladys Assistant](https://gladysassistant.com) pour le **réseau IziLo**, les bus et bateaux de Lorient Agglomération (exploités par RATP Dev) : les prochains départs à vos arrêts, corrigés en temps réel, avec leur retard et les courses supprimées, et le trafic de vos lignes, avec scènes et widgets de tableau de bord. Elle lit l’open data officiel du réseau IziLo (GTFS et GTFS-RT, Licence Ouverte 2.0), sans compte ni clé.

Documentation utilisateur : [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

> Intégration communautaire, ni affiliée ni approuvée par le réseau IziLo, RATP Dev ou Lorient Agglomération.

## Fonctionnalités

- **Un appareil par arrêt suivi** (trois dans le formulaire, jusqu’à 10 de plus avec le bouton **Ajouter un arrêt**), saisi par son nom ou un identifiant de quai, et filtré par **ligne** et **direction** : prochain départ, attente des deux prochains départs, retard du prochain.
- **Un appareil par ligne suivie** (six au plus) : son état de trafic (normal, info trafic, perturbé, très perturbé) d’après les alertes du réseau IziLo, et les messages en cours.
- **Temps réel** : l’heure estimée et le retard des courses en cours ou sur le point de partir, les horaires théoriques sinon (signalés comme tels), les courses supprimées et les arrêts non desservis.
- **5 déclencheurs de scène**, **2 actions de scène** et **2 widgets de tableau de bord** (ci-dessous).
- **Une seule requête pour tous les arrêts suivis** : le temps réel de tout le réseau chaque minute par défaut (30 s à 5 min, toutes les 10 min la nuit quand rien n’est annoncé), les alertes toutes les 5 minutes, les horaires une fois par jour seulement s’ils ont changé (gardés dans `/data`).
- Boutons de configuration : tester la connexion, chercher un arrêt (identifiants de quais, lignes), ajouter / retirer / lister des arrêts, diagnostic.
- Quatre langues partout : anglais, français, allemand, espagnol.

## Fonctionnement

![Architecture : Gladys dialogue avec le conteneur de l’intégration, qui lit l’open data du réseau IziLo sur internet (illustration)](docs/assets/architecture.svg)

```mermaid
flowchart LR
  G[Gladys Assistant] <-->|REST /api/integration/v1/* + WebSocket| I[gladys-izilo-lorient container]
  I -->|HTTPS, no key| A[www.data.gouv.fr<br/>GTFS zip]
  I -->|HTTPS, no key| R[feed-rdla-lorient.ratpdev.com<br/>trip updates]
  I -->|HTTPS, no key| P[proxy.transport.data.gouv.fr<br/>alerts]
  I --- D[(/data<br/>timetable zip, lines, stops, events seen)]
```

Au démarrage, l’intégration télécharge les horaires (le zip GTFS, 3,5 Mo, par le lien stable de data.gouv.fr) et les garde dans `/data` ; les jours suivants elle les redemande avec `If-Modified-Since` et ne télécharge qu’une nouvelle version. Elle lit les lignes (`routes.txt`, dans l’ordre du réseau : les lignes structurantes T1a à T5, les navettes Navette 1 et 2, les bateaux B1 à B5, puis les bus 10 à 367, circuits scolaires compris) et réunit les quais d’un même nom au même endroit en un arrêt (`stops.txt` : « Gare d'Echanges » réunit ses quais « Quai A » à « Quai D » ; « Kerihuel » existe à quatre endroits, donc quatre arrêts, « kerihuel » à « kerihuel-4 »). Elle résout ensuite ce que vous avez saisi : « N1 » est la ligne Navette 1, « bateau 4 » le bateau B4, « merville » l’arrêt Merville, « MERV1 » l’arrêt de ce quai. Du zip, elle extrait les départs des arrêts suivis sur huit jours (`stop_times.txt` est décompressé en flux et lu ligne à ligne, sans jamais garder ses 4,4 Mo en mémoire). Sur sa propre minuterie, elle lit les mises à jour de courses de tout le réseau (une requête quel que soit le nombre d’arrêts) et corrige chaque départ de sa course avec l’estimation du quai ; toutes les 5 minutes, elle lit les alertes. Chaque lecture est comparée à la précédente pour lancer les déclencheurs de scène.

```mermaid
sequenceDiagram
  participant U as User
  participant G as Gladys
  participant I as Integration
  participant A as Open data of IziLo
  I->>A: GTFS zip (once a day, If-Modified-Since)
  I->>G: discovered devices (stops, lines)
  U->>G: creates "IziLo Merville (T2 → Parc des Expositions)"
  G->>I: device-created
  loop every minute (real time), 5 minutes (alerts)
    I->>A: trip updates (whole network), alerts
    A-->>I: GTFS-RT feeds
    I->>G: states (next departure, waits, delay, traffic)
    I->>G: scene events (leaving soon, cancelled, disrupted, new message…)
  end
  G->>I: widget-get / scene action
  I-->>G: content from the last reading (read again if older than 90 s)
```

### Transport

Cloud uniquement (`"transports": ["cloud"]`) : le catalogue affiche le badge cloud. L’intégration contacte `www.data.gouv.fr` / `s3.eu-west-1.amazonaws.com` (files.orchestra.ratpdev.com) (horaires), `feed-rdla-lorient.ratpdev.com` (temps réel) et `proxy.transport.data.gouv.fr` (alertes). Il n’existe pas d’accès local, donc pas de bouton « Préférer la connexion locale ».

## Appareils et fonctionnalités

| Appareil                        | Fonctionnalité              | Catégorie / type             | Valeurs                                                                          |
| ------------------------------- | --------------------------- | ---------------------------- | -------------------------------------------------------------------------------- |
| IziLo \<arrêt\>                 | Prochain passage            | `text` / `text`              | « T2 → Parc des Expositions · 3 min (+2 min de retard) »                         |
| IziLo \<arrêt\>                 | Attente, attente du suivant | `duration` / `integer`       | 0 … 180 min                                                                      |
| IziLo \<arrêt\>                 | Retard du prochain passage  | `duration` / `integer`       | 0 … 120 min                                                                      |
| IziLo ligne T2, IziLo bateau B4 | Trafic                      | `text` / `text`              | « Trafic perturbé : Ligne B4 : Travaux embarcadère de Gâvres du 19/10 au 18/12 » |
| IziLo ligne T2, IziLo bateau B4 | Infos trafic en cours       | `counter-sensor` / `integer` | 0 … 20                                                                           |

Sans départ dans les trois heures, l’arrêt donne le premier départ du matin, avec son jour (« T2 → Parc des Expositions · demain 06:10 (théorique) ») ; le retard n’est publié que pour un départ suivi en temps réel.

## Déclencheurs, actions et widgets

![Les deux widgets : les prochains départs à Merville et le trafic des lignes (illustration générée, pas une capture d’écran)](docs/assets/widgets.fr.png)

**Déclencheurs de scène** (une fois par transition ; la première lecture sert de référence et ne déclenche rien) :

- **Départ bientôt** : un départ d’un arrêt suivi part dans 2, 3, 5, 10, 15 ou 20 minutes, sur son estimation en temps réel. Filtres : arrêt, minutes.
- **Départ supprimé** : une course de l’heure à venir d’un arrêt suivi est supprimée ou ne le dessert pas. Filtre : arrêt.
- **Ligne perturbée** : une ligne suivie devient perturbée ou très perturbée. Filtre : ligne.
- **Fin de perturbation** : plus aucune perturbation en cours sur la ligne. Filtre : ligne.
- **Nouveau message trafic** : le réseau IziLo publie une alerte sur une ligne suivie, en cours ou à venir. Filtres : ligne, type (information, perturbation, forte perturbation).

**Actions de scène** : **prochains départs** d’un arrêt (ligne, destination, attente, heure, temps réel ou non, retard, le suivant, une phrase) et **trafic d’une ligne** (état, messages, dernier message, une phrase).

**Widgets** : **Départs IziLo** (un arrêt suivi, plusieurs dans une liste, ou n’importe quel arrêt saisi dans les réglages) et **Trafic IziLo** (les lignes suivies, celles saisies, ou les lignes structurantes T1a, T1b, T2, T3, T4 et T5 par défaut).

Exemples :

- Quand **le T2 part de Merville dans 5 minutes** → vous envoyer une notification sur votre téléphone.
- Quand **le bateau B4 est perturbé** → envoyer `{{triggerEvent.data.summary}}` dans un message.
- Chaque jour de semaine à 7 h 30 → **lire les prochains départs** de la Gare d'Echanges et faire dire le `summary` par l’enceinte de la cuisine.

## Prérequis

- Gladys Assistant **5.3.0** ou plus récent (widgets et déclencheurs de scène des intégrations externes, mots-clés et pays du catalogue de Gladys 5.3). Les instances plus anciennes ne peuvent pas installer l’intégration.
- Rien d’autre : l’open data du réseau IziLo ne demande ni compte ni clé.

## Installation

- **Depuis le store** de Gladys (Intégrations → Intégrations externes), en un clic, une fois indexée.
- **Depuis l’URL du dépôt** : `https://github.com/William-De71/gladys-izilo-lorient`.
- **Mode développeur** : construisez l’image en local (`docker build -t gladys-izilo-lorient .`) et installez-la depuis Gladys.

## Configuration

| Champ                 | Description                                                                                                                                                                  |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Arrêt (1 à 3)         | Un nom tel qu’écrit à l’arrêt (« Merville », « Gare d'Echanges ») ou un identifiant de quai (« MERV1 ») ; un nom présent à plusieurs endroits par son code (« kerihuel-2 »). |
| Ligne                 | « T2 », « ligne T4a », « 40E », « B4 » ou « bateau 4 », « Navette 1 » ou « N1 » (« T1 » seul est ambigu : T1a ou T1b). Vide : toutes les lignes de l’arrêt.                  |
| Direction             | Des mots de la destination : « Parc des Expositions », « Les Pins \| Kerguillette ». Vide : les deux.                                                                        |
| Lignes suivies        | Six au plus, séparées par des virgules : « T1a, T2, B4, Navette 1 ».                                                                                                         |
| Lecture du temps réel | 30 s, 1 min (par défaut), 2 min ou 5 min.                                                                                                                                    |
| Langue des textes     | Noms des appareils, résumés et sorties des scènes.                                                                                                                           |

Boutons : **Tester la connexion**, **Chercher un arrêt** (identifiants de quais et lignes de chaque arrêt trouvé), **Ajouter un arrêt**, **Retirer un arrêt**, **Lister les arrêts** (les arrêts au-delà des trois du formulaire, gardés dans la configuration de Gladys) et **Diagnostic** (écrit les arrêts, lignes, horaires gardés, derniers départs, erreurs et requêtes dans l’onglet Journaux).

## Utilisation

1. Saisissez un à trois arrêts — davantage avec **Ajouter un arrêt** — (avec leur ligne et leur direction si vous le souhaitez) et les lignes à suivre, puis enregistrez.
2. Dans l’onglet **Découvrir**, créez les appareils « IziLo … ».
3. Ajoutez les widgets **Départs IziLo** et **Trafic IziLo** à un tableau de bord, et construisez des scènes avec les déclencheurs ci-dessus.

## Développement

```bash
npm install
npm test                       # node --test, ne touche jamais le réseau
npm run lint && npm run format:check
npx github:GladysAssistant/integration-store . --skip-image-check
scripts/build-cover.sh         # cover.jpg depuis docs/assets/cover.svg
docs/illustrations/render.sh   # docs/assets/widgets.<lang>.png
node .github/scripts/release.mjs next
```

En local, le SDK lit `GLADYS_HOST_API_URL`, `GLADYS_INTEGRATION_TOKEN` et `GLADYS_INTEGRATION_SELECTOR` ; `IZILO_GTFS_URL`, `IZILO_TRIP_UPDATES_URL` et `IZILO_ALERTS_URL` dirigent l’intégration vers d’autres sources (un simulateur) ; `DEBUG=gladys-integration-sdk` affiche les journaux du SDK et vérifie chaque contenu de widget. Les tests utilisent de vraies données ouvertes du réseau IziLo, réduites (`test/fixtures/`, Licence Ouverte 2.0) : le zip est construit et les flux encodés par `test/helpers/fixtures.js`. Les règles du projet sont dans [CLAUDE.md](CLAUDE.md).

## Processus de release

![Pipeline de release (illustration)](docs/assets/release-pipeline.svg)

Chaque fusion sur `main` lance la CI, puis calcule la version d’après les [Conventional Commits](https://www.conventionalcommits.org/) depuis le dernier tag : `feat` → mineure, `fix` / `perf` → correctif, `!` ou `BREAKING CHANGE` → majeure (une mineure avant 1.0.0) ; `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build` seuls ne publient rien. La section du changelog est générée, le tag poussé, l’image multi-architecture construite, puis `main` reçoit le commit de release, la GitHub Release est créée et un dernier job vérifie l’image publique, le validateur du store et le topic.

- Le titre de la pull request devient le commit squash, puis la ligne du changelog : écrivez-le en anglais, pour l’utilisateur (`pr-title.yml` le vérifie). N’éditez jamais `CHANGELOG.md` à la main.
- La 1.0.0 est une décision : Actions → Release → Run workflow avec `release-as: 1.0.0`. `dry-run` montre la version et les notes sans rien publier.
- **Branche protégée** : des rulesets imposent une pull request sur `main` et verrouillent les tags `v*` ; seuls le mainteneur et les deploy keys passent. La release pousse avec la deploy key de l’environnement `release` (secret `RELEASE_DEPLOY_KEY`, `main` seulement) : un run lancé depuis une autre branche ne l’obtient jamais. `build.yml` et `github-release.yml` ne démarrent pas sur un tag : la release les appelle, ou lancez-les à la main (Actions → Run workflow, avec `version` pour l’image) pour terminer une release.
- Après la première release, rendez public le paquet `ghcr.io` (Package settings → Change visibility), sinon Gladys ne peut pas le télécharger.

## Dépannage

Voir [docs/fr.md](docs/fr.md#dépannage). Signalez les problèmes avec les versions de Gladys et de l’intégration, l’arrêt ou la ligne concernés, et les lignes du bouton **Diagnostic**.

## Contribuer

Issues et pull requests bienvenues. Lancez `npm run format:check && npm run lint && npm test` avant d’ouvrir une pull request, et gardez inchangés tous les identifiants externes et clés stockées (voir [CLAUDE.md](CLAUDE.md)).

## Sécurité

Voir [SECURITY.md](SECURITY.md) : signalez les vulnérabilités en privé. L’intégration n’a besoin d’aucun secret : elle ne lit que des données ouvertes publiques, et tourne en lecture seule, sous un utilisateur non root, dans son conteneur.

## Captures à venir

Les images ci-dessus sont des illustrations, pas des captures d’écran. Les vraies captures iront dans `docs/assets/screenshots/` (PNG, 1280 × 800) : `configuration.png`, `discovery.png`, `device.png`, `scene.png`.

## Licence

[Licence Apache 2.0](LICENSE) — voir aussi [NOTICE](NOTICE). Les horaires, le temps réel et les alertes sont des données ouvertes du réseau IziLo sous [Licence Ouverte 2.0 (Etalab)](https://www.etalab.gouv.fr/licence-ouverte-open-licence/), source : Lorient Agglomération, IziLo, Licence Ouverte 2.0 ([jeu de données](https://transport.data.gouv.fr/datasets/horaires-theoriques-du-reseau-izilo-format-gtfs-de-lorient-agglomeration)) ; les widgets affichent la source et l’heure de chaque lecture. Merci à la documentation et au SDK de Gladys, et à Lorient Agglomération de publier ces données en temps réel.
