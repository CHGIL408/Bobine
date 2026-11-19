# Bobine

[![Tests](https://github.com/CHGIL408/Bobine/actions/workflows/tests.yml/badge.svg)](https://github.com/CHGIL408/Bobine/actions/workflows/tests.yml)
[![Synchronisation des séances](https://github.com/CHGIL408/Bobine/actions/workflows/sync-showtimes.yml/badge.svg)](https://github.com/CHGIL408/Bobine/actions/workflows/sync-showtimes.yml)

**Bobine** est une application web qui rassemble les films à l'affiche et les séances des cinémas de Québec. Les horaires sont synchronisés chaque jour depuis Google, et les fiches de films viennent de TMDB.

## Sommaire

- [Fonctionnalités](#fonctionnalités)
- [Stack technique](#stack-technique)
- [Architecture](#architecture)
- [Démarrage rapide](#démarrage-rapide)
- [Configuration](#configuration)
- [Synchronisation des séances](#synchronisation-des-séances)
- [API REST](#api-rest)
- [Tests et qualité](#tests-et-qualité)
- [Scripts](#scripts)
- [Licence](#licence)

## Fonctionnalités

### Design
- Style « immersif » : fond noir de salle, les images et les affiches des films font le décor, or pour les notes et les formats, Inter très gras pour les titres.
- Le film en vedette s'affiche en grand, le texte posé sur son image ; la page d'un film reprend son image en fond, assombrie.
- Sur téléphone, la navigation est une barre d'onglets flottante en verre dépoli, en bas de l'écran (zone sûre de l'iPhone respectée).
- Animations courtes et utiles seulement (appui, panneau, fondu des images), réduites quand le système le demande.

### Accueil
- Films ayant au moins une séance à venir. Le mieux noté est mis en vedette avec sa prochaine séance, et il figure aussi en tête de la liste.
- Filtres par jour, par heure, par cinéma et par format de salle (Standard, UltraAVX, IMAX, DBOX…), sans menu déroulant : les jours en cases, une règle des heures de 10 h à 23 h dont le curseur or dit « Dès 19 h 30 » (au quart d'heure, aussi aux flèches du clavier ; tout à gauche = toute heure ; une séance après minuit compte dans la soirée de la veille), les cinémas en cartes avec leur adresse, les formats en pastilles or. Recherche par titre et filtre par genre dans un menu déroulant (avec « Favoris »), à côté du tri.
- Sur téléphone, l'accueil s'ouvre sur l'image du film en vedette, sous le logo, et les films défilent en carrousel d'affiches. Les filtres s'ouvrent dans un panneau qui monte du bas, avec les mêmes contrôles (jours et cinémas défilent de côté) ; le bouton **Filtres** indique combien sont actifs.
- Tri de la liste par note ou de A à Z.
- Prochaines heures de chaque film ; seuls les formats spéciaux (IMAX, DBOX, UltraAVX…) sont nommés à côté de l'heure. Une même heure jouée dans deux cinémas n'apparaît qu'une fois.
- **Bientôt à l'affiche** : les 12 prochaines sorties au Canada les plus attendues selon TMDB.
- **Bobine, c'est quoi ?** : en bas de l'accueil, une phrase sur le but du site et quatre repères (horaires relevés chaque matin, avec les noms des cinémas tirés des données ; fiches et notes ; la page Ce soir ; favoris sans compte).
  - Chaque film ouvre sa propre page sur le site : résumé, bande-annonce et date de sortie, sans favori ni séances avant sa sortie.
  - Les films qui ont déjà des séances sont exclus.
  - La liste est gardée 6 h en cache côté serveur.

### Page d'un film
- Fiche complète : date de sortie en salle au Canada, réalisation, distribution, note TMDB, notes IMDb et Rotten Tomatoes (via OMDb, si connues), chacune avec sa marque (tomate fraîche à 60 % et plus, éclaboussure verte en dessous, comme sur Rotten Tomatoes) et résumé.
- Bande-annonce YouTube, chargée au clic via `youtube-nocookie`.
- Séances à venir groupées par jour puis par cinéma, à l'heure de Québec.
- Ajout d'une séance à l'agenda par un fichier `.ics`. La fin est estimée à la durée du film plus 15 min de bandes-annonces.
- Lien **Réserver** vers le site du cinéma et bouton **Partager** (menu natif du téléphone, sinon copie du lien).

### Ce soir (`/ce-soir`)
- Toutes les séances de maintenant à minuit, avec l'heure qu'il est : une affiche par film, toutes de la même taille, dans l'ordre de leur première séance.
- Sous l'affiche : le titre (deux lignes au plus), la prochaine séance en grand avec son format, « dans 1 h 50 · Odeon Beauport », puis « et 6 autres ce soir ». Quand la séance est dans moins de 30 min, « dans 15 min » se pose en or sur l'affiche. La prochaine séance de la page est en or. Toutes les heures sont sur la page du film, que la carte ouvre.
- Des puces filtrent par cinéma, avec le nombre de séances de chacun.
- Une séance commencée depuis 15 min au plus ne s'affiche que si le film n'en a pas d'autre (« A commencé il y a 12 min »).
- Grille d'affiches sur ordinateur, deux par rangée au téléphone.
- S'il ne reste rien ce soir, les premières séances du lendemain s'affichent.
- Une page restée ouverte après minuit se met à jour toute seule.

### Cinémas
- Cineplex Odeon Beauport, Cineplex IMAX aux Galeries de la Capitale et Cineplex Odeon Ste-Foy.
- Itinéraire, lien vers cineplex.com et affiches des films à l'affiche aujourd'hui, ou à défaut la prochaine séance.
- **Trier par distance** :
  - La position est demandée au navigateur et n'est jamais envoyée au serveur.
  - Un avertissement s'affiche si elle n'est connue qu'à plus de 2 km près.
  - Les coordonnées des cinémas ont été vérifiées sur OpenStreetMap.

### Favoris
- Bouton sur la page d'un film et onglet **Favoris** sur l'accueil.
- Gardés dans le navigateur (`localStorage`), sans compte.

### Conditions et confidentialité (`/conditions`)
- Conditions d'utilisation et politique de confidentialité sur une même page, liées depuis le pied de page avec le copyright.
- Le pied de page cite les sources : TMDB (avec la mention exigée par son API), OMDb pour les notes IMDb et Rotten Tomatoes (données sous licence CC BY-NC 4.0, qui demande de citer la source) et Google via SerpApi pour les horaires.
- La politique décrit ce que le site garde (favoris dans le navigateur, position jamais envoyée) et les services tiers contactés.

### Administration (`/admin`)
- Page non liée dans le menu, protégée par la clé `ADMIN_API_KEY`. La clé n'est gardée que dans l'onglet ouvert.
- Ajout d'un film par son identifiant TMDB : titre, résumé, affiche et note sont récupérés automatiquement.
- Suppression d'un film et de ses séances.

## Stack technique

| Couche       | Technologies                                                                 |
|--------------|------------------------------------------------------------------------------|
| Frontend     | Vue 3 (Composition API), Vite, Vue Router, Pinia, Axios                      |
| Backend      | Node.js, Express 5, MongoDB avec Mongoose                                    |
| Données      | [TMDB](https://www.themoviedb.org) pour les fiches, [OMDb](https://www.omdbapi.com) pour les notes IMDb et Rotten Tomatoes, [SerpApi](https://serpapi.com) pour les horaires Google |
| Tests        | Vitest et Vue Test Utils (frontend), `node:test` (backend)                   |
| CI/CD        | GitHub Actions : tests à chaque push, synchronisation quotidienne des séances |
| Hébergement  | Frontend sur Vercel, API sur Render                                          |

## Architecture

```
backend/
  src/
    models/            Schémas Mongoose (films, cinémas, séances)
    routes/            Routes REST
    services/tmdb.js   Client TMDB (fiches, date de sortie au Canada, prochaines sorties)
    services/omdb.js   Notes IMDb et Rotten Tomatoes (OMDb)
    syncShowtimes.js   Synchronisation quotidienne des séances
frontend/
  src/
    views/             Pages (accueil, film, ce soir, cinémas, conditions, administration)
    components/        Composants partagés
    stores/            État Pinia (favoris)
    utils/             Dates à l'heure de Québec, agenda .ics, géolocalisation…
.github/workflows/     Tests et synchronisation quotidienne
```

**Date de sortie** : Bobine retient la sortie en salle au Canada. À défaut, elle prend celle des États-Unis, qui est presque toujours la même, puis la date mondiale de TMDB. La même règle sert pour la page d'un film et pour « Bientôt à l'affiche ».

## Démarrage rapide

**Prérequis** :
- Node.js `^20.19.0` ou `>=22.12.0`
- Une base MongoDB
- Un jeton d'accès TMDB
- Une clé SerpApi, seulement pour synchroniser les séances

### Backend

```sh
cd backend
npm install
cp .env.example .env   # puis remplir les variables (voir Configuration)
npm run dev            # http://localhost:3000
```

> `npm run seed` charge des données de démonstration. **Attention** : il vide d'abord les films, les cinémas et les séances.

### Frontend

```sh
cd frontend
npm install
npm run dev            # http://localhost:5173
```

Par défaut, le frontend appelle l'API déployée (`https://bobine-backend.onrender.com/api`). Pour utiliser le backend local, créez `frontend/.env.local` (ignoré par git) :

```sh
VITE_API_URL=http://localhost:3000/api
```

## Configuration

Variables du fichier `backend/.env` :

| Variable          | Rôle                                                                                         |
|-------------------|----------------------------------------------------------------------------------------------|
| `PORT`            | Port de l'API (3000 par défaut)                                                              |
| `MONGODB_URI`     | Chaîne de connexion MongoDB, **avec le nom de la base** (`…mongodb.net/bobine?…`)            |
| `TMDB_API_KEY`    | « API Read Access Token » de TMDB (la longue chaîne `eyJ…`), et non la courte « API Key »    |
| `SERPAPI_API_KEY` | Clé SerpApi, utilisée par `npm run sync-showtimes`                                           |
| `OMDB_API_KEY`    | Clé gratuite [OMDb](https://www.omdbapi.com/apikey.aspx) (formule FREE, 1 000 requêtes/jour), utilisée par la synchro, `npm run fill-scores` et les fiches des prochaines sorties. Facultative : sans elle, pas de notes IMDb ni Rotten Tomatoes |
| `ADMIN_API_KEY`   | Clé exigée pour toute écriture (`POST`, `DELETE`). Sans elle, les écritures sont refusées   |

Pour générer une clé d'administration :

```sh
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

En production, ces variables se définissent dans les variables d'environnement de Render.

## Synchronisation des séances

`npm run sync-showtimes` (dans `backend/`) fonctionne ainsi :

1. Une recherche Google par cinéma via SerpApi donne les horaires des 7 prochains jours.
2. Chaque titre est retrouvé sur TMDB. Le film est créé en base s'il n'y est pas encore : fiche en français, résumé anglais si le français manque. Si `OMDB_API_KEY` est définie, les notes IMDb et Rotten Tomatoes des films déjà en base sont rafraîchies à chaque synchro (une requête OMDb par film).
3. Les séances à venir du cinéma sont remplacées, sans les doublons renvoyés par Google.

**Notes IMDb et Rotten Tomatoes** : elles viennent d'[OMDb](https://www.omdbapi.com), à partir de l'identifiant IMDb que donne TMDB. Pour les remplir d'un coup sans toucher aux séances (par exemple après avoir ajouté `OMDB_API_KEY`), lancer `npm run fill-scores` dans `backend/` : une requête TMDB et une requête OMDb par film, aucune SerpApi. Ensuite, chaque synchro les rafraîchit. Un film en erreur chez TMDB ou OMDb est sauté sans arrêter le reste ; un film que TMDB ne relie à aucune fiche IMDb n'est plus redemandé. Un film trop récent ou inconnu d'OMDb n'a pas de note, et la page du film n'en affiche pas.

Règles de sécurité des données :
- Les séances passées sont conservées.
- Si Google ne renvoie rien pour un cinéma, ses séances restent intactes.
- Les séances dont le film n'existe plus sont supprimées.

**Planification** : le workflow `.github/workflows/sync-showtimes.yml` s'exécute chaque jour vers 6 h (heure de Québec). Il peut aussi être lancé à la main depuis l'onglet **Actions** (« Run workflow »). Il a besoin des secrets `MONGODB_URI`, `TMDB_API_KEY` et `SERPAPI_API_KEY` (et `OMDB_API_KEY` pour les notes) dans **Settings › Secrets and variables › Actions**.

**Quota** : une recherche SerpApi par cinéma et par exécution, soit environ 90 par mois pour 3 cinémas. C'est sous la limite de 250 du plan gratuit. Une recherche identique relancée dans l'heure sort du cache et n'est pas comptée.

**Limites connues** :
- Chaque titre Google est associé au premier résultat TMDB sorti dans les 18 derniers mois, en écartant les films qui sortent dans plus d'un mois (une suite annoncée n'est jamais retenue). Une reprise d'un vieux film peut quand même être associée à un film récent du même nom.
- Google ne fournit ni les prix, ni les places restantes, ni la langue (VO ou VF). Seul le type de salle est conservé : Standard, IMAX, 3D, UltraAVX, ScreenX ou DBOX.

## API REST

Les lectures (`GET`) sont publiques. Toute écriture exige l'en-tête `x-api-key` égal à `ADMIN_API_KEY`. Sans cet en-tête, l'API répond `401`, ou `503` si la clé n'est pas configurée sur le serveur.

```sh
curl -X POST https://bobine-backend.onrender.com/api/movies \
  -H "Content-Type: application/json" \
  -H "x-api-key: $ADMIN_API_KEY" \
  -d '{"tmdbId": 693134}'
```

### Films

| Méthode  | Route                      | Description                                                                 |
|----------|----------------------------|-----------------------------------------------------------------------------|
| `GET`    | `/api/movies`              | Liste des films. `?showing=true` : seulement ceux qui ont une séance à venir |
| `GET`    | `/api/movies/upcoming`     | Prochaines sorties au Canada (TMDB, cache de 6 h)                           |
| `GET`    | `/api/movies/tmdb/:tmdbId` | Fiche d'une prochaine sortie lue chez TMDB (cache de 6 h), ou la fiche en base si le film y est déjà. `400` si l'identifiant n'est pas un entier, `404` si TMDB ne le connaît pas |
| `GET`    | `/api/movies/:id`          | Détail d'un film                                                            |
| `POST`   | `/api/movies`              | Ajoute un film à partir de son identifiant TMDB : `{ "tmdbId": 693134 }`    |
| `DELETE` | `/api/movies/:id`          | Supprime un film et ses séances                                             |

### Cinémas

| Méthode | Route              | Description                                                        |
|---------|--------------------|--------------------------------------------------------------------|
| `GET`   | `/api/cinemas`     | Liste des cinémas                                                  |
| `GET`   | `/api/cinemas/:id` | Détail d'un cinéma                                                 |
| `POST`  | `/api/cinemas`     | Ajoute un cinéma. `website` doit commencer par `http://` ou `https://`, sinon `400` |

### Séances

| Méthode  | Route                | Description                                    |
|----------|----------------------|------------------------------------------------|
| `GET`    | `/api/showtimes`     | Liste des séances triées par date (paramètres ci-dessous) |
| `GET`    | `/api/showtimes/:id` | Détail d'une séance                            |
| `POST`   | `/api/showtimes`     | Ajoute une séance                              |
| `DELETE` | `/api/showtimes/:id` | Supprime une séance                            |

Paramètres de `GET /api/showtimes` :

| Paramètre         | Effet                                                                       |
|-------------------|-----------------------------------------------------------------------------|
| `movie=<id>`      | Séances d'un seul film                                                      |
| `upcoming=true`   | Séances à venir seulement                                                   |
| `since=<minutes>` | Avec `upcoming`, inclut les séances commencées depuis ce délai (60 au plus) |
| `populate=false`  | Identifiants du film et du cinéma au lieu des fiches complètes              |

## Tests et qualité

- `npm test` dans `backend/` (node:test : routes, clé API, service TMDB, notes OMDb, lecture des horaires) et dans `frontend/` (Vitest : pages, favoris, agenda .ics, géolocalisation, recherche).
- Les tests n'utilisent ni la base ni le réseau : les modèles Mongoose, axios et l'API du frontend sont simulés.
- Ils s'exécutent sur GitHub Actions à chaque push et pull request (`.github/workflows/tests.yml`).

**Données extrêmes** : en développement, ajoutez `?data=worst`, `empty`, `one` ou `huge` à l'adresse pour tester l'affichage avec des titres très longs, des affiches cassées, une liste vide ou 300 séances. Un sélecteur apparaît alors en bas de l'écran. Ces données (`frontend/src/dev/fixtures.js`) ne sont jamais incluses dans le build de production.

## Scripts

### Backend

| Commande                 | Rôle                                                       |
|--------------------------|------------------------------------------------------------|
| `npm run dev`            | Serveur avec rechargement automatique (nodemon)            |
| `npm start`              | Serveur de production                                      |
| `npm test`               | Tests unitaires                                            |
| `npm run sync-showtimes` | Synchronise les séances depuis Google                      |
| `npm run fill-scores`    | Remplit les notes IMDb et Rotten Tomatoes de tous les films |
| `npm run seed`           | Remplace **toutes** les données par les données de démo    |

### Frontend

| Commande          | Rôle                          |
|-------------------|-------------------------------|
| `npm run dev`     | Serveur de développement      |
| `npm test`        | Tests unitaires (Vitest)      |
| `npm run build`   | Build de production           |
| `npm run preview` | Prévisualisation du build     |

## Licence

© 2026 Charles Gilbert. Tous droits réservés. Le code est public pour consultation dans le cadre d'un portfolio ; sa réutilisation demande une autorisation écrite.
