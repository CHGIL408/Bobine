import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia } from 'pinia'
import HomeView from '../HomeView.vue'
import { getMovies, getCinemas, getUpcomingShowtimes, getComingSoon } from '@/services/api.js'

vi.mock('@/services/api.js', () => ({
  getMovies: vi.fn(),
  getCinemas: vi.fn(),
  getUpcomingShowtimes: vi.fn(),
  getComingSoon: vi.fn(),
}))

const MOVIES = [
  { _id: 'dune', title: 'Dune : Deuxième partie', genre: ['Science-Fiction', 'Aventure'], rating: 8.127, duration: 165, releaseDate: '2024-02-27T00:00:00.000Z', backdrop: 'https://image.tmdb.org/t/p/w500/dune.jpg', poster: 'p1' },
  { _id: 'opp', title: 'Oppenheimer', genre: ['Drame', 'Histoire'], rating: 8.025, duration: 181, releaseDate: '2023-07-19T00:00:00.000Z', poster: 'p2' },
  { _id: 'inc', title: 'Inception', genre: ['Action', 'Science-Fiction'], rating: 8.372, duration: 125, poster: 'p3' },
]
const CINEMAS = [
  { _id: 'c1', name: 'Cinéma Cineplex Odeon Beauport', address: '825 Rue Clemenceau', city: 'Québec' },
  { _id: 'c2', name: 'Cinéma Cineplex Odeon Ste-Foy', address: '1200 Autoroute Duplessis', city: 'Québec' },
]
// Heure de Québec en novembre 2026 : UTC-5. "Maintenant" = dimanche 1er nov., 15 h.
const at = (local) => new Date(`${local}-05:00`).toISOString()
const SHOWTIMES = [
  { _id: 's1', movie: 'opp', cinema: 'c1', datetime: at('2026-11-01T13:00:00') }, // déjà passée
  { _id: 's2', movie: 'dune', cinema: 'c2', datetime: at('2026-11-01T16:30:00') },
  { _id: 's3', movie: 'inc', cinema: 'c1', datetime: at('2026-11-01T19:30:00') },
  { _id: 's4', movie: 'dune', cinema: 'c2', datetime: at('2026-11-01T21:35:00'), format: 'DBOX' },
  { _id: 's5', movie: 'inc', cinema: 'c2', datetime: at('2026-11-02T16:00:00') },
  { _id: 's6', movie: 'opp', cinema: 'c1', datetime: at('2026-11-02T18:00:00') },
  { _id: 's7', movie: 'dune', cinema: 'c1', datetime: at('2026-11-03T20:00:00') },
]

const push = vi.fn()
// jsdom n'a pas matchMedia : on garde le dernier écouteur pour simuler une fenêtre élargie
let mediaChange
window.matchMedia = () => ({ addEventListener: (_, fn) => (mediaChange = fn), removeEventListener() {} })
const mountHome = async (options = {}) => {
  const wrapper = mount(HomeView, {
    ...options,
    global: {
      mocks: { $router: { push } },
      plugins: [createPinia()],
      stubs: { RouterLink: { props: ['to'], template: '<a :href="to"><slot /></a>' } },
    },
  })
  await flushPromises()
  return wrapper
}
const rowTitles = (w) => w.findAll('tbody .identity a').map((a) => a.text())
const leadTitle = (w) => w.find('.feature h2').text()
const count = (w) => w.find('.count').text()
const clickTab = (w, name) => w.findAll('.catalogue .tabs button').find((b) => b.text() === name).trigger('click')
const search = (w, text) => w.find('input[type=search]').setValue(text)
const choose = (w, label, value) => w.find(`[aria-label="${label}"]`).setValue(value)
const pick = (w, group, text) =>
  w.findAll(`[aria-label="${group}"] button`).find((b) => b.text().includes(text)).trigger('click')
const setHour = (w, minutes) => w.find('[aria-label="Dès quelle heure"]').setValue(minutes)

describe('HomeView', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(at('2026-11-01T15:00:00')))
    getMovies.mockReset().mockResolvedValue(MOVIES)
    getCinemas.mockReset().mockResolvedValue(CINEMAS)
    getUpcomingShowtimes.mockReset().mockResolvedValue(SHOWTIMES)
    getComingSoon.mockReset().mockResolvedValue([])
    push.mockReset()
  })
  afterEach(() => vi.useRealTimers())

  it('résume le catalogue et met le mieux noté en vedette', async () => {
    const w = await mountHome()
    expect(w.find('.subline').text().replace(/\s+/g, ' ')).toBe(
      '3 films · le mieux noté : Inception, 8,4 /10',
    )
    expect(leadTitle(w)).toBe('Inception')
    expect(w.find('.feature a').attributes('href')).toBe('/movies/inc')
    expect(rowTitles(w)).toEqual(['Inception', 'Dune : Deuxième partie', 'Oppenheimer']) // la vedette reste dans la liste
    expect(getMovies).toHaveBeenCalledWith({ showing: true })
  })

  it('ouvre le film quand on touche n’importe où sur la ligne', async () => {
    const w = await mountHome()
    await w.findAll('tbody tr')[1].find('td.score').trigger('click')
    expect(push).toHaveBeenCalledWith('/movies/dune')
  })

  it('laisse le lien du titre et Ctrl/Cmd-clic au navigateur', async () => {
    const row = (await mountHome()).findAll('tbody tr')[1]
    await row.find('.identity a').trigger('click')
    await row.find('td.score').trigger('click', { metaKey: true })
    await row.find('td.score').trigger('click', { ctrlKey: true })
    expect(push).not.toHaveBeenCalled()
  })

  it('formate note et durée à la française, avec un tiret si absent', async () => {
    const w = await mountHome()
    expect(w.find('.feature .meta').text()).toBe('— · 2 h 05 · Action, Science-Fiction')
    const dune = w.findAll('tbody tr')[1].findAll('td.num:not(.times)').map((td) => td.text())
    expect(dune).toEqual(['2 h 45', '8,1 /10'])
  })

  it("affiche un tiret au lieu de 0,0 quand personne n'a encore voté", async () => {
    getMovies.mockResolvedValue([MOVIES[2], { ...MOVIES[1], rating: 0 }])
    const w = await mountHome()
    expect(w.findAll('tbody td.score')[1].text()).toBe('—')
  })

  it('indique la prochaine séance du film en vedette et les prochaines heures de chaque film', async () => {
    const w = await mountHome()
    expect(w.find('.next').text().replace(/\s+/g, ' ')).toBe(
      "Prochaine séance : Aujourd'hui 19 h 30 · Odeon Beauport",
    )
    const times = w.findAll('tbody td.times').map((td) => td.text().replaceAll('\u00a0', ' '))
    expect(times).toEqual(["Aujourd'hui 19 h 30", "Aujourd'hui 16 h 30, 21 h 35 DBOX", 'Demain 18 h 00']) // la séance de 13 h est passée
  })

  it('n’affiche qu’une fois une même heure jouée dans deux cinémas', async () => {
    getUpcomingShowtimes.mockResolvedValue([
      { _id: 'a', movie: 'inc', cinema: 'c1', datetime: at('2026-11-01T19:30:00') },
      { _id: 'b', movie: 'inc', cinema: 'c2', datetime: at('2026-11-01T19:30:00') },
      { _id: 'c', movie: 'inc', cinema: 'c2', datetime: at('2026-11-01T19:30:00'), format: 'IMAX' },
    ])
    const w = await mountHome()
    expect(w.find('tbody td.times').text().replaceAll('\u00a0', ' ')).toBe("Aujourd'hui 19 h 30, 19 h 30 IMAX")
  })

  it("propose les jours qui ont des séances et l'ensemble des cinémas", async () => {
    const w = await mountHome()
    const days = w.findAll('[aria-label="Jour"] button').map((b) => b.attributes('aria-label'))
    expect(days).toEqual(['Toute la semaine', "Aujourd'hui", 'Demain', 'mar. 3 nov.'])
    const cinemas = w.findAll('[aria-label="Cinéma"] strong').map((t) => t.text())
    expect(cinemas).toEqual(['Tous les cinémas', 'Odeon Beauport', 'Odeon Ste-Foy'])
  })

  it('filtre par jour', async () => {
    const w = await mountHome()
    await pick(w, 'Jour', 'Dem.')
    expect(leadTitle(w)).toBe('Inception')
    expect(w.find('.next').text()).toContain('Demain 16 h 00 · Odeon Ste-Foy')
    expect(rowTitles(w)).toEqual(['Inception', 'Oppenheimer'])
    expect(count(w)).toBe('2 films')
  })

  it("filtre à partir d'une heure", async () => {
    const w = await mountHome()
    expect(w.find('.tip').text()).toBe('À toute heure')
    await setHour(w, 21 * 60 + 30)
    expect(w.find('.tip').text()).toBe('Dès 21 h 30')
    expect(w.find('[aria-label="Dès quelle heure"]').attributes('aria-valuetext')).toBe('Dès 21 h 30')
    expect(leadTitle(w)).toBe('Dune : Deuxième partie')
    expect(count(w)).toBe('1 film')
    await setHour(w, 21 * 60 + 45)
    expect(count(w)).toBe('0 film')
    await setHour(w, 9 * 60) // tout à gauche = toute heure : pas de filtre actif
    expect(count(w)).toBe('3 films')
    expect(w.find('.reset').exists()).toBe(false)
  })

  it('trie la liste de A à Z sans changer la vedette', async () => {
    const w = await mountHome()
    await choose(w, 'Trier', 'title')
    expect(rowTitles(w)).toEqual(['Dune : Deuxième partie', 'Inception', 'Oppenheimer'])
    expect(leadTitle(w)).toBe('Inception')
  })

  it('filtre par cinéma', async () => {
    const w = await mountHome()
    await pick(w, 'Cinéma', 'Odeon Beauport')
    expect(count(w)).toBe('3 films')
    expect(w.findAll('tbody td.times').map((td) => td.text().replaceAll('\u00a0', ' '))).toEqual(["Aujourd'hui 19 h 30", 'mar. 3 nov. 20 h 00', 'Demain 18 h 00'])
  })

  it('filtre par format, parmi ceux qui ont des séances', async () => {
    const w = await mountHome()
    const options = w.findAll('[aria-label="Format"] button').map((b) => b.text())
    expect(options).toEqual(['Tout format', 'Standard', 'DBOX'])
    await pick(w, 'Format', 'DBOX')
    expect(rowTitles(w)).toEqual(['Dune : Deuxième partie'])
    expect(w.find('tbody td.times').text().replaceAll('\u00a0', ' ')).toBe("Aujourd'hui 21 h 35 DBOX")
    await w.find('.reset').trigger('click')
    expect(count(w)).toBe('3 films')
  })

  it('ouvre les filtres dans un panneau, compte les filtres actifs et se ferme avec Échap', async () => {
    const w = await mountHome({ attachTo: document.body })
    const toggle = w.find('.filters-toggle')
    expect(toggle.text()).toBe('Filtres')
    await toggle.trigger('click')
    expect(w.find('.sheet').classes()).toContain('open')
    expect(toggle.attributes('aria-expanded')).toBe('true')
    await pick(w, 'Format', 'DBOX')
    await pick(w, 'Cinéma', 'Odeon Ste-Foy')
    expect(toggle.text().replace(/\s+/g, ' ')).toBe('Filtres · 2')
    await w.find('.sheet').trigger('keydown', { key: 'Escape' })
    expect(w.find('.sheet').classes()).not.toContain('open')
    expect(document.activeElement).toBe(toggle.element) // le focus revient au bouton
    w.unmount()
  })

  it('le panneau est un dialogue : Tab y boucle, Échap ferme d’ailleurs, élargir la fenêtre le ferme', async () => {
    const w = await mountHome({ attachTo: document.body })
    await w.find('.filters-toggle').trigger('click')
    const sheet = w.find('.sheet')
    expect(sheet.attributes('role')).toBe('dialog')
    expect(sheet.attributes('aria-modal')).toBe('true')
    const last = sheet.findAll('button').at(-1)
    last.element.focus()
    await last.trigger('keydown', { key: 'Tab' })
    expect(document.activeElement).toBe(w.find('.sheet-done').element)
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await flushPromises()
    expect(sheet.classes()).not.toContain('open')
    await w.find('.filters-toggle').trigger('click')
    mediaChange({ matches: false })
    await flushPromises()
    expect(sheet.classes()).not.toContain('open')
    expect(sheet.attributes('role')).toBeUndefined()
    w.unmount()
  })

  it('affiche un message sans résultat, puis réinitialise jour, heure et cinéma', async () => {
    const w = await mountHome()
    expect(w.find('.reset').exists()).toBe(false)
    await pick(w, 'Jour', 'Dem.')
    await setHour(w, 21 * 60)
    expect(count(w)).toBe('0 film')
    expect(w.text()).toContain('Aucun film ne correspond à ces critères.')
    await w.find('.reset').trigger('click')
    expect(count(w)).toBe('3 films')
    expect(w.find('.reset').exists()).toBe(false)
  })

  it('combine genre, recherche et filtres de séance', async () => {
    const w = await mountHome()
    await clickTab(w, 'Science-Fiction')
    await search(w, 'DUNE')
    expect(leadTitle(w)).toBe('Dune : Deuxième partie')
    await pick(w, 'Cinéma', 'Odeon Beauport')
    expect(w.find('.next').text()).toContain('mar. 3 nov. 20 h 00 · Odeon Beauport')
    await clickTab(w, 'Tous')
    expect(count(w)).toBe('1 film') // la recherche « dune » est conservée
  })

  it('jours en cases et règle des heures au quart d’heure', async () => {
    const w = await mountHome()
    const cases = w.findAll('.days button')
    expect(cases.map((b) => b.text())).toEqual(['SemaineTout', 'Auj.1', 'Dem.2', 'mar.3'])
    await cases[2].trigger('click')
    expect(cases[2].attributes('aria-pressed')).toBe('true')
    expect(count(w)).toBe('2 films')
    await setHour(w, 17 * 60 + 45)
    expect(w.find('.tip').text()).toBe('Dès 17 h 45')
    expect(count(w)).toBe('1 film') // 18 h passe, 16 h est trop tôt
    await w.find('.reset').trigger('click')
    expect(count(w)).toBe('3 films')
    expect(w.find('.tip').text()).toBe('À toute heure')
  })

  it('panneau fermé (ordinateur) : Tab sort des filtres au lieu de boucler', async () => {
    const w = await mountHome({ attachTo: document.body })
    const last = w.findAll('[aria-label="Format"] button').at(-1)
    last.element.focus()
    const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
    last.element.dispatchEvent(tab)
    expect(tab.defaultPrevented).toBe(false)
    w.unmount()
  })

  it('une séance après minuit compte dans la soirée de la veille', async () => {
    getUpcomingShowtimes.mockResolvedValue([
      { _id: 'late', movie: 'inc', cinema: 'c1', datetime: at('2026-11-02T00:10:00') },
    ])
    const w = await mountHome()
    expect(w.findAll('[aria-label="Jour"] button').map((b) => b.attributes('aria-label'))).toEqual([
      'Toute la semaine',
      "Aujourd'hui",
    ])
    await pick(w, 'Jour', 'Auj.')
    await setHour(w, 22 * 60)
    expect(count(w)).toBe('1 film')
  })

  it('un cran après « toute heure », la règle dit 10 h', async () => {
    const w = await mountHome()
    const range = w.find('[aria-label="Dès quelle heure"]')
    await range.setValue(Number(range.attributes('min')) + 15)
    expect(w.find('.tip').text()).toBe('Dès 10 h')
  })

  it("montre toujours l'onglet Favoris et explique comment en ajouter", async () => {
    const w = await mountHome()
    expect(w.findAll('.catalogue .tabs button').map((t) => t.text()).slice(0, 2)).toEqual(['Tous', 'Favoris'])
    await clickTab(w, 'Favoris')
    expect(count(w)).toBe('0 film')
    expect(w.text()).toContain("Aucun favori pour l'instant")
  })

  it('filtre sur les favoris', async () => {
    localStorage.setItem('bobine:favoris', JSON.stringify(['opp', 'film-plus-a-l-affiche']))
    const w = await mountHome()
    await clickTab(w, 'Favoris')
    expect(leadTitle(w)).toBe('Oppenheimer')
    expect(count(w)).toBe('1 film')
  })

  it("affiche l'image de fond en haute résolution", async () => {
    getMovies.mockResolvedValue([MOVIES[0]])
    const w = await mountHome()
    expect(w.find('.backdrop').attributes('src')).toBe('https://image.tmdb.org/t/p/w1280/dune.jpg')
  })

  it('liste les cinémas', async () => {
    const w = await mountHome()
    expect(w.find('.cinemas li').text()).toContain('Cinéma Cineplex Odeon Beauport')
    expect(w.find('.cinemas li').text()).toContain('825 Rue Clemenceau, Québec')
  })

  it("affiche une erreur et permet de réessayer si l'API échoue", async () => {
    getMovies.mockRejectedValueOnce(new Error('réseau'))
    const w = await mountHome()
    expect(w.find('[role=alert]').text()).toContain('Impossible de charger les films.')
    await w.find('[role=alert] button').trigger('click')
    await flushPromises()
    expect(w.find('[role=alert]').exists()).toBe(false)
    expect(leadTitle(w)).toBe('Inception')
  })

  it('affiche les prochaines sorties, sans les films déjà en salle', async () => {
    getMovies.mockResolvedValue([{ ...MOVIES[0], tmdbId: 693134 }, MOVIES[1], MOVIES[2]])
    getComingSoon.mockResolvedValue([
      { tmdbId: 693134, title: 'Dune : Deuxième partie', releaseDate: '2026-11-06', poster: 'd' },
      { tmdbId: 42, title: 'Zootopie 2', releaseDate: '2026-11-26', poster: 'z' },
      { tmdbId: 43, title: 'Sans affiche', releaseDate: '2026-12-01', poster: null },
    ])
    const w = await mountHome()
    const items = w.findAll('.coming-soon li')
    expect(items.map((li) => li.find('.title').text())).toEqual(['Zootopie 2', 'Sans affiche'])
    expect(items[0].find('.sub').text()).toBe('Sortie le 26 novembre')
    expect(items[0].find('a').attributes('href')).toBe('/movies/tmdb/42')
    expect(items[1].find('.no-poster').exists()).toBe(true)
  })

  it('cache la section si les prochaines sorties ne chargent pas, sans casser l’accueil', async () => {
    getComingSoon.mockRejectedValue(new Error('TMDB indisponible'))
    const w = await mountHome()
    expect(w.find('.coming-soon').exists()).toBe(false)
    expect(w.find('[role=alert]').exists()).toBe(false)
    expect(leadTitle(w)).toBe('Inception')
  })

  it('montre la forme de la page pendant le chargement, puis explique une attente longue', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
    vi.setSystemTime(new Date(at('2026-11-01T15:00:00')))
    let finish
    getMovies.mockReturnValue(new Promise((resolve) => (finish = resolve)))
    const w = await mountHome()
    expect(w.find('.feature').attributes('aria-busy')).toBe('true')
    expect(w.find('.skeleton-rows').exists()).toBe(true)
    expect(w.find('[role=status]').text()).toBe('Chargement des films…')

    vi.advanceTimersByTime(3000)
    await flushPromises()
    expect(w.find('[role=status]').text()).toMatch(/serveur se réveille/)

    finish(MOVIES)
    await flushPromises()
    expect(w.find('.skeleton-rows').exists()).toBe(false)
    expect(w.find('.feature').attributes('aria-busy')).toBe('false')
    expect(leadTitle(w)).toBe('Inception')
  })

  it("prend l'affiche quand la grande image du film en vedette ne se charge pas", async () => {
    getMovies.mockResolvedValue([{ ...MOVIES[0], rating: 9.9, backdrop: 'https://image.tmdb.org/t/p/w500/casse.jpg', poster: 'affiche-ok' }, MOVIES[1]])
    const w = await mountHome()
    expect(w.find('.feature img').attributes('src')).toBe('https://image.tmdb.org/t/p/w1280/casse.jpg')
    await w.find('.feature img').trigger('error')
    expect(w.find('.feature img').attributes('src')).toBe('affiche-ok')
    await w.find('.feature img').trigger('error')
    expect(w.find('.feature img').exists()).toBe(false)
    expect(w.find('.feature .backdrop.placeholder').exists()).toBe(true)
  })
})
