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

    <div v-else-if="status === 'loading'" class="skeleton" aria-hidden="true">
      <div v-for="n in 2" :key="n" class="cinema">
        <span class="bar"></span>
        <ul class="rail">
          <li v-for="m in 5" :key="m" class="card"><span class="art"></span></li>
        </ul>
      </div>
    </div>

    <template v-else>
      <template v-if="!tonight.length">
        <p class="panel message">
          Plus de séances ce soir.
          <template v-if="tomorrow.length">Voici les premières de demain.</template>
        </p>
        <h2 v-if="tomorrow.length" class="block-title">Demain</h2>
      </template>

      <section
        v-for="cinema in cinemaSections"
        :key="cinema.id"
        class="cinema"
        :aria-labelledby="`cinema-${cinema.id}`"
      >
        <h2 :id="`cinema-${cinema.id}`" class="cinema-name">{{ cinema.name }}</h2>
        <p class="cinema-sub num">
          <template v-if="cinema.address">{{ cinema.address }} · </template>{{ count(cinema.total) }}
        </p>
        <!-- téléphone : une rangée qui défile ; ordinateur : une grille -->
        <ul class="rail">
          <li v-for="film in cinema.films" :key="film.movie._id" class="card">
            <!-- toute la carte ouvre le film ; le nom du lien dit les heures que l'image montre -->
            <RouterLink
              :to="`/movies/${film.movie._id}`"
              :aria-label="`${film.movie.title}, ${film.rows.map((r) => time(r.showtime.datetime)).join(', ')}`"
            >
              <span class="art">
                <img
                  v-if="imageOk(film.movie.poster)"
                  :src="film.movie.poster"
                  alt=""
                  loading="lazy"
                  @error="imageFailed(film.movie.poster)"
                />
                <span class="chips">
                  <span
                    v-for="row in shown(film.rows)"
                    :key="row.showtime._id"
                    class="chip num"
                    :class="{ next: row.showtime._id === cinema.nextId, started: row.started }"
                  >
                    <span class="start">{{ time(row.showtime.datetime) }}</span>
                    <span v-if="special(row.showtime.format)" class="format">{{ row.showtime.format }}</span>
                  </span>
                  <!-- les autres heures sont dans le nom du lien et sur la page du film -->
                  <span v-if="film.rows.length > shown(film.rows).length" class="chip more num">+{{ film.rows.length - shown(film.rows).length }}</span>
                </span>
              </span>
              <span class="title">{{ film.movie.title }}</span>
              <span v-if="film.rows[0].started" class="since">{{ film.rows[0].started }}</span>
            </RouterLink>
          </li>
        </ul>
      </section>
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

// Lignes (triées par heure par l'API) -> un bloc par cinéma, une carte par film avec ses heures ;
// cinémas et films dans l'ordre de leur première séance
const cinemaSections = computed(() => {
  const sections = new Map()
  for (const row of tonight.value.length ? tonight.value : tomorrow.value) {
    const id = idOf(row.showtime.cinema)
    if (!sections.has(id)) {
      const cinema = cinemaById.value.get(id)
      sections.set(id, { id, name: shortName(cinema?.name ?? ''), address: cinema?.address, total: 0, films: new Map(), nextId: null })
    }
    const section = sections.get(id)
    section.total++
    if (!section.nextId && !row.started) section.nextId = row.showtime._id // la prochaine séance du cinéma, en or
    if (!section.films.has(row.movie._id)) section.films.set(row.movie._id, { movie: row.movie, rows: [] })
    section.films.get(row.movie._id).rows.push(row)
  }
  return [...sections.values()].map((s) => ({ ...s, films: [...s.films.values()] }))
})

// deux rangées de pastilles au plus, sinon elles couvrent l'affiche : 4 heures, ou 3 et « +N » (un « +1 » cacherait l'heure à la place qu'il prend)
const shown = (rows) => (rows.length > 4 ? rows.slice(0, 3) : rows)
const special = (format) => formatLabel(format) !== 'STD' // Standard ne se nomme pas
const count = (n) => `${n} séance${n > 1 ? 's' : ''}`
const summary = computed(() => `${count(tonight.value.length)} d’ici minuit`) // affiché seulement s'il reste des séances ce soir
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

.cinema {
  margin-top: 36px;
}

.cinema-name {
  margin: 0;
  font-size: 22px;
  font-weight: 800;
  letter-spacing: -0.03em;
}

.cinema-sub {
  margin: 2px 0 14px;
  color: var(--muted);
  font-size: var(--fs-small);
}

/* ordinateur : une grille d'affiches */
.rail {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(168px, 1fr));
  gap: 20px 16px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.card a {
  display: flex;
  flex-direction: column;
  gap: 4px;
  color: var(--text);
  text-decoration: none;
  transition: transform 160ms var(--ease-out);
}

/* appui : la carte s'enfonce un peu, l'interface a entendu */
.card a:active {
  transform: scale(0.97);
}

.card a:focus-visible {
  outline: none;
}

.card a:focus-visible .art {
  outline: 2px solid var(--text);
  outline-offset: 3px;
}

.art {
  position: relative;
  display: block;
  aspect-ratio: 2 / 3;
  overflow: hidden;
  border-radius: var(--radius-card);
  background: var(--surface);
}

.art img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 300ms var(--ease-out);
}

@media (hover: hover) and (pointer: fine) {
  .card a:hover .art img {
    transform: scale(1.03);
  }
}

/* les heures posées en bas de l'affiche, sur un dégradé qui les garde lisibles */
.chips {
  position: absolute;
  inset: auto 0 0;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 40px 8px 8px;
  background: linear-gradient(transparent, rgb(0 0 0 / 0.75));
}

.chip {
  display: inline-flex;
  flex-direction: column;
  padding: 5px 9px;
  border-radius: var(--radius-thumb);
  background: rgb(255 255 255 / 0.14);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  line-height: 1.15;
}

.chip .start {
  font-size: 15px;
  font-weight: 700;
}

.chip .format {
  color: var(--accent);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.chip.next {
  background: var(--accent);
  color: var(--on-ink);
}

.chip.next .format {
  color: var(--on-ink);
}

.chip.more {
  justify-content: center;
  color: var(--muted);
  font-size: 15px;
  font-weight: 700;
}

.chip.started {
  opacity: 0.6;
}

.title {
  margin-top: 6px;
  font-weight: 600;
  line-height: 1.25;
}

.since {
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

/* chargement : la forme des blocs, sans texte */
.bar {
  display: block;
  width: 40%;
  height: 18px;
  margin-bottom: 14px;
  border-radius: var(--radius-thumb);
  background: var(--surface);
}

/* téléphone : une rangée par cinéma qui défile de côté, bord à bord */
@media (max-width: 640px) {
  .page {
    padding: 20px 16px 48px;
  }

  .rail {
    display: flex;
    gap: 12px;
    margin: 0 -16px;
    padding: 0 16px 4px;
    overflow-x: auto;
    overscroll-behavior-x: contain; /* en fin de rangée, le geste ne déclenche pas le retour du navigateur */
    scroll-snap-type: x mandatory;
    scroll-padding: 0 16px;
    scrollbar-width: none;
  }

  .rail::-webkit-scrollbar {
    display: none;
  }

  .card {
    flex: none;
    width: 42vw;
    max-width: 180px;
    scroll-snap-align: start;
  }

  /* toucher : un défilement ne doit pas enfoncer la carte ; on attend un instant, comme les listes d'iOS */
  .card a:active {
    transition-delay: 80ms;
  }
}

@media (prefers-reduced-motion: reduce) {
  .card a,
  .art img {
    transition: none;
  }
}
</style>
