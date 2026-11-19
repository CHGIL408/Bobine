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
              <p v-if="film.meta.length" class="meta num">
                <span v-for="(piece, i) in film.meta" :key="piece.text" class="piece">
                  <template v-if="i">· </template><span v-if="piece.imdb" class="imdb-badge">IMDb</span> {{ piece.text }}
                </span>
              </p>
            </div>
            <div class="cines">
              <div v-for="c in film.cinemas" :key="c.id" class="cine">
                <p class="cname">{{ c.name }}</p>
                <!-- la prochaine en grand, avec dans combien de temps -->
                <p class="c-line num">
                  <span class="c-next" :class="{ gold: c.first.id === nextId, started: c.first.started }">{{ time(c.first.datetime) }}</span>
                  <span v-for="f in c.first.formats" :key="f" class="format">{{ f }}</span>
                  <span class="c-in">{{ c.first.started || until(c.first.datetime) }}</span>
                </p>
                <p v-if="c.rest.length" class="c-rest num">
                  puis
                  <!-- le séparateur hors de .slot : la ligne peut se couper après lui -->
                  <template v-for="(slot, i) in c.rest" :key="slot.id">
                    <span class="slot"><b>{{ time(slot.datetime) }}</b>{{ slot.formats.map((f) => ' ' + f).join('') }}{{ i < c.rest.length - 1 ? ' ·' : '' }}</span>{{ ' ' }}
                  </template>
                </p>
              </div>
            </div>
            <!-- un film beaucoup plus chargé que les autres : le reste est sur sa page, la carte garde la taille des autres -->
            <RouterLink
              v-if="film.hidden"
              :to="`/movies/${film.movie._id}`"
              class="more"
              :aria-label="`Plus de séances : ${film.hidden} autres pour ${film.movie.title}`"
            >Plus de séances</RouterLink>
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
import { dayKey, decimal, duration, formatLabel, nextDayKey, time, TRAILERS_MINUTES } from '@/utils/time'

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

// Une place par minute dans un cinéma : deux salles à 14 h 30 (Standard et DBOX) donnent « 14 h 30 DBOX », pas deux fois l'heure
const slotsOf = (rows) => {
  const slots = []
  for (const r of rows) {
    const format = special(r.showtime.format) ? r.showtime.format : null
    const last = slots.at(-1)
    if (last?.datetime === r.showtime.datetime) {
      if (format && !last.formats.includes(format)) last.formats.push(format)
      continue
    }
    slots.push({ id: r.showtime._id, datetime: r.showtime.datetime, formats: format ? [format] : [], started: r.started })
  }
  return slots
}

// Lignes (triées par heure par l'API) -> une carte par film, un bloc par cinéma ;
// films et cinémas dans l'ordre de leur première séance
const grouped = computed(() => {
  const byFilm = new Map()
  for (const row of eveningRows.value) {
    if (!byFilm.has(row.movie._id)) byFilm.set(row.movie._id, { movie: row.movie, cinemas: new Map() })
    const film = byFilm.get(row.movie._id)
    const id = idOf(row.showtime.cinema)
    if (!film.cinemas.has(id)) film.cinemas.set(id, { id, name: shortName(cinemaById.value.get(id)?.name ?? ''), rows: [] })
    film.cinemas.get(id).rows.push(row)
  }
  return [...byFilm.values()].map((f) => ({ movie: f.movie, cinemas: [...f.cinemas.values()].map((c) => ({ ...c, slots: slotsOf(c.rows) })) }))
})

// Autant d'heures par carte que le film ordinaire de la soirée (la médiane, de 3 à 6) : les cartes gardent la même taille,
// un film bien plus chargé montre ses prochaines et renvoie à sa page pour le reste
const perCard = computed(() => {
  const totals = grouped.value.map((f) => f.cinemas.reduce((n, c) => n + c.slots.length, 0)).sort((a, b) => a - b)
  return Math.min(6, Math.max(3, totals[Math.floor((totals.length - 1) / 2)] ?? 3))
})

const films = computed(() =>
  grouped.value.map((f) => {
    const all = f.cinemas.flatMap((c) => c.slots).sort((a, b) => a.datetime.localeCompare(b.datetime))
    // chaque cinéma garde sa prochaine (on sait où le film passe), puis les suivantes dans l'ordre jusqu'au nombre de la carte ;
    // les séances commencées restent, en gris, sans compter
    const kept = new Set(f.cinemas.map((c) => c.slots.find((s) => !s.started)?.id).filter(Boolean))
    for (const s of all) if (!s.started && kept.size < perCard.value) kept.add(s.id)
    for (const s of all) if (s.started) kept.add(s.id)
    const meta = [
      f.movie.duration && { text: duration(f.movie.duration) },
      f.movie.genre?.length && { text: f.movie.genre.slice(0, 2).join(', ') },
      f.movie.scores?.imdb && { text: decimal(f.movie.scores.imdb), imdb: true },
    ].filter(Boolean)
    return {
      movie: f.movie,
      meta,
      cinemas: f.cinemas
        .map((c) => ({ id: c.id, name: c.name, shown: c.slots.filter((s) => kept.has(s.id)) }))
        .filter((c) => c.shown.length)
        .map((c) => ({ id: c.id, name: c.name, first: c.shown[0], rest: c.shown.slice(1) })),
      hidden: all.length - kept.size,
      label: `${f.movie.title} : ${f.cinemas.map((c) => `${c.name}, ${c.slots.map((s) => time(s.datetime)).join(', ')}`).join(' ; ')}`,
    }
  }),
)

// "dans 25 min", "dans 1 h 05" : l'heure qui passe (now) le met à jour
const until = (iso) => {
  const m = Math.max(0, Math.round((new Date(iso).getTime() - now.value.getTime()) / 60e3))
  return m < 60 ? `dans ${m} min` : `dans ${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`
}

const special = (format) => formatLabel(format) !== 'STD' // Standard ne se nomme pas
const count = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`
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

/* une carte par film, deux colonnes ; deux cartes voisines ont la même hauteur */
.films {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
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
}

.art {
  display: block;
  align-self: start; /* la carte étirée à la hauteur de sa voisine ne déforme pas l'affiche */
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

/* par cinéma : la prochaine heure en grand, les suivantes en texte qui passe à la ligne */
.cine {
  margin-top: 12px;
}

.cname {
  color: var(--muted);
  font-size: 13px;
}

.c-line {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0 8px;
}

.c-next {
  font-size: 22px;
  font-weight: 800;
  letter-spacing: -0.02em;
}

/* la prochaine séance de la soirée, une seule sur la page */
.c-next.gold {
  color: var(--accent);
}

.c-next.started {
  color: var(--faint);
}

.format {
  color: var(--accent);
  font-size: 11px;
  font-weight: 700;
}

.c-in {
  color: var(--muted);
  font-size: 13px;
}

.c-rest {
  color: var(--muted);
  font-size: 13px;
  line-height: 1.6;
}

/* une heure et son format restent ensemble : la ligne se coupe entre deux séances */
.slot {
  white-space: nowrap;
}

.c-rest b {
  color: var(--text);
  font-weight: 600;
}

/* au-dessus du lien de la carte, en bas : la carte chargée garde la taille de ses voisines */
.more {
  position: relative;
  z-index: 2;
  align-self: flex-start;
  display: inline-flex;
  align-items: center;
  height: 36px;
  margin-top: auto;
  padding: 0 14px;
  border-radius: var(--radius-pill);
  background: var(--raised);
  color: var(--text);
  font-size: 13px;
  font-weight: 600;
  text-decoration: none;
  transition: transform 160ms var(--ease-out);
}

.cines:has(+ .more) {
  margin-bottom: 14px;
}

.more:active {
  transform: scale(0.97);
}

.more:focus-visible {
  outline: 2px solid var(--text);
  outline-offset: 2px;
}

@media (hover: hover) and (pointer: fine) {
  .more:hover {
    background: var(--control);
  }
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

  .cines,
  .more {
    grid-column: 1 / -1;
  }

  .cines {
    margin-top: 2px;
  }

  .more {
    justify-self: start;
    margin-top: 14px;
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

  .film:has(.cover:active),
  .more:active {
    transform: none;
  }
}
</style>
