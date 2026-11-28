<template>
  <main class="home">
    <!-- grid: canvas 1152 = list 758.67 + gap 14 + cinemas 379.33 (2fr 1fr) -->
    <div class="title-row">
      <h1>À l'affiche</h1>
      <p v-if="status === 'ready'" class="subline">
        {{ countLabel(movies.length) }} · le mieux noté : {{ bestRated?.title ?? '—' }},
        <span class="nowrap"
          >{{ rating(bestRated?.rating) }}<template v-if="bestRated?.rating"> /10</template></span
        >
      </p>
      <p v-else-if="status === 'loading'" class="subline" role="status">
        {{ slow ? SLOW_MESSAGE : 'Chargement des films…' }}
      </p>
    </div>

    <template v-if="status === 'ready'">
      <!-- téléphone : les filtres montent dans un panneau ; ordinateur : ils sont posés au-dessus du film en vedette -->
      <button
        ref="sheetToggle"
        type="button"
        class="filters-toggle"
        :aria-expanded="sheetOpen"
        aria-controls="filters-sheet"
        @click="openSheet"
      >
        Filtres<span v-if="activeFilters" class="num"> · {{ activeFilters }}</span>
      </button>
      <div class="sheet-backdrop" :class="{ open: sheetOpen }" aria-hidden="true" @click="closeSheet"></div>
      <div
        id="filters-sheet"
        ref="sheet"
        class="sheet"
        :class="{ open: sheetOpen }"
        tabindex="-1"
        :role="sheetOpen ? 'dialog' : undefined"
        :aria-modal="sheetOpen ? 'true' : undefined"
        :aria-label="sheetOpen ? 'Filtres' : undefined"
        @keydown.tab="trapFocus"
      >
        <div class="sheet-head">
          <span class="sheet-title">Quand et où</span>
          <button type="button" class="sheet-done" @click="closeSheet">Terminé</button>
        </div>
        <div class="filters">
          <div class="days" role="group" aria-label="Jour">
            <button
              v-for="d in dayCases"
              :key="d.value"
              type="button"
              :aria-pressed="selectedDay === d.value"
              :aria-label="d.name"
              @click="selectedDay = d.value"
            >
              <small>{{ d.small }}</small><strong class="num">{{ d.big }}</strong>
            </button>
          </div>

          <!-- règle des heures : tout à gauche = toute heure ; flèches du clavier au quart d'heure -->
          <div class="hour" :style="{ '--p': hourPosition }">
            <output class="tip num" aria-hidden="true">{{ afterText }}</output>
            <input
              v-model.number="afterSlider"
              type="range"
              :min="HOUR_MIN"
              :max="HOUR_MAX"
              step="15"
              aria-label="Dès quelle heure"
              :aria-valuetext="afterText"
            />
            <div class="ticks num" aria-hidden="true">
              <span v-for="h in TICKS" :key="h" :style="{ '--p': (h * 60 - HOUR_MIN) / (HOUR_MAX - HOUR_MIN) }"
                >{{ h }} h</span
              >
            </div>
          </div>

          <div class="places" role="group" aria-label="Cinéma">
            <button type="button" :aria-pressed="!selectedCinema" @click="selectedCinema = ''">
              <strong>Tous les cinémas</strong><small>{{ countCinemas(cinemas.length) }} à Québec</small>
            </button>
            <button
              v-for="c in cinemas"
              :key="c._id"
              type="button"
              :aria-pressed="selectedCinema === c._id"
              @click="selectedCinema = c._id"
            >
              <strong>{{ shortName(c.name) }}</strong><small>{{ c.address }}</small>
            </button>
          </div>

          <div class="tabs formats" role="group" aria-label="Format">
            <button
              v-for="f in ['', ...formats]"
              :key="f"
              type="button"
              :aria-pressed="selectedFormat === f"
              @click="selectedFormat = f"
            >
              {{ f || 'Tout format' }}
            </button>
          </div>

          <button v-if="whenWhereSet" type="button" class="text-action reset" @click="resetWhenWhere">
            Réinitialiser
          </button>
        </div>
      </div>
    </template>

    <p v-if="status === 'error'" class="error" role="alert">
      Impossible de charger les films.
      <button type="button" class="text-action" @click="load">Réessayer</button>
    </p>

    <section v-else class="feature" aria-label="Film en vedette" :aria-busy="status === 'loading'">
      <template v-if="status === 'loading'">
        <div class="backdrop placeholder" aria-hidden="true"></div>
        <div class="lead-info" aria-hidden="true">
          <span class="bar heading"></span>
          <span class="bar w-40"></span>
          <span class="bar rating-bar"></span>
          <span class="bar"></span>
          <span class="bar"></span>
          <span class="bar w-60"></span>
        </div>
      </template>
      <template v-else-if="lead">
        <!-- :key : chaque film a sa propre image, en fondu une fois chargée ; sans lui, le nouveau titre
             s'affichait sur l'ancienne image le temps du chargement -->
        <img
          v-if="leadImage"
          :key="leadImage"
          class="backdrop"
          :src="leadImage"
          alt=""
          @load="$event.target.classList.add('loaded')"
          @error="imageFailed(leadImage)"
        />
        <div v-else class="backdrop placeholder" aria-hidden="true"></div>
        <div class="lead-info">
          <span class="kicker">En vedette</span>
          <h2>{{ lead.title }}</h2>
          <p class="meta">
            {{ year(lead) }} · {{ duration(lead.duration) }} · {{ lead.genre.join(', ') }}
          </p>
          <p class="rating num">
            {{ rating(lead.rating) }}<span v-if="lead.rating" class="unit"> /10</span>
          </p>
          <p class="synopsis">{{ lead.synopsis }}</p>
          <p v-if="nextOf(lead)" class="next num">
            Prochaine séance :
            <strong class="nowrap">{{ nextOf(lead).when }}</strong> ·
            <strong class="nowrap">{{ nextOf(lead).where }}</strong>
          </p>
          <RouterLink :to="`/movies/${lead._id}`" class="primary">Voir les séances</RouterLink>
        </div>
      </template>
      <p
        v-else-if="status === 'ready' && selectedGenre === FAVORITES && !favorites.ids.length"
        class="empty"
      >
        Aucun favori pour l'instant. Ouvrez un film et touchez « Ajouter aux favoris ».
      </p>
      <p v-else-if="status === 'ready'" class="empty">Aucun film ne correspond à ces critères.</p>
    </section>

    <div class="columns">
      <section class="catalogue" aria-labelledby="catalogue-title">
        <h2 id="catalogue-title" class="catalogue-title visually-hidden">À l'affiche</h2>
        <div class="toolbar">
          <SearchBar @search="query = $event" />
          <div v-if="status === 'ready'" class="toolbar-end">
            <span class="count num">{{ countLabel(filteredMovies.length) }}</span>
            <select v-model="selectedGenre" aria-label="Genre">
              <option v-for="genre in genres" :key="genre" :value="genre">{{ genre === 'Tous' ? 'Tous les genres' : genre }}</option>
            </select>
            <select v-model="sortBy" aria-label="Trier">
              <option value="rating">Mieux notés</option>
              <option value="title">De A à Z</option>
            </select>
          </div>
        </div>

        <ul v-if="status === 'loading'" class="skeleton-rows" aria-hidden="true">
          <li v-for="n in 6" :key="n">
            <span class="poster-ph"></span>
            <span class="lines"><span class="bar w-40"></span><span class="bar w-25"></span></span>
          </li>
        </ul>
        <table v-else-if="listMovies.length">
          <thead>
            <tr>
              <th colspan="2">Film</th>
              <th>Prochaines séances</th>
              <th class="num">Durée</th>
              <th class="num">Note</th>
            </tr>
          </thead>
          <tbody>
            <!-- toute la ligne ouvre le film ; le lien reste pour le clavier et les lecteurs d'écran -->
            <tr
              v-for="movie in listMovies"
              :key="movie._id"
              @click="plainRowClick($event) && $router.push(`/movies/${movie._id}`)"
            >
              <td class="thumb">
                <img
                  v-if="imageOk(movie.poster)"
                  :src="movie.poster"
                  alt=""
                  loading="lazy"
                  @error="imageFailed(movie.poster)"
                />
                <span v-else class="thumb-ph" aria-hidden="true"></span>
              </td>
              <td class="identity">
                <RouterLink :to="`/movies/${movie._id}`">{{ movie.title }}</RouterLink>
                <span class="sub">{{ movie.genre.join(', ') }}</span>
                <span class="sub phone-only num"
                  >{{ duration(movie.duration) }} · {{ nextTimes(movie) }}</span
                >
              </td>
              <td class="times num">{{ nextTimes(movie) }}</td>
              <td class="num">{{ duration(movie.duration) }}</td>
              <td class="num score">
                {{ rating(movie.rating) }}<span v-if="movie.rating" class="unit"> /10</span>
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <aside v-if="status !== 'error'" class="cinemas" aria-labelledby="cinemas-title">
        <div class="panel-head">
          <h2 id="cinemas-title">Cinémas</h2>
          <RouterLink to="/cinemas" class="text-action">Tout voir</RouterLink>
        </div>
        <ul v-if="status === 'loading'" class="cinema-placeholders" aria-hidden="true">
          <li v-for="n in 3" :key="n">
            <span class="bar w-60"></span><span class="bar w-80"></span>
          </li>
        </ul>
        <ul v-else>
          <li v-for="cinema in cinemas.slice(0, 4)" :key="cinema._id">
            <span class="name">{{ cinema.name }}</span>
            <span class="sub">{{ cinema.address }}, {{ cinema.city }}</span>
          </li>
        </ul>
        <p v-if="status === 'ready' && !cinemas.length" class="sub">Aucun cinéma pour le moment.</p>
      </aside>
    </div>

    <section v-if="comingSoonList.length" class="coming-soon" aria-labelledby="coming-soon-title">
      <h2 id="coming-soon-title">Bientôt à l'affiche</h2>
      <ul>
        <li v-for="movie in comingSoonList" :key="movie.tmdbId">
          <RouterLink :to="`/movies/tmdb/${movie.tmdbId}`">
            <img
              v-if="imageOk(movie.poster)"
              :src="movie.poster"
              alt=""
              loading="lazy"
              @error="imageFailed(movie.poster)"
            />
            <span v-else class="no-poster" aria-hidden="true"></span>
            <span class="title">{{ movie.title }}</span>
          </RouterLink>
          <span class="sub">Sortie le {{ calendarDay(movie.releaseDate) }}</span>
        </li>
      </ul>
    </section>

    <!-- ce qu'est Bobine, pour qui arrive ici la première fois ; les cinémas viennent des données -->
    <section class="about" aria-labelledby="about-title">
      <div class="about-intro">
        <h2 id="about-title">Bobine, c'est quoi ?</h2>
        <p>
          Les films à l'affiche et les séances des cinémas de Québec, réunis sur une seule page. Choisissez un film, un
          jour ou une heure : vous voyez tout de suite où et quand le voir.
        </p>
      </div>
      <dl class="about-facts">
        <div>
          <dt>Des horaires à jour</dt>
          <dd>
            Les séances sont relevées chaque matin<template v-if="cinemaNames">, pour {{ cinemaNames }}</template>.
            Vérifiez quand même sur le site du cinéma avant de partir.
          </dd>
        </div>
        <div>
          <dt>Tout sur le film</dt>
          <dd>Résumé, bande-annonce, distribution et notes TMDB, IMDb et Rotten Tomatoes.</dd>
        </div>
        <div>
          <dt>Pour ce soir</dt>
          <dd>
            <RouterLink to="/ce-soir">Ce soir</RouterLink> montre ce qui joue encore d'ici minuit, la prochaine séance
            de chaque film en premier.
          </dd>
        </div>
        <div>
          <dt>Sans compte</dt>
          <dd>Vos favoris restent dans ce navigateur : rien à créer, rien à retenir.</dd>
        </div>
      </dl>
    </section>
  </main>
</template>

<script setup>
import { hiRes, imageFailed, imageOk } from '@/utils/images'
import { onMounted, onActivated, onDeactivated, onUnmounted, ref, computed, nextTick, watch } from 'vue'
import { idOf, shortCinemaName as shortName } from '@/utils/cinemas'
import { SLOW_MESSAGE, useSlowLoading } from '@/utils/slowLoading'
import { getMovies, getCinemas, getUpcomingShowtimes, getComingSoon } from '../services/api.js'
import { calendarDay, dayKey, dayLabel, decimal, duration, minutesOfDay, timeWithFormat } from '@/utils/time'
import SearchBar from '@/components/SearchBar.vue'
import { useFavoritesStore } from '@/stores/favorites'

const favorites = useFavoritesStore()
const movies = ref([])
const cinemas = ref([])
// « Odeon Beauport, Odeon Ste-Foy et IMAX aux Galeries de la Capitale »
const cinemaNames = computed(() => new Intl.ListFormat('fr', { type: 'conjunction' }).format(cinemas.value.map((c) => shortName(c.name))))
const status = ref('loading')
const query = ref('')
// le lien gère déjà son clic (et Ctrl/Cmd = nouvel onglet) ; une sélection de texte n'ouvre rien
const plainRowClick = (e) =>
  !e.target.closest('a') &&
  !(e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) &&
  !window.getSelection()?.toString()

const selectedGenre = ref('Tous')
const showtimes = ref([])
const selectedDay = ref('') // '' = toute la semaine, sinon "2026-11-01"
const after = ref('') // "19:00", '' = toute heure
const sortBy = ref('rating')
const selectedCinema = ref('')
const selectedFormat = ref('')

// Le backend gratuit dort quand personne ne l'utilise : après 3 s, on explique l'attente
const { slow, start: startSlow, stop: stopSlow } = useSlowLoading()
const load = async () => {
  status.value = 'loading'
  startSlow()
  try {
    ;[movies.value, cinemas.value, showtimes.value] = await Promise.all([
      getMovies({ showing: true }),
      getCinemas(),
      getUpcomingShowtimes(),
    ])
    status.value = 'ready'
  } catch {
    status.value = 'error'
  } finally {
    stopSlow()
  }
}
// Prochaines sorties : chargées à part, une panne de TMDB ne doit pas casser l'accueil
const comingSoon = ref([])
const loadComingSoon = async () => {
  try {
    comingSoon.value = await getComingSoon()
  } catch {
    comingSoon.value = [] // la section reste simplement cachée
  }
}
onMounted(() => {
  load()
  loadComingSoon()
})
// sans les films qui ont déjà des séances (avant-premières)
const comingSoonList = computed(() => {
  const showing = new Set(movies.value.map((m) => m.tmdbId))
  return comingSoon.value.filter((m) => !showing.has(m.tmdbId))
})

const FAVORITES = 'Favoris' // toujours visible, pour qu'on sache que la fonction existe
const genres = computed(() => ['Tous', FAVORITES, ...new Set(movies.value.flatMap((m) => m.genre))])

const activeFilters = computed(
  () => [selectedDay.value, afterMinutes.value, selectedCinema.value, selectedFormat.value].filter(Boolean).length,
)
const whenWhereSet = computed(() => activeFilters.value > 0)

// panneau des filtres (téléphone) : le focus y entre à l'ouverture et revient au bouton à la fermeture
// shortcut: la page derrière défile encore quand le panneau est ouvert ; bloquer le défilement si ça gêne
const sheetOpen = ref(false)
const sheet = ref(null)
const sheetToggle = ref(null)
const openSheet = async () => {
  sheetOpen.value = true
  await nextTick()
  sheet.value?.focus()
}
// l'accueil reste en mémoire (KeepAlive) : retour arrière avec le panneau ouvert, il ne doit pas l'être encore au retour
onDeactivated(() => (sheetOpen.value = false))
const closeSheet = () => {
  if (!sheetOpen.value) return
  sheetOpen.value = false
  sheetToggle.value?.focus()
}
// Échap ferme le panneau où que soit le focus
const onEscape = (e) => e.key === 'Escape' && closeSheet()
watch(sheetOpen, (open) => window[open ? 'addEventListener' : 'removeEventListener']('keydown', onEscape))
// Tab boucle dans le panneau : la page derrière est sous le voile ; fermé (ou sur ordinateur), Tab reste libre
const trapFocus = (e) => {
  if (!sheetOpen.value) return
  // seulement ce qui se voit : un contrôle caché ne peut pas recevoir le focus
  const items = [...sheet.value.querySelectorAll('button, select, input')].filter(
    (el) => el.checkVisibility?.() ?? true,
  )
  const edge = e.shiftKey ? items[0] : items.at(-1)
  if (document.activeElement === edge || document.activeElement === sheet.value) {
    e.preventDefault()
    ;(e.shiftKey ? items.at(-1) : items[0]).focus()
  }
}
// fenêtre élargie : le panneau devient la rangée de filtres, il n'a plus à être ouvert ;
// fenêtre rétrécie : les filtres passent dans le panneau fermé, le focus qui y était revient au bouton Filtres
const phone = window.matchMedia('(max-width: 640px)')
const onWiden = (e) => {
  if (!e.matches) sheetOpen.value = false
  else if (!sheetOpen.value && sheet.value?.contains(document.activeElement)) sheetToggle.value?.focus()
}
phone.addEventListener('change', onWiden)
onUnmounted(() => {
  phone.removeEventListener('change', onWiden)
  window.removeEventListener('keydown', onEscape)
})

const resetWhenWhere = () => {
  selectedDay.value = ''
  after.value = ''
  selectedCinema.value = ''
  selectedFormat.value = ''
}

const days = computed(() =>
  [...new Set(showtimes.value.map((s) => eveningDay(s.datetime)))]
    .sort()
    .map((key) => ({ key, label: dayLabel(key) })),
)
// seulement les formats qui ont des séances, Standard en premier
const formatOf = (s) => s.format ?? 'Standard'
const formats = computed(() =>
  [...new Set(showtimes.value.map(formatOf))].sort((a, b) =>
    a === 'Standard' ? -1 : b === 'Standard' ? 1 : a.localeCompare(b),
  ),
)

// les jours en cases : « Auj. 13 », « Dem. 14 », « sam. 15 »
const dayCases = computed(() => [
  { value: '', small: 'Semaine', big: 'Tout', name: 'Toute la semaine' },
  ...days.value.map((d) => ({
    value: d.key,
    small: d.label === "Aujourd'hui" ? 'Auj.' : d.label === 'Demain' ? 'Dem.' : d.label.split(' ')[0],
    big: Number(d.key.slice(8)),
    name: d.label,
  })),
])
const countCinemas = (n) => `${n} cinéma${n > 1 ? 's' : ''}`

// règle des heures, en minutes depuis minuit ; tout à gauche veut dire « toute heure », un cran plus loin c'est 10 h
const HOUR_MIN = 9 * 60 + 45
const HOUR_MAX = 23 * 60
const TICKS = [10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23]
const pad = (n) => String(n).padStart(2, '0')
const afterSlider = computed({
  get: () => afterMinutes.value || HOUR_MIN,
  set: (v) => (after.value = v <= HOUR_MIN ? '' : `${pad(Math.floor(v / 60))}:${pad(v % 60)}`),
})
const afterText = computed(() => {
  const v = afterMinutes.value
  if (!v) return 'À toute heure'
  return `Dès ${Math.floor(v / 60)} h${v % 60 ? ` ${pad(v % 60)}` : ''}`
})
const hourPosition = computed(() => (afterSlider.value - HOUR_MIN) / (HOUR_MAX - HOUR_MIN))

// une séance à 00 h 30 fait partie de la soirée de la veille : « ce soir dès 22 h » doit la garder
const NIGHT = 4 * 60 // avant 4 h, c'est encore la soirée précédente
const eveningDay = (iso) => dayKey(new Date(new Date(iso).getTime() - NIGHT * 60_000))
const eveningMinutes = (iso) => {
  const m = minutesOfDay(iso)
  return m < NIGHT ? m + 24 * 60 : m
}

// Séances à venir qui respectent jour, heure, cinéma et format, groupées par film (déjà triées par date)
const afterMinutes = computed(() => {
  if (!after.value) return 0
  const [h, m] = after.value.split(':').map(Number)
  return h * 60 + m
})
// l'accueil reste en mémoire (KeepAlive) : au retour, les séances passées entre-temps disparaissent
const now = ref(new Date())
onActivated(() => (now.value = new Date()))
const matchingByMovie = computed(() => {
  const byMovie = new Map()
  for (const s of showtimes.value) {
    if (new Date(s.datetime) < now.value) continue
    if (selectedDay.value && eveningDay(s.datetime) !== selectedDay.value) continue
    if (afterMinutes.value && eveningMinutes(s.datetime) < afterMinutes.value) continue
    if (selectedCinema.value && idOf(s.cinema) !== selectedCinema.value) continue
    if (selectedFormat.value && formatOf(s) !== selectedFormat.value) continue
    const id = idOf(s.movie)
    if (!byMovie.has(id)) byMovie.set(id, [])
    byMovie.get(id).push(s)
  }
  return byMovie
})
const matching = (movie) => matchingByMovie.value.get(movie._id) ?? []

const filteredMovies = computed(() => {
  const q = query.value.trim().toLowerCase()
  return movies.value
    .filter(
      (m) =>
        m.title.toLowerCase().includes(q) &&
        (selectedGenre.value === 'Tous' ||
          (selectedGenre.value === FAVORITES
            ? favorites.has(m._id)
            : m.genre.includes(selectedGenre.value))) &&
        (!whenWhereSet.value || matching(m).length > 0),
    )
    .toSorted((a, b) => b.rating - a.rating)
})

const bestRated = computed(() => movies.value.toSorted((a, b) => b.rating - a.rating)[0])
// la vedette reste le mieux noté, quel que soit le tri de la liste
const lead = computed(() => filteredMovies.value[0])
const listMovies = computed(() =>
  sortBy.value === 'title'
    ? filteredMovies.value.toSorted((a, b) => a.title.localeCompare(b.title, 'fr'))
    : filteredMovies.value,
)
const leadImage = computed(() => [hiRes(lead.value?.backdrop), lead.value?.poster].find(imageOk))

const cinemaName = (id) => shortName(cinemas.value.find((c) => c._id === id)?.name ?? '')

// { when: "Aujourd'hui 19 h 30", where: "Odeon Beauport" }
const nextOf = (movie) => {
  const s = matching(movie)[0]
  if (!s) return null
  return {
    when: `${dayLabel(dayKey(new Date(s.datetime)))} ${timeWithFormat(s)}`,
    where: cinemaName(idOf(s.cinema)),
  }
}

// "Aujourd'hui 16 h 30, 19 h 30 IMAX, 21 h 35" : les 3 premières heures du premier jour qui correspond
const nextTimes = (movie) => {
  const list = matching(movie)
  if (!list.length) return '—'
  const key = dayKey(new Date(list[0].datetime))
  // même heure et même format dans deux cinémas : une seule fois
  const sameDay = [...new Set(list.filter((s) => dayKey(new Date(s.datetime)) === key).map(timeWithFormat))]
  // espaces insécables : la ligne se coupe entre deux heures, jamais dans « 16 h 15 »
  return `${dayLabel(key)} ${sameDay.slice(0, 3).map((t) => t.replaceAll(' ', '\u00a0')).join(', ')}`
}

const countLabel = (n) => `${n} film${n > 1 ? 's' : ''}`
// TMDB met 0 quand personne n'a encore voté : pas une vraie note
const rating = (r) => (!r ? '—' : decimal(r))
const year = (m) => m.releaseDate?.slice(0, 4) ?? '—'
</script>

<style scoped>
.home {
  max-width: 1200px;
  margin: 0 auto;
  padding: 28px 24px 64px;
}

h1 {
  margin: 0;
}

h2 {
  margin: 0;
}

p {
  margin: 0;
}

.subline,
.sub,
.meta,
.count,
th {
  color: var(--muted);
}

.title-row {
  margin-bottom: 20px;
}

/* quand et où : jours en cases, règle des heures, cartes des cinémas, pastilles des formats */
.filters {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 16px;
  margin-bottom: 24px;
}

.days {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.days button,
.places button {
  border: 0;
  color: var(--text);
  font: inherit;
  cursor: pointer;
  transition:
    background 150ms ease,
    transform 160ms var(--ease-out);
}

.days button {
  width: 76px;
  padding: 9px 0;
  background: var(--surface);
  border-radius: 12px;
  text-align: center;
}

.days small,
.places small {
  display: block;
  font-size: 12px;
  color: var(--muted);
}

.days strong {
  display: block;
  font-size: 24px;
  font-weight: 800;
  letter-spacing: -0.02em;
  line-height: 1.1;
}

.days button[aria-pressed='true'] {
  background: var(--accent);
  color: var(--on-ink);
}

.days button[aria-pressed='true'] small {
  color: var(--on-ink);
}

.days button:active,
.places button:active {
  transform: scale(0.97);
}

/* au doigt, l'appui attend un instant : faire défiler la rangée n'enfonce pas la case touchée */
@media (hover: none) {
  .days button:active,
  .places button:active {
    transition-delay: 80ms;
  }
}

/* la bulle suit le curseur ; 14 px = la moitié du curseur (28 px), pour rester au-dessus de son centre */
.hour {
  position: relative;
  width: 100%;
  padding-top: 34px;
}

/* largeur fixe : centrée sur le curseur, mais bloquée aux bords de la règle au lieu de déborder */
.tip {
  position: absolute;
  top: 0;
  left: clamp(0px, calc(14px + (100% - 28px) * var(--p) - 55px), calc(100% - 110px));
  width: 110px;
  padding: 2px 0;
  text-align: center;
  background: var(--accent);
  border-radius: var(--radius-pill);
  color: var(--on-ink);
  font-size: 14px;
  font-weight: 800;
  white-space: nowrap;
}

/* curseur dessiné à 28 px : le curseur natif d'Android (16 px) est trop petit pour le doigt */
.hour input {
  display: block;
  width: 100%;
  height: 28px;
  margin: 0;
  background: none;
  -webkit-appearance: none;
  appearance: none;
  cursor: pointer;
}

.hour input:focus-visible {
  outline: 2px solid var(--text);
  outline-offset: 4px;
  border-radius: var(--radius-pill);
}

/* la règle à gauche du curseur en or : un arrêt net entre deux couleurs, pas un dégradé */
.hour input::-webkit-slider-runnable-track {
  height: 6px;
  border-radius: var(--radius-pill);
  background: linear-gradient(to right, var(--accent) calc(var(--p) * 100%), var(--raised) 0);
}

.hour input::-webkit-slider-thumb {
  width: 28px;
  height: 28px;
  margin-top: -11px;
  border: 0;
  border-radius: 50%;
  background: var(--accent);
  -webkit-appearance: none;
  appearance: none;
}

.hour input::-moz-range-track {
  height: 6px;
  border-radius: var(--radius-pill);
  background: var(--raised);
}

.hour input::-moz-range-progress {
  height: 6px;
  border-radius: var(--radius-pill);
  background: var(--accent);
}

.hour input::-moz-range-thumb {
  width: 28px;
  height: 28px;
  border: 0;
  border-radius: 50%;
  background: var(--accent);
}

.ticks {
  position: relative;
  height: 18px;
  margin-top: 4px;
  color: var(--idle);
  font-size: 12px;
}

.ticks span {
  position: absolute;
  left: calc(14px + (100% - 28px) * var(--p));
  transform: translateX(-50%);
  white-space: nowrap;
}

.places {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 10px;
  width: 100%;
}

.places button {
  padding: 12px 14px;
  background: var(--surface);
  border-radius: var(--radius-card);
  text-align: left;
}

.places strong {
  display: block;
  font-size: 15px;
  font-weight: 700;
}

.places button[aria-pressed='true'] {
  background: var(--text);
  color: var(--on-ink);
}

.places button[aria-pressed='true'] small {
  color: var(--on-ink);
}

@media (hover: hover) and (pointer: fine) {
  .days button:not([aria-pressed='true']):hover,
  .places button:not([aria-pressed='true']):hover {
    background: var(--raised);
  }
}

/* les formats en or, pour les distinguer des genres */
.formats button {
  color: var(--accent);
}

.formats button[aria-pressed='true'] {
  background: var(--accent);
  color: var(--on-ink);
}

/* pas « .toolbar input » : la règle toucherait le champ de SearchBar (Vue scope seulement .toolbar) */
.toolbar select {
  -webkit-appearance: none;
  appearance: none; /* la flèche native diffère d'un téléphone à l'autre : un chevron à nous */
  min-width: 0;
  height: var(--control-height);
  padding: 0 34px 0 14px;
  text-overflow: ellipsis;
  /* chevron en couleur --muted (#b3b3b8), écrite en dur : une variable CSS ne passe pas dans une url() */
  background: var(--surface)
    url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 8'%3E%3Cpath d='M1 1.5l5 5 5-5' fill='none' stroke='%23b3b3b8' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E")
    no-repeat right 14px center / 11px 8px;
  border: 1px solid var(--control);
  border-radius: var(--radius-control);
  color: var(--text);
  font: inherit;
  cursor: pointer;
  transition: border-color 150ms ease;
}

.toolbar-end {
  display: flex;
  flex-wrap: wrap; /* téléphone : le compte et les deux menus passent à la ligne plutôt que déborder */
  align-items: center;
  gap: 12px;
}

@media (hover: hover) and (pointer: fine) {
  .toolbar select:hover {
    border-color: var(--faint);
  }
}

.toolbar select:focus-visible {
  outline: 2px solid var(--text);
  outline-offset: 2px;
}

.nowrap {
  white-space: nowrap;
}

.next {
  color: var(--muted);
}

.next strong {
  color: var(--text);
  font-weight: 500;
}

td.times.num {
  width: auto;
  white-space: normal;
  color: var(--muted);
  padding-left: 16px;
  text-align: left; /* les heures passent à la ligne plutôt que d'écraser la colonne des titres */
}

.subline {
  margin-top: 4px;
}

/* feature: the best-rated film of the current selection, plein cadre ; le texte se pose sur l'image */
.feature {
  position: relative;
  isolation: isolate;
  display: flex;
  align-items: flex-end;
  min-height: 480px;
  background: var(--surface);
  border-radius: var(--radius-card);
  overflow: hidden;
}

.feature:has(.empty) {
  min-height: 0;
}

.backdrop {
  position: absolute;
  z-index: -2;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

/* l'image s'assombrit vers le bas et vers la gauche, là où se lit le texte */
.feature::after {
  content: '';
  position: absolute;
  z-index: -1;
  inset: 0;
  background:
    linear-gradient(180deg, rgb(10 10 11 / 0.35), rgb(10 10 11 / 0) 30%, rgb(10 10 11 / 0.65) 62%, var(--ground)),
    linear-gradient(90deg, rgb(10 10 11 / 0.6), rgb(10 10 11 / 0) 65%);
}

/* l'image arrive après le texte : un fondu court au lieu d'un saut */
img.backdrop {
  opacity: 0;
  transition: opacity 200ms var(--ease-out);
}

img.backdrop.loaded {
  opacity: 1;
}

.lead-info {
  --fs-h2: clamp(34px, 5vw, 52px); /* le film en vedette : un grand titre sur l'image */
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-width: 600px;
  padding: 28px var(--pad);
}

.kicker {
  color: var(--accent);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.rating {
  font-weight: 800;
  font-size: 28px;
  color: var(--accent);
  line-height: 1;
}

.unit {
  font-size: var(--fs-body);
  font-weight: 400;
  color: var(--faint);
}

.synopsis {
  color: var(--muted);
  line-height: 1.55;
  display: -webkit-box;
  -webkit-line-clamp: 4;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.primary {
  align-self: flex-start;
  margin-top: auto;
  display: inline-flex;
  align-items: center;
  height: var(--control-height);
  padding: 0 18px;
  border-radius: var(--radius-control);
  background: var(--text);
  color: var(--on-ink);
  font-weight: 500;
  text-decoration: none;
  transition:
    transform 160ms var(--ease-out),
    background 150ms ease;
}

@media (hover: hover) and (pointer: fine) {
  .primary:hover {
    background: var(--primary-hover);
  }
}

.primary:active {
  transform: scale(0.97);
}

.catalogue {
  min-width: 0;
}

.columns {
  display: grid;
  grid-template-columns: 2fr 1fr;
  gap: var(--gap);
  margin-top: 32px;
  align-items: start;
}

.toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin: 22px 0 8px;
}

/* les rangées gardent 12 px de marge pour leur fond au survol ; le tableau déborde d'autant
   pour que les affiches s'alignent sur les pastilles et la recherche */
table {
  width: calc(100% + 24px);
  margin: 0 -12px;
  border-collapse: collapse;
}

th {
  font-size: var(--fs-small);
  font-weight: 400;
  text-align: left;
  padding: 10px 0;
}

th.num,
td.num {
  text-align: right;
}

tbody tr {
  border-top: 1px solid var(--border);
  cursor: pointer;
}

@media (hover: hover) and (pointer: fine) {
  tbody tr:hover {
    background: var(--surface);
  }
}

/* toute la ligne est cliquable : toute la ligne répond à l'appui */
tbody tr:active {
  background: var(--surface);
}

/* toucher : comme les listes d'iOS, on attend un instant ; un défilement annule l'appui avant que la ligne s'allume */
@media (hover: none) {
  tbody tr:active {
    transition: background 0s 80ms;
  }
}

td {
  padding: 12px 0;
  vertical-align: middle;
}

td.num {
  width: 72px;
  white-space: nowrap;
  padding-left: 12px;
}

td.score {
  padding-right: 12px;
  color: var(--accent);
  font-weight: 700;
}

th:first-child {
  padding-left: 12px;
}

th:last-child {
  padding-right: 12px;
}

.thumb {
  width: 60px;
  padding-left: 12px;
}

.thumb img,
.thumb-ph {
  width: 48px;
  height: 72px;
  object-fit: cover;
  border-radius: var(--radius-thumb);
  display: block;
}

.thumb-ph {
  background: var(--surface);
}

.identity {
  width: 40%; /* sinon la colonne des heures prend la place et les titres s'empilent sur 3 lignes */
  padding-left: 12px;
}

.identity a {
  color: var(--text);
  font-size: 16px;
  font-weight: 700;
  letter-spacing: -0.01em;
  text-decoration: none;
}

/* pas de lien étiré (::after en absolute) : Safari ignore position: relative sur <tr>,
   le calque couvrait alors la page entière, filtres compris */
.identity a:focus-visible {
  outline: none;
}

tr:has(a:focus-visible) {
  outline: 2px solid var(--text);
  outline-offset: -2px;
}

.sub {
  display: block;
  margin-top: 4px;
  font-size: 13px;
}

.phone-only {
  display: none;
}

.cinemas {
  background: var(--surface);
  border-radius: var(--radius-card);
  padding: var(--pad);
}

.panel-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  margin-bottom: 8px;
}

.cinemas ul {
  list-style: none;
  padding: 0;
  margin: 0;
}

.cinemas li {
  padding: 12px 0;
  border-top: 1px solid var(--divider);
}

.cinemas li:first-child {
  border-top: 0;
}

.name {
  font-weight: 500;
}

/* chargement : la forme de la page, sans contenu */
.bar {
  display: block;
  height: 12px;
  border-radius: var(--radius-thumb);
  background: var(--raised);
}

.bar.heading {
  width: 70%;
  height: 24px;
}

.bar.rating-bar {
  width: 64px;
  height: 30px;
  margin-bottom: 6px;
}

.bar.w-25 {
  width: 25%;
}

.bar.w-40 {
  width: 40%;
}

.bar.w-60 {
  width: 60%;
}

.bar.w-80 {
  width: 80%;
}

.cinema-placeholders li {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.backdrop.placeholder {
  background: var(--raised);
  opacity: 0.5;
}

.skeleton-rows {
  margin: 0;
  padding: 0;
  list-style: none;
}

.skeleton-rows li {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px;
  border-top: 1px solid var(--border);
}

.poster-ph {
  flex: none;
  width: 48px;
  height: 72px;
  border-radius: var(--radius-thumb);
  background: var(--surface);
}

.skeleton-rows .lines {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 8px;
}

.skeleton-rows .bar {
  background: var(--surface);
}

/* prochaines sorties : une rangée d'affiches qui défile à l'horizontale */
.coming-soon {
  margin-top: 40px;
}

/* ce qu'est Bobine : la phrase à gauche, quatre faits à droite, sur un fond un cran plus clair */
.about {
  display: grid;
  grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
  gap: 32px 48px;
  margin-top: 56px;
  padding: 32px;
  border-radius: var(--radius-card);
  background: var(--surface);
}

.about h2 {
  margin: 0;
  font-size: 28px;
  letter-spacing: -0.03em;
}

.about-intro p {
  max-width: 42ch;
  margin: 12px 0 0;
  color: var(--text);
  font-size: 17px;
  line-height: 1.5;
}

.about-facts {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 24px 32px;
  margin: 0;
}

.about-facts dt {
  font-weight: 700;
}

.about-facts dd {
  margin: 4px 0 0;
  color: var(--muted);
  line-height: 1.5;
}

.about-facts a {
  color: var(--accent);
  font-weight: 600;
  text-decoration: none;
}

@media (hover: hover) and (pointer: fine) {
  .about-facts a:hover {
    text-decoration: underline;
  }
}

/* tablette et téléphone : la phrase au-dessus, les faits l'un sous l'autre */
@media (max-width: 900px) {
  .about {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 640px) {
  .about {
    margin-top: 40px;
    padding: 24px 20px;
  }

  .about h2 {
    font-size: 24px;
  }

  .about-facts {
    grid-template-columns: minmax(0, 1fr);
    gap: 18px;
  }
}

.coming-soon ul {
  display: flex;
  gap: var(--gap);
  margin: 14px 0 0;
  padding: 0 0 8px;
  list-style: none;
  overflow-x: auto;
  scroll-snap-type: x proximity;
  scrollbar-width: thin;
}

.coming-soon li {
  flex: none;
  width: 140px;
  scroll-snap-align: start;
}

.coming-soon a {
  display: block;
  color: var(--text);
  text-decoration: none;
  border-radius: var(--radius-thumb);
}

.coming-soon img,
.no-poster {
  display: block;
  width: 100%;
  aspect-ratio: 2 / 3;
  object-fit: cover;
  border-radius: var(--radius-thumb);
  background: var(--surface);
  transition: opacity 0.15s;
}

@media (hover: hover) and (pointer: fine) {
  .coming-soon a:hover img {
    opacity: 0.85;
  }
}

.coming-soon .title {
  display: -webkit-box;
  margin-top: 8px;
  font-weight: 500;
  line-height: 1.3;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

@media (hover: hover) and (pointer: fine) {
  .coming-soon a:hover .title {
    text-decoration: underline;
  }
}

.text-action {
  background: none;
  border: 0;
  padding: 0;
  color: var(--text);
  font: inherit;
  font-weight: 500;
  text-decoration: none;
  cursor: pointer;
}

@media (hover: hover) and (pointer: fine) {
  .text-action:hover {
    text-decoration: underline;
  }
}

.empty,
.error {
  padding: 28px var(--pad);
  color: var(--muted);
}

.error {
  background: var(--surface);
  border-radius: var(--radius-card);
}

button:focus-visible,
a:focus-visible {
  outline: 2px solid var(--text);
  outline-offset: 3px;
}

.filters-toggle,
.sheet-head,
.sheet-backdrop {
  display: none;
}

/* ordinateur : le panneau n'existe pas, les filtres restent en place */
.sheet {
  display: contents;
}

/* tablet and phone */
@media (max-width: 900px) {
  .columns {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 640px) {
  /* téléphone : l'image en vedette ouvre la page, sous le logo ; le titre « À l'affiche » passe au catalogue */
  .home {
    position: relative;
    display: flex;
    flex-direction: column;
    padding: 0 16px 48px;
  }

  .title-row :not([role='status']) {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
  }

  .title-row:not(:has([role='status'])) {
    margin: 0;
  }

  .title-row [role='status'] {
    margin-top: 16px;
  }

  .feature {
    order: -1;
    min-height: 470px;
    margin: -56px -16px 0; /* remonte sous l'en-tête transparent */
    border-radius: 0;
  }

  .feature:has(.empty) {
    margin-top: 0; /* pas d'image sous l'en-tête : le message passerait sous le logo */
  }

  .lead-info {
    padding: 18px 16px 20px;
  }

  /* le bouton Filtres flotte en haut à droite, sur l'image, à hauteur du logo */
  .filters-toggle {
    position: absolute;
    z-index: 3;
    top: -44px;
    right: 16px;
  }

  /* téléphone : le titre du catalogue devient visible */
  .catalogue-title.visually-hidden {
    position: static;
    width: auto;
    height: auto;
    overflow: visible;
    clip: auto;
    grid-column: 1;
    margin: 0 0 12px;
  }

  .columns {
    margin-top: 24px;
  }

  /* la liste devient un carrousel d'affiches, comme la maquette */
  table {
    display: block;
    width: auto;
    margin: 0 -16px;
  }

  tbody {
    display: flex;
    gap: 12px;
    padding: 0 16px 4px;
    overflow-x: auto;
    overscroll-behavior-x: contain;
    scroll-snap-type: x mandatory;
    scroll-padding-left: 16px;
    scrollbar-width: none;
  }

  tbody tr {
    display: flex;
    flex-direction: column;
    flex: none;
    width: 128px;
    border-top: 0;
    scroll-snap-align: start;
  }

  tbody td {
    display: block;
    padding: 0;
  }

  td.num,
  .identity .sub:not(.phone-only) {
    display: none;
  }

  .thumb {
    width: auto;
    padding: 0;
  }

  .thumb img,
  .thumb-ph {
    width: 128px;
    height: 192px;
    border-radius: 12px;
  }

  .identity {
    width: auto;
    padding: 8px 0 0;
  }

  .identity a {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    font-size: 14px;
  }

  .identity .sub {
    margin-top: 2px;
    font-size: 12px;
  }

  /* un appui enfonce l'affiche au lieu d'allumer un fond ; le délai laisse passer un défilement */
  tbody tr:active {
    background: none;
    transform: scale(0.97);
    transition: transform 160ms var(--ease-out) 80ms;
  }

  .phone-only {
    display: block;
  }

  .synopsis {
    display: none; /* sur l'image, le résumé serait illisible : il reste sur la page du film */
  }

  /* la barre s'efface dans la grille du catalogue : le compte à droite du titre,
     la recherche en pleine largeur, les deux menus côte à côte, de même largeur */
  .catalogue {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }

  .catalogue > *,
  .toolbar :deep(.search) {
    grid-column: 1 / -1;
  }

  .toolbar,
  .toolbar-end {
    display: contents;
  }

  .toolbar .count {
    grid-area: 1 / 2;
    justify-self: end;
    align-self: center;
    margin-bottom: 12px; /* la même marge que le titre : les deux restent centrés l'un sur l'autre */
    font-size: var(--fs-small);
  }

  .toolbar :deep(.search) {
    width: 100%;
  }

  .toolbar select {
    transition:
      border-color 150ms ease,
      transform 160ms var(--ease-out);
  }

  /* un appui enfonce le menu, comme les autres boutons */
  .toolbar select:active {
    transform: scale(0.97);
  }

  thead,
  td.num:not(.score) {
    display: none;
  }

  .filters-toggle {
    display: inline-flex;
    align-items: center;
    height: 32px;
    padding: 0 14px;
    background: rgb(255 255 255 / 0.16);
    -webkit-backdrop-filter: blur(20px);
    backdrop-filter: blur(20px);
    font-size: 13px;
    border: 0;
    border-radius: var(--radius-pill);
    color: var(--text);
    font-weight: 600;
    transition: transform 160ms var(--ease-out);
  }

  .filters-toggle:active {
    transform: scale(0.97);
  }

  .sheet {
    display: block;
    position: fixed;
    z-index: 30;
    inset: auto 0 0;
    max-height: calc(100dvh - 24px); /* petit écran ou grand texte : le panneau défile, Terminé reste atteignable */
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 10px 16px calc(20px + env(safe-area-inset-bottom));
    background: var(--surface);
    border-radius: 24px 24px 0 0;
    transform: translateY(100%);
    visibility: hidden; /* fermé : hors de portée du clavier et des lecteurs d'écran */
    /* fermeture plus rapide que l'ouverture ; visibility attend la fin du glissement */
    transition:
      transform 220ms var(--ease-out),
      visibility 0s 220ms;
  }

  .sheet.open {
    transform: none;
    visibility: visible;
    transition: transform 320ms var(--ease-drawer);
  }

  .sheet:focus {
    outline: none;
  }

  /* poignée : le panneau se lit comme une feuille iOS */
  .sheet::before {
    content: '';
    display: block;
    width: 36px;
    height: 5px;
    margin: 0 auto 12px;
    border-radius: var(--radius-pill);
    background: var(--control);
  }

  .sheet-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 14px;
  }

  .sheet-title {
    font-size: 20px;
    font-weight: 800;
    letter-spacing: -0.02em;
  }

  .sheet-done {
    padding: 8px 0 8px 16px;
    background: none;
    border: 0;
    color: var(--text);
    font-weight: 600;
  }

  .sheet-backdrop {
    display: block;
    position: fixed;
    z-index: 25;
    inset: 0;
    background: rgb(0 0 0 / 0.55);
    opacity: 0;
    pointer-events: none;
    transition: opacity 200ms var(--ease-out);
  }

  .sheet-backdrop.open {
    opacity: 1;
    pointer-events: auto;
  }

  .filters {
    gap: 14px;
    margin: 0;
  }

  /* téléphone : jours et cinémas défilent de côté, d'un bord à l'autre du panneau */
  .days,
  .places {
    display: flex;
    flex-wrap: nowrap;
    width: auto;
    align-self: stretch;
    margin: 0 -16px;
    padding: 0 16px;
    overflow-x: auto;
    overscroll-behavior-x: contain;
    scrollbar-width: none;
  }

  .days button {
    flex: none;
    width: 60px;
    padding: 8px 0;
    background: var(--raised);
  }

  .days strong {
    font-size: 20px;
  }

  .places button {
    flex: none;
    width: 168px;
    background: var(--raised);
  }

  /* une heure sur deux : 14 étiquettes ne tiennent pas sur 360 px */
  .ticks span:nth-child(even) {
    display: none;
  }
}

@media (max-width: 640px) and (prefers-reduced-motion: reduce) {
  .sheet,
  .sheet.open {
    transition: visibility 0s; /* pas de glissement : le panneau apparaît, sans bouger */
  }
}
</style>
