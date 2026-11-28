// Tests du service OMDb avec axios simulé (aucun appel réseau)
const test = require('node:test');
const assert = require('node:assert');
const axios = require('axios');

let reply;
axios.get = async () => {
  if (reply instanceof Error) throw reply;
  return { data: reply };
};
process.env.OMDB_API_KEY = 'test';
const { getScores } = require('./omdb');

test('getScores lit la note IMDb et le pourcentage Rotten Tomatoes', async () => {
  reply = { Response: 'True', imdbRating: '7.8', Ratings: [{ Source: 'Rotten Tomatoes', Value: '91%' }] };
  assert.deepStrictEqual(await getScores('tt1'), { imdb: 7.8, rottenTomatoes: 91 });
});

test('getScores garde la note IMDb seule et renvoie null sans aucune note', async () => {
  reply = { Response: 'True', imdbRating: '6.1', Ratings: [] };
  assert.deepStrictEqual(await getScores('tt1'), { imdb: 6.1, rottenTomatoes: null });
  reply = { Response: 'True', imdbRating: 'N/A' };
  assert.strictEqual(await getScores('tt1'), null);
});

test('getScores garde un 0 % Rotten Tomatoes', async () => {
  reply = { Response: 'True', imdbRating: 'N/A', Ratings: [{ Source: 'Rotten Tomatoes', Value: '0%' }] };
  assert.deepStrictEqual(await getScores('tt1'), { imdb: null, rottenTomatoes: 0 });
});

test('getScores renvoie null sans id, si OMDb refuse ou plante', async () => {
  assert.strictEqual(await getScores(null), null);
  reply = { Response: 'False', Error: 'Invalid API key!' };
  assert.strictEqual(await getScores('tt1'), null);
  reply = new Error('timeout');
  assert.strictEqual(await getScores('tt1'), null);
});
