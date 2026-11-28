# API REST de Bobine

Base : `https://bobine-backend.onrender.com/api` (ou `http://localhost:3000/api` en local).

Les lectures (`GET`) sont publiques. Un identifiant absent ou mal formé répond `404`. Toute écriture exige l'en-tête `x-api-key` égal à `ADMIN_API_KEY`. Sans cet en-tête, l'API répond `401`, ou `503` si la clé n'est pas configurée sur le serveur.

```sh
curl -X POST https://bobine-backend.onrender.com/api/movies \
  -H "Content-Type: application/json" \
  -H "x-api-key: $ADMIN_API_KEY" \
  -d '{"tmdbId": 693134}'
```

## Films

| Méthode  | Route                      | Description                                                                 |
|----------|----------------------------|-----------------------------------------------------------------------------|
| `GET`    | `/api/movies`              | Liste des films. `?showing=true` : seulement ceux qui ont une séance à venir |
| `GET`    | `/api/movies/upcoming`     | Prochaines sorties au Canada (TMDB, cache de 6 h)                           |
| `GET`    | `/api/movies/tmdb/:tmdbId` | Fiche d'une prochaine sortie lue chez TMDB (cache de 6 h), ou la fiche en base si le film y est déjà. `400` si l'identifiant n'est pas un entier, `404` si TMDB ne le connaît pas |
| `GET`    | `/api/movies/:id`          | Détail d'un film                                                            |
| `POST`   | `/api/movies`              | Ajoute un film à partir de son identifiant TMDB : `{ "tmdbId": 693134 }`    |
| `DELETE` | `/api/movies/:id`          | Supprime un film et ses séances                                             |

## Cinémas

| Méthode | Route              | Description                                                        |
|---------|--------------------|--------------------------------------------------------------------|
| `GET`   | `/api/cinemas`     | Liste des cinémas                                                  |
| `GET`   | `/api/cinemas/:id` | Détail d'un cinéma                                                 |
| `POST`  | `/api/cinemas`     | Ajoute un cinéma. `website` doit commencer par `http://` ou `https://`, sinon `400` |

## Séances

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
