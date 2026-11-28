<p align="center"><img src="docs/logo.svg" width="96" height="96" alt="Logo de Bobine : une bobine de film dorée"></p>

# Bobine

[![Tests](https://github.com/CHGIL408/Bobine/actions/workflows/tests.yml/badge.svg)](https://github.com/CHGIL408/Bobine/actions/workflows/tests.yml)
[![Synchronisation des séances](https://github.com/CHGIL408/Bobine/actions/workflows/sync-showtimes.yml/badge.svg)](https://github.com/CHGIL408/Bobine/actions/workflows/sync-showtimes.yml)

Les films à l'affiche et les séances des cinémas de Québec, réunis sur une seule page. Les horaires sont relevés chaque matin depuis Google, les fiches viennent de TMDB.

**[bobine-gilt.vercel.app](https://bobine-gilt.vercel.app)**

## Fonctionnalités

- **Accueil** : les films qui ont une séance à venir, le mieux noté en vedette. Filtres par jour, par heure (au quart d'heure), par cinéma et par format de salle (IMAX, DBOX, UltraAVX…), recherche, genre et tri.
- **Page d'un film** : résumé, bande-annonce, distribution, notes TMDB, IMDb et Rotten Tomatoes, séances groupées par jour et par cinéma. Une séance s'ajoute à l'agenda (`.ics`) ou se réserve sur le site du cinéma.
- **Ce soir** : tout ce qui joue encore d'ici minuit, une affiche par film avec sa prochaine séance et le temps qu'il reste avant.
- **Cinémas** : itinéraire, films du jour, tri par distance. La position reste dans le navigateur.
- **Bientôt à l'affiche** : les 12 prochaines sorties au Canada les plus attendues selon TMDB. Un film en français ou en anglais doit être un minimum attendu, un film dans une autre langue très attendu : les films qui ne passeront pas à Québec sont écartés.
- **Favoris** sans compte, gardés dans le navigateur.
- **Administration** (`/admin`) : ajout d'un film par son identifiant TMDB, suppression, protégée par une clé.
- Pensé pour le téléphone : barre d'onglets, filtres dans un panneau, carrousel d'affiches ; animations réduites quand le système le demande.

## Stack technique

| Couche       | Technologies                                                                 |
|--------------|------------------------------------------------------------------------------|
| Frontend     | Vue 3 (Composition API), Vite, Vue Router, Pinia, Axios                      |
| Backend      | Node.js, Express 5, MongoDB avec Mongoose                                    |
| Données      | [TMDB](https://www.themoviedb.org) pour les fiches, [OMDb](https://www.omdbapi.com) pour les notes IMDb et Rotten Tomatoes, [SerpApi](https://serpapi.com) pour les horaires Google |
| Tests        | Vitest et Vue Test Utils (frontend), `node:test` (backend)                   |
| CI/CD        | GitHub Actions : tests à chaque push, synchronisation quotidienne des séances |
| Hébergement  | Frontend sur Vercel, API sur Render                                          |

```
backend/src/
  models/            Schémas Mongoose (films, cinémas, séances)
  routes/            Routes REST
  services/          Clients TMDB et OMDb
  syncShowtimes.js   Synchronisation quotidienne des séances
frontend/src/
  views/             Pages (accueil, film, ce soir, cinémas, conditions, administration)
  components/        Composants partagés
  stores/            État Pinia (favoris)
  utils/             Dates à l'heure de Québec, agenda .ics, géolocalisation…
.github/workflows/   Tests et synchronisation quotidienne
```

## Démarrage rapide

Prérequis : Node.js `^20.19.0` ou `>=22.12.0`, une base MongoDB, un jeton d'accès TMDB, et une clé SerpApi pour synchroniser les séances.

```sh
# API : http://localhost:3000
cd backend
npm install
cp .env.example .env   # puis remplir les variables (voir Configuration)
npm run dev

# Site : http://localhost:5173, dans un second terminal depuis la racine
cd frontend
npm install
npm run dev
```

Le frontend appelle l'API en ligne par défaut. Pour l'API locale, créez `frontend/.env.local` avec `VITE_API_URL=http://localhost:3000/api`.

`npm run seed` (dans `backend/`) charge des données de démonstration. **Attention** : il vide d'abord les films, les cinémas et les séances.

## Configuration

Variables de `backend/.env` (en production, celles de Render) :

| Variable          | Rôle                                                                                         |
|-------------------|----------------------------------------------------------------------------------------------|
| `PORT`            | Port de l'API (3000 par défaut)                                                              |
| `MONGODB_URI`     | Chaîne de connexion MongoDB, **avec le nom de la base** (`…mongodb.net/bobine?…`)            |
| `TMDB_API_KEY`    | « API Read Access Token » de TMDB (la longue chaîne `eyJ…`), et non la courte « API Key »    |
| `SERPAPI_API_KEY` | Clé SerpApi, pour la synchronisation des séances                                             |
| `OMDB_API_KEY`    | Clé gratuite [OMDb](https://www.omdbapi.com/apikey.aspx). Facultative : sans elle, pas de notes IMDb ni Rotten Tomatoes |
| `ADMIN_API_KEY`   | Clé exigée pour toute écriture (`POST`, `DELETE`), par exemple `openssl rand -hex 32`. Sans elle, les écritures sont refusées |

## Synchronisation des séances

`npm run sync-showtimes` (dans `backend/`) cherche sur Google, via SerpApi, les horaires des 7 prochains jours de chaque cinéma. Chaque titre est retrouvé sur TMDB et créé en base au besoin, puis les séances à venir du cinéma sont remplacées. Les notes IMDb et Rotten Tomatoes sont rafraîchies au passage ; `npm run fill-scores` les remplit toutes d'un coup sans toucher aux séances.

- Si Google ne renvoie rien pour un cinéma, ses séances restent intactes. Les séances passées sont conservées.
- Le workflow `.github/workflows/sync-showtimes.yml` est lancé chaque jour à 5 h 15 (heure de Québec) par [cron-job.org](https://cron-job.org), qui appelle l'API GitHub avec un jeton limité aux Actions de ce dépôt (la programmation de GitHub partait avec plusieurs heures de retard). Il peut aussi être lancé à la main depuis l'onglet **Actions**. Il lit les secrets `MONGODB_URI`, `TMDB_API_KEY`, `SERPAPI_API_KEY` et `OMDB_API_KEY`.
- Environ 90 recherches SerpApi par mois pour 3 cinémas, sous la limite de 250 du plan gratuit.

## Limites

- **Pas de langue de séance** : Google ne dit pas si une séance est en version originale ou en version française. Bobine ne peut donc pas l'afficher.
- **Ni prix ni places restantes** : ils ne sont pas dans les données de Google. La réservation se fait sur le site du cinéma.
- **Trois cinémas** : les Cineplex de Beauport, des Galeries de la Capitale et de Sainte-Foy. Le plan gratuit de SerpApi (250 recherches par mois, une par cinéma et par jour) en permettrait au plus huit.
- **Horaires relevés une fois par jour**, vers 5 h 15 : une séance ajoutée ou annulée dans la journée n'apparaît que le lendemain.
- **Associations de titres** : un titre Google est associé au premier film TMDB sorti dans les 18 derniers mois. Une reprise d'un vieux film peut être prise pour un film récent du même nom.
- **Notes incomplètes** : un film trop récent ou inconnu d'OMDb n'a pas de note IMDb ni Rotten Tomatoes.
- **Favoris par navigateur** : ils sont gardés sur l'appareil, sans compte, et ne se synchronisent pas d'un appareil à l'autre.

## API REST

Lectures publiques, écritures protégées par l'en-tête `x-api-key`. Les routes sont décrites dans [docs/api.md](docs/api.md).

## Tests

```sh
npm test   # dans backend/ (node:test) et dans frontend/ (Vitest)
```

Les tests n'utilisent ni la base ni le réseau, et tournent sur GitHub Actions à chaque push et pull request.

En développement, ajoutez `?data=worst`, `empty`, `one` ou `huge` à l'adresse pour voir le site avec des titres très longs, des affiches cassées, une liste vide ou 300 séances. Ces données ne sont jamais incluses dans le build de production.

## Sources des données

Ce produit utilise l'API TMDB, sans être approuvé ni certifié par TMDB. Les notes IMDb et Rotten Tomatoes viennent d'OMDb (licence CC BY-NC 4.0), les horaires de Google via SerpApi.

## Licence

© 2026 Charles Gilbert. Tous droits réservés. Le code est public pour consultation dans le cadre d'un portfolio ; sa réutilisation demande une autorisation écrite.
