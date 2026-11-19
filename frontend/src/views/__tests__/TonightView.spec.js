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
  { _id: 'wicker', title: 'Wicker', duration: 105, poster: 'w' },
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
const sections = (w) => w.findAll('.cinema-name').map((h) => h.text())
const titles = (w) => w.findAll('.card .title').map((t) => t.text())
// heure et format sont deux lignes de la pastille : leurs textes se suivent sans espace
const chips = (card) => card.findAll('.chip').map((c) => c.text().replace(/\s+/g, ' '))

describe('TonightView', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
    vi.setSystemTime(new Date(at('2026-11-01T19:00:00')))
    getMovies.mockReset().mockResolvedValue(MOVIES)
    getCinemas.mockReset().mockResolvedValue(CINEMAS)
    getUpcomingShowtimes.mockReset().mockResolvedValue(SHOWTIMES)
  })
  afterEach(() => vi.useRealTimers())

  it("regroupe les séances d'ici minuit par cinéma puis par film, y compris celle commencée il y a moins de 15 min", async () => {
    const w = await mountTonight()
    expect(getUpcomingShowtimes).toHaveBeenCalledWith({ since: 15 })
    expect(w.find('.subline').text()).toBe('Il est 19 h 00 · 4 séances d’ici minuit')
    // cinémas dans l'ordre de leur première séance
    expect(sections(w)).toEqual(['Odeon Ste-Foy', 'Odeon Beauport'])
    expect(w.findAll('.cinema-sub').map((p) => p.text())).toEqual(['1 séance', '825, rue Clemenceau · 3 séances'])
    expect(titles(w)).toEqual(['Wicker', 'Dune', 'Court métrage', 'Wicker'])
    const link = w.findAll('.card a')[1]
    expect(link.attributes('href')).toBe('/movies/dune')
    expect(link.attributes('aria-label')).toBe('Dune, 19 h 10')
  })

  it('pose les heures sur l’affiche : format spécial nommé, prochaine séance du cinéma en or, séance commencée signalée', async () => {
    const w = await mountTonight()
    const cards = w.findAll('.card')
    expect(chips(cards[0])).toEqual(['18 h 50'])
    expect(cards[0].find('.chip').classes()).toContain('started')
    expect(cards[0].find('.since').text()).toBe('A commencé il y a 10 min')
    expect(w.findAll('.cinema')[0].find('.chip.next').exists()).toBe(false) // rien d'autre à Ste-Foy ce soir
    expect(chips(cards[1])).toEqual(['19 h 10IMAX'])
    expect(cards[1].find('.chip').classes()).toContain('next')
    expect(chips(cards[3])).toEqual(['21 h 30']) // Standard ne se nomme pas
    expect(w.findAll('.chip.next')).toHaveLength(1)
  })

  it('met toutes les heures d’un film dans la même carte', async () => {
    getUpcomingShowtimes.mockResolvedValue([
      ...SHOWTIMES,
      { _id: 's6', movie: 'dune', cinema: 'c1', datetime: at('2026-11-01T22:30:00') },
    ].sort((a, b) => a.datetime.localeCompare(b.datetime)))
    const w = await mountTonight()
    const dune = w.findAll('.card')[1]
    expect(chips(dune)).toEqual(['19 h 10IMAX', '22 h 30'])
    expect(dune.find('a').attributes('aria-label')).toBe('Dune, 19 h 10, 22 h 30')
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
    expect(sections(w)).toEqual(['Odeon Ste-Foy'])
    expect(titles(w)).toEqual(['Dune'])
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
    expect(titles(w)).toHaveLength(4)
  })

  it("garde au plus deux rangées d'heures sur l'affiche et compte les autres", async () => {
    const extra = ['20:00', '21:00', '22:00', '23:00'].map((h, i) => ({ _id: `x${i}`, movie: 'dune', cinema: 'c1', datetime: at(`2026-11-01T${h}:00`) }))
    getUpcomingShowtimes.mockResolvedValue([...SHOWTIMES, ...extra].sort((a, b) => a.datetime.localeCompare(b.datetime)))
    const w = await mountTonight()
    const dune = w.findAll('.card')[1]
    expect(chips(dune)).toEqual(['19 h 10IMAX', '20 h 00', '21 h 00', '+2'])
    expect(dune.find('a').attributes('aria-label')).toBe('Dune, 19 h 10, 20 h 00, 21 h 00, 22 h 00, 23 h 00')
    getUpcomingShowtimes.mockResolvedValue([...SHOWTIMES, ...extra.slice(0, 3)].sort((a, b) => a.datetime.localeCompare(b.datetime)))
    expect(chips((await mountTonight()).findAll('.card')[1])).toEqual(['19 h 10IMAX', '20 h 00', '21 h 00', '22 h 00']) // 4 : toutes, pas de « +1 »
  })

  it("remplace une affiche qui ne se charge pas par la place vide prévue", async () => {
    const w = await mountTonight()
    const first = () => w.findAll('.card')[0]
    expect(first().find('img').exists()).toBe(true)
    await first().find('img').trigger('error')
    expect(first().find('img').exists()).toBe(false)
    expect(chips(first())).toEqual(['18 h 50']) // les heures restent sur la place vide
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
