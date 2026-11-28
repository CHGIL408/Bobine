import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import TonightView from '../TonightView.vue'
import { getMovies, getCinemas, getUpcomingShowtimes } from '@/services/api'

vi.mock('@/services/api', () => ({
  getMovies: vi.fn(),
  getCinemas: vi.fn(),
  getUpcomingShowtimes: vi.fn(),
}))

const MOVIES = [
  { _id: 'wicker', title: 'Wicker', duration: 105, poster: 'w', genre: ['Horreur', 'Thriller', 'Drame'], scores: { imdb: 7.4 } },
  { _id: 'dune', title: 'Dune', duration: 165, poster: null },
  { _id: 'court', title: 'Court métrage', duration: null, poster: 'c' },
]
const CINEMAS = [
  { _id: 'c1', name: 'Cinéma Cineplex Odeon Beauport', address: '825, rue Clemenceau' },
  { _id: 'c2', name: 'Cinéma Cineplex Odeon Ste-Foy' },
]
// Heure de Québec en novembre 2026 : UTC-5. "Maintenant" = dimanche 1er nov., 19 h.
const at = (local) => new Date(`${local}-05:00`).toISOString()
const SHOWTIMES = [
  { _id: 'old', movie: 'dune', cinema: 'c1', datetime: at('2026-11-01T18:30:00') }, // 30 min : trop tard
  { _id: 's1', movie: 'wicker', cinema: 'c2', datetime: at('2026-11-01T18:50:00') }, // commencée il y a 10 min
  { _id: 's2', movie: 'dune', cinema: 'c1', datetime: at('2026-11-01T19:10:00'), format: 'IMAX' },
  { _id: 's3', movie: 'court', cinema: 'c1', datetime: at('2026-11-01T19:40:00') },
  { _id: 's4', movie: 'wicker', cinema: 'c1', datetime: at('2026-11-01T21:30:00'), format: 'Standard' },
  { _id: 's5', movie: 'inconnu', cinema: 'c1', datetime: at('2026-11-01T22:00:00') }, // film retiré
  { _id: 't1', movie: 'dune', cinema: 'c2', datetime: at('2026-11-02T13:00:00') },
]

const mountTonight = async () => {
  const w = mount(TonightView, {
    global: { stubs: { RouterLink: { props: ['to'], template: '<a :href="to"><slot /></a>' } } },
  })
  await flushPromises()
  return w
}
const titles = (w) => w.findAll('.card .title').map((t) => t.text())
const card = (w, title) => w.findAll('.card').find((c) => c.find('.title').text() === title)
// ce que dit une carte sous l'affiche : [heure, format, quand · cinéma, les autres]
const says = (c) => [c.find('.time').text(), c.find('.format').exists() ? c.find('.format').text() : '', c.find('.where').text(), c.find('.others').text()]
const chip = (w, name) => w.findAll('.chips button').find((b) => b.text().startsWith(name))

describe('TonightView', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
    vi.setSystemTime(new Date(at('2026-11-01T19:00:00')))
    getMovies.mockReset().mockResolvedValue(MOVIES)
    getCinemas.mockReset().mockResolvedValue(CINEMAS)
    getUpcomingShowtimes.mockReset().mockResolvedValue(SHOWTIMES)
  })
  afterEach(() => vi.useRealTimers())

  it("montre une affiche par film avec sa prochaine séance, dans l'ordre de l'heure affichée", async () => {
    const w = await mountTonight()
    expect(getUpcomingShowtimes).toHaveBeenCalledWith({ since: 15 })
    expect(w.find('.subline').text()).toBe('Il est 19 h 00 · 3 films, 4 séances d’ici minuit')
    // Wicker a une séance commencée à 18 h 50, cachée : il passe après, à sa prochaine de 21 h 30
    expect(titles(w)).toEqual(['Dune', 'Court métrage', 'Wicker'])
    // la commencée de 18 h 50 cède la place à la prochaine
    expect(says(card(w, 'Wicker'))).toEqual(['21 h 30', '', 'dans 2 h 30 · Odeon Beauport', 'et 1 autre ce soir'])
    expect(says(card(w, 'Court métrage'))).toEqual(['19 h 40', '', 'dans 40 min · Odeon Beauport', 'seule séance ce soir'])
    expect(card(w, 'Wicker').attributes('href')).toBe('/movies/wicker')
    expect(card(w, 'Wicker').attributes('aria-label')).toBe('Wicker, prochaine séance à 21 h 30, Odeon Beauport, et 1 autre ce soir')
  })

  it("pose « dans 10 min » sur l'affiche quand c'est bientôt, et met la prochaine séance de la page en or", async () => {
    const w = await mountTonight()
    const dune = card(w, 'Dune')
    expect(dune.find('.soon').text()).toBe('dans 10 min')
    expect(says(dune)).toEqual(['19 h 10', 'IMAX', 'Odeon Beauport', 'seule séance ce soir']) // pas deux fois le délai
    expect(dune.find('.time').classes()).toContain('gold')
    expect(w.findAll('.time.gold')).toHaveLength(1)
    expect(card(w, 'Court métrage').find('.soon').exists()).toBe(false) // 40 min : sous l'heure, pas sur l'affiche
  })

  it('filtre par cinéma avec le nombre de séances de chacun', async () => {
    const w = await mountTonight()
    expect(w.findAll('.chips button').map((b) => b.text().replace(/\s+/g, ' '))).toEqual(['Tous les cinémas4', 'Odeon Ste-Foy1', 'Odeon Beauport3'])
    await chip(w, 'Odeon Ste-Foy').trigger('click')
    expect(chip(w, 'Odeon Ste-Foy').attributes('aria-pressed')).toBe('true')
    expect(titles(w)).toEqual(['Wicker'])
    // à Ste-Foy, Wicker n'a que sa séance commencée
    const wicker = card(w, 'Wicker')
    expect(says(wicker)).toEqual(['18 h 50', '', 'A commencé il y a 10 min · Odeon Ste-Foy', 'seule séance ce soir'])
    expect(wicker.find('.time').classes()).toContain('started')
    await chip(w, 'Tous').trigger('click')
    expect(titles(w)).toHaveLength(3)
  })

  it('retire une séance commencée depuis plus de 15 min quand l’heure avance', async () => {
    const w = await mountTonight()
    vi.advanceTimersByTime(6 * 60e3) // 19 h 06 : la séance de 18 h 50 a 16 min
    await flushPromises()
    expect(titles(w)[0]).toBe('Dune')
  })

  it('montre les premières séances de demain quand il ne reste rien ce soir', async () => {
    vi.setSystemTime(new Date(at('2026-11-01T23:30:00')))
    const w = await mountTonight()
    expect(w.find('.subline').exists()).toBe(false) // le message ci-dessous suffit
    expect(w.find('.message').text()).toContain('Plus de séances ce soir')
    expect(w.find('.block-title').text()).toBe('Demain')
    expect(says(card(w, 'Dune'))).toEqual(['13 h 00', '', 'Odeon Ste-Foy', 'seule séance demain']) // pas de « dans 13 h »
    expect(card(w, 'Dune').find('.soon').exists()).toBe(false)
  })

  it('montre la forme de la page pendant le chargement, puis explique une attente longue', async () => {
    getUpcomingShowtimes.mockReturnValue(new Promise(() => {}))
    const w = await mountTonight()
    expect(w.find('.skeleton').exists()).toBe(true)
    expect(w.find('[role=status]').text()).toBe('Chargement des séances…')
    vi.advanceTimersByTime(3000)
    await flushPromises()
    expect(w.find('[role=status]').text()).toMatch(/serveur se réveille/)
  })

  it('propose de réessayer en cas d’erreur', async () => {
    getUpcomingShowtimes.mockRejectedValueOnce(new Error('panne'))
    const w = await mountTonight()
    expect(w.find('[role=alert]').text()).toContain('Impossible de charger les séances.')
    await w.find('[role=alert] button').trigger('click')
    await flushPromises()
    expect(titles(w)).toHaveLength(3)
  })

  it("remplace une affiche qui ne se charge pas par la place vide prévue", async () => {
    const w = await mountTonight()
    const first = () => card(w, 'Wicker')
    expect(first().find('img').exists()).toBe(true)
    await first().find('img').trigger('error')
    expect(first().find('img').exists()).toBe(false)
    expect(first().find('.poster').exists()).toBe(true) // la place grise de l'affiche reste
  })

  it('passé minuit, une page restée ouverte recharge et montre la nouvelle journée', async () => {
    // triées par heure, comme l'API
    getUpcomingShowtimes.mockResolvedValue([
      ...SHOWTIMES.slice(0, -1),
      { _id: 't0', movie: 'wicker', cinema: 'c1', datetime: at('2026-11-02T00:30:00') },
      SHOWTIMES.at(-1),
    ])
    vi.setSystemTime(new Date(at('2026-11-01T23:50:00')))
    const w = await mountTonight()
    expect(w.find('.block-title').text()).toBe('Demain')
    expect(titles(w)).toEqual(['Wicker', 'Dune'])

    vi.setSystemTime(new Date(at('2026-11-02T00:59:00')))
    vi.advanceTimersByTime(60e3) // 1 h : nouveau jour, la page recharge
    await flushPromises()
    expect(getUpcomingShowtimes).toHaveBeenCalledTimes(2)
    expect(w.find('.block-title').exists()).toBe(false)
    expect(w.find('.subline').text()).toContain('1 séance d’ici minuit') // la séance de 0 h 30 est passée
    expect(titles(w)).toEqual(['Dune'])
  })
})
