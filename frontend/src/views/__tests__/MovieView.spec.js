import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia } from 'pinia'
import MovieView from '../MovieView.vue'
import { getMovie, getShowtimes, getTmdbMovie } from '@/services/api'

vi.mock('@/services/api', () => ({ getMovie: vi.fn(), getShowtimes: vi.fn(), getTmdbMovie: vi.fn() }))
const router = { back: vi.fn(), push: vi.fn(), replace: vi.fn() }
const route = { path: '/movies/re', params: { id: 're' } }
vi.mock('vue-router', () => ({ useRoute: () => route, useRouter: () => router }))

const BEAUPORT = { _id: 'b', name: 'Cinéma Cineplex Odeon Beauport', address: '825 Rue Clemenceau', city: 'Québec' }
const IMAX = { _id: 'i', name: 'Cinéma Cineplex IMAX aux Galeries de la Capitale', address: '5401 Boul. des Galeries', city: 'Québec', website: 'https://www.cineplex.com' }
const MOVIE = { _id: 're', title: 'Resident Evil', genre: ['Horreur'], rating: 7.3, duration: 95, releaseDate: '2026-09-18', synopsis: 'Bryan…', poster: 'p', director: 'Zach Cregger', cast: ['Austin Abrams', 'Kali Reis'], trailerKey: 'JvUuW2n4lC4' }
// 1er nov. 2026 = heure normale à Québec (UTC-5)
const at = (local) => new Date(`${local}-05:00`).toISOString()
const SHOWTIMES = [
  { _id: 's0', cinema: BEAUPORT, datetime: at('2026-11-01T13:00:00'), format: 'Standard' }, // passée
  { _id: 's1', cinema: BEAUPORT, datetime: at('2026-11-01T19:30:00'), format: 'Standard' },
  { _id: 's2', cinema: IMAX, datetime: at('2026-11-01T16:30:00'), format: 'IMAX' },
  { _id: 's3', cinema: BEAUPORT, datetime: at('2026-11-01T16:30:00'), format: 'Standard' },
  { _id: 's4', cinema: IMAX, datetime: at('2026-11-03T21:00:00'), format: 'IMAX' },
  { _id: 's5', cinema: null, datetime: at('2026-11-01T20:00:00'), format: 'Standard' }, // cinéma supprimé
]

const mountView = async () => {
  const w = mount(MovieView, {
    global: { plugins: [createPinia()], stubs: { RouterLink: { template: '<a><slot /></a>' } } },
  })
  await flushPromises()
  return w
}
const cinemaRows = (w) =>
  w.findAll('.cinemas > li').map((li) => [li.find('.name').text(), li.findAll('.times li').map((t) => t.text())])

describe('MovieView', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(at('2026-11-01T15:00:00')))
    getMovie.mockReset().mockResolvedValue(MOVIE)
    getShowtimes.mockReset().mockResolvedValue(SHOWTIMES)
    route.params = { id: 're' }
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals() // même si un test échoue avant la fin
  })

  it('affiche la fiche du film', async () => {
    const w = await mountView()
    expect(w.find('h1').text()).toBe('Resident Evil')
    expect(w.find('.meta').text()).toBe('Sortie au Canada le 18 septembre 2026 · 1 h 35 · Horreur')
    expect(w.find('.rating').text()).toBe('7,3 /10TMDB')
    expect(w.find('.scores').exists()).toBe(false) // pas de notes OMDb : rien plutôt qu'une ligne vide
    expect(document.title).toBe('Resident Evil · Bobine')
  })

  it('affiche une prochaine sortie depuis TMDB, sans séances ni favori', async () => {
    route.params = { tmdbId: '42' }
    getTmdbMovie.mockReset().mockResolvedValue({ tmdbId: 42, title: 'Zootopie 2', genre: [], releaseDate: '2026-11-26', trailerKey: 'k' })
    const w = await mountView()
    expect(getTmdbMovie).toHaveBeenCalledWith('42')
    expect(getShowtimes).not.toHaveBeenCalled()
    expect(w.find('.meta').text()).toContain('Sortie au Canada le 26 novembre 2026')
    expect(w.find('.fav').exists()).toBe(false)
    expect(w.find('.primary').text()).toBe('Voir la bande-annonce')
    expect(w.text()).toContain('Pas encore de séances')
  })

  it('ne dit pas « pas encore sorti » quand la date de sortie est passée', async () => {
    route.params = { tmdbId: '43' }
    getTmdbMovie.mockReset().mockResolvedValue({ tmdbId: 43, title: 'Sorti ailleurs', genre: [], releaseDate: '2026-10-01' })
    const w = await mountView()
    expect(w.text()).toContain('Aucune séance prévue pour ce film dans nos cinémas.')
  })

  it('montre les séances quand la prochaine sortie est entre-temps en base', async () => {
    route.params = { tmdbId: '42' }
    getTmdbMovie.mockReset().mockResolvedValue(MOVIE)
    const w = await mountView()
    expect(getShowtimes).toHaveBeenCalledWith('re')
    expect(w.findAll('.tabs button').length).toBe(2)
  })

  it('groupe les séances à venir par jour, puis par cinéma, sans les passées', async () => {
    const w = await mountView()
    expect(w.findAll('.tabs button').map((t) => t.text())).toEqual(["Aujourd'hui", 'mar. 3 nov.'])
    expect(cinemaRows(w)).toEqual([
      ['Cinéma Cineplex IMAX aux Galeries de la Capitale', ['16 h 30IMAX']],
      ['Cinéma Cineplex Odeon Beauport', ['16 h 30', '19 h 30']], // STD n'est pas répété
    ])
    expect(w.text()).toContain('4 séances à venir dans 2 cinémas')
  })

  it('propose de réserver sur le site du cinéma quand il est connu', async () => {
    const w = await mountView()
    const [imax, beauport] = w.findAll('.cinemas > li')
    expect(imax.find('a.book').attributes('href')).toBe('https://www.cineplex.com')
    expect(imax.find('a.book').attributes('target')).toBe('_blank')
    expect(beauport.find('a.book').exists()).toBe(false)
  })

  it('change de jour', async () => {
    const w = await mountView()
    await w.findAll('.tabs button')[1].trigger('click')
    expect(cinemaRows(w)).toEqual([['Cinéma Cineplex IMAX aux Galeries de la Capitale', ['21 h 00IMAX']]])
  })

  it("n'affiche pas de note TMDB quand personne n'a encore voté, mais garde IMDb", async () => {
    getMovie.mockResolvedValue({ ...MOVIE, rating: 0, scores: { imdb: 8.4 } })
    const w = await mountView()
    expect(w.find('.rating').exists()).toBe(false)
    expect(w.find('.scores').text()).toContain('8,4')
  })

  it('affiche les notes IMDb et Rotten Tomatoes quand OMDb les connaît', async () => {
    getMovie.mockResolvedValue({ ...MOVIE, scores: { imdb: 7.8, rottenTomatoes: 91 } })
    const w = await mountView()
    expect(w.find('.scores').text()).toBe('IMDb 7,8Rotten Tomatoes91 %') // éléments séparés par le gap CSS ; « Rotten Tomatoes » lu, pas affiché
    expect(w.find('.rt circle').exists()).toBe(true) // 91 % : tomate fraîche
    getMovie.mockResolvedValue({ ...MOVIE, scores: { imdb: 6.1, rottenTomatoes: null } })
    expect((await mountView()).find('.scores').text()).toBe('IMDb 6,1')
    getMovie.mockResolvedValue({ ...MOVIE, scores: { imdb: null, rottenTomatoes: 31 } })
    expect((await mountView()).find('.rt circle').exists()).toBe(false) // sous 60 % : éclaboussure
    getMovie.mockResolvedValue({ ...MOVIE, scores: { imdb: null, rottenTomatoes: 0 } })
    expect((await mountView()).find('.scores').text()).toBe('Rotten Tomatoes0 %') // 0 % s'affiche
  })

  it('affiche la réalisation et la distribution', async () => {
    const w = await mountView()
    const credits = w.findAll('.credits dt, .credits dd').map((e) => e.text())
    expect(credits).toEqual(['Réalisation', 'Zach Cregger', 'Avec', 'Austin Abrams, Kali Reis'])
  })

  it('charge la bande-annonce seulement au clic', async () => {
    const w = await mountView()
    expect(w.find('iframe').exists()).toBe(false)
    const button = w.find('button.primary')
    expect(button.text()).toBe('Voir la bande-annonce')
    await button.trigger('click')
    expect(w.find('iframe').attributes('src')).toBe(
      'https://www.youtube-nocookie.com/embed/JvUuW2n4lC4?autoplay=1&rel=0',
    )
    expect(button.attributes('aria-expanded')).toBe('true')
    await button.trigger('click')
    expect(w.find('iframe').exists()).toBe(false)
  })

  it('ajoute le film aux favoris et le retire', async () => {
    const w = await mountView()
    const fav = w.find('button.fav')
    expect(fav.text()).toBe('Ajouter aux favoris')
    expect(fav.attributes('aria-pressed')).toBe('false')
    await fav.trigger('click')
    expect(fav.text()).toBe('Dans mes favoris')
    expect(fav.attributes('aria-pressed')).toBe('true')
    expect(fav.classes()).toContain('pop') // le cœur rebondit à l'ajout…
    await fav.trigger('click')
    expect(fav.text()).toBe('Ajouter aux favoris')
    expect(fav.classes()).not.toContain('pop') // …pas au retrait
  })

  it('partage avec le menu du téléphone quand il existe', async () => {
    const shareSpy = vi.fn().mockResolvedValue()
    vi.stubGlobal('navigator', { ...navigator, share: shareSpy })
    const w = await mountView()
    await w.find('button.share').trigger('click')
    expect(shareSpy).toHaveBeenCalledWith({
      title: 'Resident Evil',
      text: 'Resident Evil au cinéma',
      url: window.location.href,
    })
    vi.unstubAllGlobals()
  })

  it('copie le lien sinon, et le dit', async () => {
    const writeText = vi.fn().mockResolvedValue()
    vi.stubGlobal('navigator', { ...navigator, share: undefined, clipboard: { writeText } })
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
    vi.setSystemTime(new Date(at('2026-11-01T15:00:00')))
    const w = await mountView()
    await w.find('button.share').trigger('click')
    await flushPromises()
    expect(writeText).toHaveBeenCalledWith(window.location.href)
    expect(w.find('.share-status').text()).toBe('Lien copié')
    vi.advanceTimersByTime(2500) // la confirmation s'efface
    await flushPromises()
    expect(w.find('.share-status').text()).toBe('')
  })

  it("n'affiche ni bouton ni distribution quand TMDB n'en a pas", async () => {
    getMovie.mockResolvedValue({ ...MOVIE, director: null, cast: [], trailerKey: null })
    const w = await mountView()
    expect(w.find('button.primary').exists()).toBe(false)
    expect(w.find('.credits').exists()).toBe(false)
    expect(w.find('button.fav').exists()).toBe(true)
  })

  it("chaque heure télécharge la séance pour l'agenda", async () => {
    const w = await mountView()
    const link = w.find('.times a')
    expect(link.attributes('download')).toBe('resident-evil-2026-11-01-16-h-30.ics')
    expect(link.attributes('aria-label')).toBe(
      'Ajouter la séance de 16 h 30 en IMAX au Cinéma Cineplex IMAX aux Galeries de la Capitale à mon agenda',
    )
    const ics = decodeURIComponent(link.attributes('href').replace('data:text/calendar;charset=utf-8,', ''))
    expect(ics).toContain('SUMMARY:Resident Evil (IMAX)')
    expect(ics).toContain('DTSTART:20261101T213000Z')
    expect(ics).toContain('DTEND:20261101T232000Z') // film + bandes-annonces
  })

  it("indique quand il n'y a aucune séance", async () => {
    getShowtimes.mockResolvedValue([])
    const w = await mountView()
    expect(w.text()).toContain('Aucune séance prévue pour ce film dans nos cinémas.')
  })

  it('affiche une erreur et permet de réessayer', async () => {
    getMovie.mockRejectedValueOnce(new Error('réseau'))
    const w = await mountView()
    expect(w.find('[role=alert]').text()).toContain('Impossible de charger ce film.')
    await w.find('[role=alert] button').trigger('click')
    await flushPromises()
    expect(w.find('h1').text()).toBe('Resident Evil')
  })

  it("montre la page introuvable, à la même adresse, quand le film n'existe pas", async () => {
    router.replace.mockReset()
    getMovie.mockRejectedValueOnce(Object.assign(new Error('absent'), { response: { status: 404 } }))
    const w = await mountView()
    expect(router.replace).toHaveBeenCalledWith({ name: 'not-found', params: { pathMatch: ['movies', 're'] } })
    expect(w.find('[role=alert]').exists()).toBe(false)
  })

  it("« ← Films » revient en arrière depuis l'accueil, sinon ouvre l'accueil", async () => {
    const w = await mountView()
    router.back.mockReset()
    router.push.mockReset()

    window.history.replaceState({ back: '/' }, '')
    await w.find('a.back').trigger('click')
    expect(router.back).toHaveBeenCalledOnce()

    window.history.replaceState({ back: null }, '')
    await w.find('a.back').trigger('click')
    expect(router.push).toHaveBeenCalledWith('/')
  })
})
