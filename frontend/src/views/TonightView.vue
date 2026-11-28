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
    <ul v-else-if="status === 'loading'" class="grid skeleton" aria-hidden="true">
      <li v-for="n in 6" :key="n" class="card">
        <span class="poster"></span>
        <span class="bar w-80"></span>
        <span class="bar w-40"></span>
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

      <!-- un cinéma à la fois, ou tous ; le nombre de séances dans chacun -->
      <div v-if="cinemaChips.length > 1" class="chips" role="group" aria-label="Cinéma">
        <button type="button" :aria-pressed="!selectedCinema" @click="selectedCinema = ''">
          Tous les cinémas<span class="n num">{{ eveningRows.length }}</span>
        </button>
        <button
          v-for="c in cinemaChips"
          :key="c.id"
          type="button"
          :aria-pressed="selectedCinema === c.id"
          @click="selectedCinema = c.id"
        >
          {{ c.name }}<span class="n num">{{ c.count }}</span>
        </button>
      </div>

      <!-- une affiche par film, toutes de la même taille : la prochaine séance, le reste sur la page du film -->
      <ul class="grid">
        <li v-for="film in films" :key="film.movie._id">
          <RouterLink :to="`/movies/${film.movie._id}`" class="card" :aria-label="film.label">
            <span class="poster">
              <img v-if="imageOk(film.movie.poster)" :src="film.movie.poster" alt="" loading="lazy" @error="imageFailed(film.movie.poster)" />
              <span v-if="film.soon" class="soon num">{{ film.soon }}</span>
            </span>
            <span class="title">{{ film.movie.title }}</span>
            <span class="next num">
              <span class="time" :class="{ gold: film.next.showtime._id === nextId, started: film.next.started }">{{ time(film.next.showtime.datetime) }}</span>
              <span v-if="special(film.next.showtime.format)" class="format">{{ film.next.showtime.format }}</span>
            </span>
            <!-- le délai sur la ligne du cinéma : chaque carte a les mêmes trois lignes, au téléphone aussi -->
            <span class="where"><span v-if="film.when" class="when">{{ film.when }} · </span>{{ film.cinema }}</span>
            <span class="others num">{{ film.others }}</span>
          </RouterLink>
        </li>
      </ul>
    </template>
  </main>
</template>

<script setup>
import { imageFailed, imageOk } from '@/utils/images'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { idOf, shortCinemaName as shortName } from '@/utils/cinemas'
import { SLOW_MESSAGE, useSlowLoading } from '@/utils/slowLoading'
import { getCinemas, getMovies, getUpcomingShowtimes } from '@/services/api'
import { dayKey, formatLabel, nextDayKey, time, TRAILERS_MINUTES } from '@/utils/time'

const status = ref('loading')
const showtimes = ref([])
const movies = ref([])
const cinemas = ref([])
const selectedCinema = ref('')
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
const cinemaOf = (row) => idOf(row.showtime.cinema)

// les cinémas de la soirée, dans l'ordre de leur première séance
const cinemaChips = computed(() => {
  const chips = new Map()
  for (const row of eveningRows.value) {
    const id = cinemaOf(row)
    if (!chips.has(id)) chips.set(id, { id, name: shortName(cinemaById.value.get(id)?.name ?? ''), count: 0 })
    chips.get(id).count++
  }
  return [...chips.values()]
})
// un cinéma choisi qui n'a plus de séance (rechargement, minuit) : retour à tous
watch(cinemaChips, (chips) => {
  if (selectedCinema.value && !chips.some((c) => c.id === selectedCinema.value)) selectedCinema.value = ''
})

const rows = computed(() => eveningRows.value.filter((r) => !selectedCinema.value || cinemaOf(r) === selectedCinema.value))

// la prochaine séance de la page, en or : une seule
const nextId = computed(() => rows.value.find((r) => !r.started)?.showtime._id)

const minutesUntil = (iso) => Math.round((new Date(iso).getTime() - now.value.getTime()) / 60e3)
const until = (m) => (m < 60 ? `dans ${m} min` : `dans ${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`)

// Une carte par film, dans l'ordre de l'heure qu'elle affiche : sa prochaine séance (ou celle qui vient de commencer)
const films = computed(() => {
  const byFilm = new Map()
  for (const row of rows.value) {
    if (!byFilm.has(row.movie._id)) byFilm.set(row.movie._id, [])
    byFilm.get(row.movie._id).push(row)
  }
  const isTomorrow = !tonight.value.length
  return [...byFilm.values()].map((list) => {
    const next = list.find((r) => !r.started) ?? list[0]
    const m = minutesUntil(next.showtime.datetime)
    // l'étiquette or sur l'affiche : seulement quand c'est bientôt ; sinon « dans 2 h 05 » sous l'heure
    const soon = !isTomorrow && !next.started && m <= 30 ? (m <= 0 ? 'Maintenant' : until(m)) : ''
    const others = list.length - 1
    const cinema = shortName(cinemaById.value.get(cinemaOf(next))?.name ?? '')
    const othersLabel = others ? `et ${others} autre${others > 1 ? 's' : ''} ${isTomorrow ? 'demain' : 'ce soir'}` : `seule séance ${isTomorrow ? 'demain' : 'ce soir'}`
    return {
      movie: next.movie,
      next,
      soon,
      when: next.started || (soon || isTomorrow ? '' : until(m)),
      cinema,
      others: othersLabel,
      label: `${next.movie.title}, ${next.started ? 'commencée à' : 'prochaine séance à'} ${time(next.showtime.datetime)}, ${cinema}, ${othersLabel}`,
    }
  // trier sur la séance affichée : une séance commencée et cachée ne fait pas passer devant un film à 19 h 25
  }).sort((a, b) => new Date(a.next.showtime.datetime) - new Date(b.next.showtime.datetime))
})

const special = (format) => formatLabel(format) !== 'STD' // Standard ne se nomme pas
const count = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`
// affiché seulement s'il reste des séances ce soir
const summary = computed(() => {
  const n = new Set(tonight.value.map((r) => r.movie._id)).size
  return `${count(n, 'film')}, ${count(tonight.value.length, 'séance')} d’ici minuit`
})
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

/* filtres : une rangée de puces qui défile au téléphone */
.chips {
  display: flex;
  gap: 8px;
  margin: 20px 0 0;
  overflow-x: auto;
  overscroll-behavior-x: contain;
  scrollbar-width: none;
}

.chips::-webkit-scrollbar {
  display: none;
}

.chips button {
  flex: none;
  height: 36px;
  padding: 0 14px;
  border: 0;
  border-radius: var(--radius-pill);
  background: var(--surface);
  color: var(--muted);
  font: inherit;
  font-size: 14px;
  font-weight: 600;
  white-space: nowrap;
  transition:
    transform 160ms var(--ease-out),
    background 150ms ease;
}

.chips button:active {
  transform: scale(0.97);
}

.chips button[aria-pressed='true'] {
  background: var(--accent);
  color: var(--on-ink);
}

@media (hover: hover) and (pointer: fine) {
  .chips button:not([aria-pressed='true']):hover {
    background: var(--raised);
  }
}

.chips button:focus-visible {
  outline: 2px solid var(--text);
  outline-offset: 2px;
}

.n {
  margin-left: 6px;
  font-weight: 700;
  opacity: 0.7;
}

/* une affiche par film, toutes de la même taille */
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(176px, 1fr));
  gap: 28px 18px;
  margin: 22px 0 0;
  padding: 0;
  list-style: none;
}

.card {
  display: flex;
  flex-direction: column;
  color: var(--text);
  text-decoration: none;
  transition: transform 160ms var(--ease-out);
  -webkit-touch-callout: none; /* iOS : un appui long n'ouvre pas l'aperçu du lien */
}

/* appui : la carte s'enfonce un peu, l'interface a entendu (sans le fondu des liens de main.css : un seul retour) */
.card:active {
  transform: scale(0.97);
  opacity: 1;
}

.card:focus-visible {
  outline: none;
}

.card:focus-visible .poster {
  outline: 2px solid var(--text);
  outline-offset: 3px;
}

.poster {
  position: relative;
  display: block;
  aspect-ratio: 2 / 3;
  overflow: hidden;
  border-radius: 14px;
  background: var(--raised);
}

.poster img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 300ms var(--ease-out);
}

@media (hover: hover) and (pointer: fine) {
  .card:hover .poster img {
    transform: scale(1.03);
  }
}

/* bientôt : dans combien de temps, posé sur l'affiche */
.soon {
  position: absolute;
  top: 8px;
  left: 8px;
  padding: 3px 8px;
  border-radius: var(--radius-thumb);
  background: var(--accent);
  color: var(--on-ink);
  font-size: 12px;
  font-weight: 800;
}

/* deux lignes réservées : les cartes d'une rangée alignent leurs heures */
.title {
  display: -webkit-box;
  min-height: 2.5em;
  margin-top: 10px;
  overflow: hidden;
  font-weight: 700;
  line-height: 1.25;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
}

.next {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0 8px;
  margin-top: 6px;
}

.time {
  font-size: 22px;
  font-weight: 800;
  letter-spacing: -0.02em;
}

/* la prochaine séance de la page */
.time.gold {
  color: var(--accent);
}

.time.started {
  color: var(--faint);
}

.format {
  color: var(--accent);
  font-size: 11px;
  font-weight: 700;
}

.when {
  color: var(--text);
}

/* un nom de cinéma long se coupe : le nom complet est sur la page du film */
.where {
  overflow: hidden;
  color: var(--muted);
  font-size: 13px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.others {
  margin-top: 2px;
  color: var(--faint);
  font-size: 13px;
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
.skeleton .card {
  gap: 10px;
}

.bar {
  display: block;
  height: 16px;
  border-radius: var(--radius-thumb);
  background: var(--raised);
}

.w-40 {
  width: 40%;
  height: 22px;
}

.w-80 {
  width: 80%;
}

/* téléphone : deux affiches par rangée, les puces bord à bord */
@media (max-width: 640px) {
  .page {
    padding: 20px 16px 48px;
  }

  .chips {
    margin-right: -16px;
    margin-left: -16px;
    padding: 0 16px;
  }

  .grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 24px 12px;
  }

  .time {
    font-size: 20px;
  }

  /* toucher : un défilement ne doit pas enfoncer la carte ; on attend un instant, comme les listes d'iOS */
  .card:active {
    transition-delay: 80ms;
  }
}

@media (prefers-reduced-motion: reduce) {
  .card,
  .poster img,
  .chips button {
    transition: none;
  }

  .card:active,
  .chips button:active {
    transform: none;
  }
}
</style>
