<template>
  <main class="page">
    <div class="title-row">
      <h1>Ce soir</h1>
      <p v-if="status === 'ready' && tonight.length" class="subline num">
        Il est <strong>{{ time(now.toISOString()) }}</strong> · {{ summary }}
      </p>
      <p v-else-if="status === 'loading'" class="subline" role="status">
        {{ slow ? SLOW_MESSAGE : 'Chargement des séances…' }}
      </p>
    </div>

    <p v-if="status === 'error'" class="panel message" role="alert">
      Impossible de charger les séances.
      <button type="button" class="text-action" @click="load">Réessayer</button>
    </p>

    <!-- chargement : la forme des cartes, à leur taille -->
    <ul v-else-if="status === 'loading'" class="films skeleton" aria-hidden="true">
      <li v-for="n in 4" :key="n" class="film">
        <span class="art"></span>
        <span class="body"><span class="bar w-60"></span><span class="bar w-40"></span><span class="bar w-80"></span></span>
      </li>
    </ul>

    <template v-else>
      <template v-if="!tonight.length">
        <p class="panel message">
          Plus de séances ce soir.
          <template v-if="tomorrow.length">Voici les premières de demain.</template>
        </p>
        <h2 v-if="tomorrow.length" class="block-title">Demain</h2>
      </template>
      <h2 v-else class="visually-hidden">Films de ce soir</h2>

      <ul class="films">
        <li v-for="film in films" :key="film.movie._id" class="film">
          <!-- toute la carte ouvre le film ; le nom du lien dit les heures qu'elle montre -->
          <RouterLink :to="`/movies/${film.movie._id}`" :aria-label="film.label" class="cover"></RouterLink>
          <span class="art">
            <img v-if="imageOk(film.movie.poster)" :src="film.movie.poster" alt="" loading="lazy" @error="imageFailed(film.movie.poster)" />
          </span>
          <div class="body">
            <div class="head">
              <h3 class="title">{{ film.movie.title }}</h3>
              <p class="meta num">
                <span class="piece">{{ duration(film.movie.duration) }}</span>
                <span v-if="film.movie.genre?.length" class="piece">· {{ film.movie.genre.slice(0, 2).join(', ') }}</span>
                <span v-if="film.movie.scores?.imdb" class="piece">· <span class="imdb">IMDb</span> {{ decimal(film.movie.scores.imdb) }}</span>
              </p>
            </div>
            <dl class="cinemas">
              <template v-for="c in film.cinemas" :key="c.id">
                <dt>{{ c.name }}</dt>
                <dd>
                  <span
                    v-for="row in shown(c.rows)"
                    :key="row.showtime._id"
                    class="time num"
                    :class="{ next: row.showtime._id === nextId, started: row.started }"
                  >
                    {{ time(row.showtime.datetime) }}<span v-if="special(row.showtime.format)" class="format">{{ row.showtime.format }}</span>
                  </span>
                  <!-- les autres heures sont dans le nom du lien et sur la page du film -->
                  <span v-if="c.rows.length > shown(c.rows).length" class="time more num">+{{ c.rows.length - shown(c.rows).length }}</span>
                </dd>
              </template>
            </dl>
            <p v-if="film.started" class="since">{{ film.started }}</p>
          </div>
        </li>
      </ul>
    </template>
  </main>
</template>

<script setup>
import { imageFailed, imageOk } from '@/utils/images'
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { idOf, shortCinemaName as shortName } from '@/utils/cinemas'
import { SLOW_MESSAGE, useSlowLoading } from '@/utils/slowLoading'
import { getCinemas, getMovies, getUpcomingShowtimes } from '@/services/api'
import { dayKey, formatLabel, nextDayKey, time, TRAILERS_MINUTES } from '@/utils/time'

const status = ref('loading')
const showtimes = ref([])
const movies = ref([])
const cinemas = ref([])
const now = ref(new Date())
// Le soir affiché : la date au chargement ; passé minuit, la page recharge (voir l'horloge plus bas)
const evening = ref(dayKey(new Date()))

const { slow, start: startSlow, stop: stopSlow } = useSlowLoading()
const load = async () => {
  status.value = 'loading'
  startSlow()
  try {
    ;[showtimes.value, movies.value, cinemas.value] = await Promise.all([
      getUpcomingShowtimes({ since: TRAILERS_MINUTES }),
      getMovies({ showing: true }),
      getCinemas(),
    ])
    now.value = new Date()
    evening.value = dayKey(now.value)
    status.value = 'ready'
  } catch {
    status.value = 'error'
  } finally {
    stopSlow()
  }
}

// "a commencé" suit l'heure qui passe ; au changement de jour, recharge comme une page neuve
let clock
onMounted(() => {
  load()
  clock = setInterval(() => {
    now.value = new Date()
    if (status.value === 'ready' && dayKey(now.value) !== evening.value) load()
  }, 60e3)
})
onUnmounted(() => clearInterval(clock))

const movieById = computed(() => new Map(movies.value.map((m) => [m._id, m])))
const cinemaById = computed(() => new Map(cinemas.value.map((c) => [c._id, c])))

// Séance -> ligne affichable ; null si le film n'est plus connu
const toRow = (s) => {
  const movie = movieById.value.get(idOf(s.movie))
  if (!movie) return null
  return { showtime: s, movie, started: startedLabel(s.datetime) }
}

// "A commencé il y a 12 min" : vrai que la séance ait des bandes-annonces ou non (événement en direct)
const startedLabel = (iso) => {
  const minutes = Math.floor((now.value.getTime() - new Date(iso).getTime()) / 60e3)
  if (minutes < 0) return ''
  return minutes < 1 ? 'Vient de commencer' : `A commencé il y a ${minutes} min`
}

// Ce soir : d'il y a 15 min (bandes-annonces) jusqu'à minuit, heure de Québec
const tonight = computed(() => {
  const today = evening.value
  const from = now.value.getTime() - TRAILERS_MINUTES * 60e3
  return showtimes.value
    .filter((s) => new Date(s.datetime).getTime() >= from && dayKey(new Date(s.datetime)) === today)
    .map(toRow)
    .filter(Boolean)
})

// Plus rien ce soir : les 8 premières séances de demain
const tomorrow = computed(() => {
  if (tonight.value.length) return []
  const next = nextDayKey(evening.value)
  return showtimes.value
    .filter((s) => dayKey(new Date(s.datetime)) === next)
    .map(toRow)
    .filter(Boolean)
    .slice(0, 8)
})

const eveningRows = computed(() => (tonight.value.length ? tonight.value : tomorrow.value))

// la prochaine séance de la soirée, en or : une seule sur la page
const nextId = computed(() => eveningRows.value.find((r) => !r.started)?.showtime._id)

// Lignes (triées par heure par l'API) -> une carte par film, une ligne par cinéma avec ses heures ;
// films et cinémas dans l'ordre de leur première séance
const films = computed(() => {
  const byFilm = new Map()
  for (const row of eveningRows.value) {
    if (!byFilm.has(row.movie._id)) byFilm.set(row.movie._id, { movie: row.movie, cinemas: new Map(), rows: [] })
    const film = byFilm.get(row.movie._id)
    const id = idOf(row.showtime.cinema)
    if (!film.cinemas.has(id)) film.cinemas.set(id, { id, name: shortName(cinemaById.value.get(id)?.name ?? ''), rows: [] })
    film.cinemas.get(id).rows.push(row)
    film.rows.push(row)
  }
  return [...byFilm.values()].map((f) => ({
    movie: f.movie,
    cinemas: [...f.cinemas.values()],
    started: f.rows.find((r) => r.started)?.started ?? '',
    label: `${f.movie.title} : ${[...f.cinemas.values()].map((c) => `${c.name}, ${c.rows.map((r) => time(r.showtime.datetime)).join(', ')}`).join(' ; ')}`,
  }))
})

// un film à 15 séances ne doit pas faire une carte trois fois plus haute que les autres : 5 heures par cinéma,
// ou 4 et « +N » (un « +1 » cacherait l'heure à la place qu'il prend)
const shown = (rows) => (rows.length > 5 ? rows.slice(0, 4) : rows)
const special = (format) => formatLabel(format) !== 'STD' // Standard ne se nomme pas
const count = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`
const duration = (d) => (d ? `${Math.floor(d / 60)} h ${String(d % 60).padStart(2, '0')}` : '—')
const decimal = (n) => n.toLocaleString('fr-CA', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
// affiché seulement s'il reste des séances ce soir
const summary = computed(() => `${count(films.value.length, 'film')}, ${count(tonight.value.length, 'séance')} d’ici minuit`)
</script>

<style scoped>
.page {
  max-width: 1200px;
  margin: 0 auto;
  padding: 28px 24px 64px;
}

h1,
p {
  margin: 0;
}

.subline {
  margin-top: 4px;
  color: var(--muted);
}

.subline strong {
  color: var(--accent);
  font-weight: 700;
}

.block-title {
  margin: 28px 0 0;
  font-size: 20px;
  font-weight: 800;
  letter-spacing: -0.03em;
}

/* une carte par film, deux colonnes ; chaque carte à la hauteur de son contenu */
.films {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  align-items: start;
  gap: 14px;
  margin: 24px 0 0;
  padding: 0;
  list-style: none;
}

.film {
  position: relative;
  display: grid;
  grid-template-columns: 112px minmax(0, 1fr);
  gap: 16px;
  padding: 12px;
  border-radius: var(--radius-card);
  background: var(--surface);
  transition:
    transform 160ms var(--ease-out),
    background 150ms ease;
}

/* le lien couvre la carte : toute la carte ouvre le film */
.cover {
  position: absolute;
  inset: 0;
  z-index: 1;
  border-radius: inherit;
  -webkit-touch-callout: none; /* iOS : un appui long n'ouvre pas l'aperçu du lien, la carte se comporte comme un contrôle */
}

.cover:focus-visible {
  outline: 2px solid var(--text);
  outline-offset: 2px;
}

/* appui : la carte s'enfonce un peu, l'interface a entendu */
.film:has(.cover:active) {
  transform: scale(0.98);
}

@media (hover: hover) and (pointer: fine) {
  .film:has(.cover:hover) {
    background: var(--raised);
  }

  .film:has(.cover:hover) .time:not(.next) {
    background: var(--control);
  }
}

.art {
  display: block;
  aspect-ratio: 2 / 3;
  overflow: hidden;
  border-radius: 10px;
  background: var(--raised);
}

.art img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.body {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.title {
  margin: 2px 0;
  font-size: 18px;
  font-weight: 800;
  letter-spacing: -0.02em;
  line-height: 1.2;
}

.meta {
  color: var(--muted);
  font-size: 13px;
}

/* chaque morceau reste entier : la ligne se coupe entre la durée, les genres et la note */
.meta {
  display: flex;
  flex-wrap: wrap;
  column-gap: 0.3em;
}

.piece {
  white-space: nowrap;
}

.imdb {
  padding: 0 4px;
  border-radius: 3px;
  background: #f5c518;
  color: #000;
  font-size: 10px;
  font-weight: 900;
}

/* le cinéma au-dessus de ses heures : un nom long (IMAX aux Galeries…) ne prend pas la place des heures */
.cinemas {
  margin: 12px 0 0;
}

.cinemas dt {
  color: var(--muted);
  font-size: 13px;
}

.cinemas dd {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 4px 0 10px;
}

.cinemas dd:last-child {
  margin-bottom: 0;
}

.time {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex: none;
  height: 32px;
  padding: 0 10px;
  border-radius: var(--radius-thumb);
  background: var(--raised);
  font-size: 14px;
  font-weight: 600;
  white-space: nowrap;
  transition: background 150ms ease;
}

.format {
  color: var(--accent);
  font-size: 11px;
  font-weight: 700;
}

.time.next {
  background: var(--accent);
  color: var(--on-ink);
}

.time.next .format {
  color: var(--on-ink);
}

.time.more {
  color: var(--muted);
}

.time.started {
  color: var(--faint);
}

.since {
  margin-top: 10px;
  color: var(--muted);
  font-size: var(--fs-small);
}

.panel {
  margin-top: 20px;
  max-width: 760px;
  padding: 28px var(--pad);
  border-radius: var(--radius-card);
  background: var(--surface);
  color: var(--muted);
}

.text-action {
  padding: 0;
  background: none;
  border: 0;
  color: var(--text);
  font-weight: 500;
}

@media (hover: hover) and (pointer: fine) {
  .text-action:hover {
    text-decoration: underline;
  }
}

button:focus-visible {
  outline: 2px solid var(--text);
  outline-offset: 3px;
}

/* chargement : des barres grises à la taille du texte qu'elles remplacent */
.skeleton .body {
  gap: 10px;
  padding-top: 4px;
}

.bar {
  display: block;
  height: 14px;
  border-radius: var(--radius-thumb);
  background: var(--raised);
}

.w-40 {
  width: 40%;
}

.w-60 {
  width: 60%;
}

.w-80 {
  width: 80%;
  height: 32px;
}

/* tablette : les cartes s'empilent avant que les heures ne manquent de place */
@media (max-width: 900px) {
  .films {
    grid-template-columns: minmax(0, 1fr);
  }
}

/* téléphone : affiche plus petite, le cinéma au-dessus de ses heures, des heures plus hautes au doigt */
@media (max-width: 640px) {
  .page {
    padding: 20px 16px 48px;
  }

  /* affiche et titre côte à côte, les heures sur toute la largeur de la carte en dessous */
  .film {
    grid-template-columns: 64px minmax(0, 1fr);
    align-items: center;
    gap: 0 12px;
  }

  .body {
    display: contents;
  }

  .cinemas,
  .since {
    grid-column: 1 / -1;
  }

  .cinemas {
    margin-top: 14px;
  }

  .time {
    height: 36px;
  }

  /* toucher : un défilement ne doit pas enfoncer la carte ; on attend un instant, comme les listes d'iOS */
  .film:has(.cover:active) {
    transition-delay: 80ms;
  }
}

/* moins d'animations : la carte ne s'enfonce plus, le changement de fond reste */
@media (prefers-reduced-motion: reduce) {
  .film {
    transition: background 150ms ease;
  }

  .film:has(.cover:active) {
    transform: none;
  }
}
</style>
