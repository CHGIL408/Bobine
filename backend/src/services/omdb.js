const axios = require('axios');
require('dotenv').config();

// Notes IMDb et Rotten Tomatoes via OMDb ; null sans clé, sans id IMDb ou si OMDb ne répond pas (la note n'est qu'un bonus)
const getScores = async (imdbId) => {
  if (!imdbId || !process.env.OMDB_API_KEY) return null;
  try {
    const { data } = await axios.get('https://www.omdbapi.com/', {
      params: { i: imdbId, apikey: process.env.OMDB_API_KEY },
      timeout: 10000,
    });
    if (data.Response !== 'True') return null;
    const rt = data.Ratings?.find((r) => r.Source === 'Rotten Tomatoes')?.Value; // "91%"
    const scores = {
      imdb: Number(data.imdbRating) || null, // "N/A" -> null
      rottenTomatoes: rt ? parseInt(rt, 10) : null,
    };
    return scores.imdb != null || scores.rottenTomatoes != null ? scores : null; // 0 % est une vraie note
  } catch {
    return null;
  }
};

module.exports = { getScores };
