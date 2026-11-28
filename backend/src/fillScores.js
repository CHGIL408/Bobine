// Remplit l'id IMDb et les notes IMDb / Rotten Tomatoes de tous les films en base, sans toucher au reste.
// Usage : npm run fill-scores   (besoin de MONGODB_URI, TMDB_API_KEY, OMDB_API_KEY) ; ensuite, la synchro les tient à jour
const mongoose = require('mongoose');
require('dotenv').config();

const Movie = require('./models/Movie');
const { getMovieById } = require('./services/tmdb');

const fill = async () => {
  for (const name of ['MONGODB_URI', 'TMDB_API_KEY', 'OMDB_API_KEY']) {
    if (!process.env[name]) throw new Error(`Variable manquante : ${name}`);
  }
  await mongoose.connect(process.env.MONGODB_URI);
  let filled = 0;
  let failed = 0;
  for (const movie of await Movie.find({ tmdbId: { $exists: true } })) {
    // un film en erreur (retiré de TMDB, délai dépassé) est sauté : les suivants sont quand même remplis
    try {
      const { imdbId, scores } = await getMovieById(movie.tmdbId); // une requête TMDB et une OMDb par film
      await Movie.updateOne({ _id: movie._id }, { $set: { imdbId: imdbId ?? null, ...(scores && { scores }) } });
      if (scores) filled++;
      console.log(`${movie.title} : ${scores ? `IMDb ${scores.imdb ?? '—'}, RT ${scores.rottenTomatoes ?? '—'}` : 'pas de note'}`);
    } catch (err) {
      failed++;
      console.log(`${movie.title} : erreur (${err.message}), film sauté`);
    }
  }
  console.log(`${filled} film(s) avec des notes${failed ? `, ${failed} en erreur (relancer plus tard)` : ''}`);
};

fill()
  .then(() => mongoose.disconnect())
  .catch(async (err) => {
    console.error('Erreur :', err.message);
    await mongoose.disconnect();
    process.exit(1);
  });
