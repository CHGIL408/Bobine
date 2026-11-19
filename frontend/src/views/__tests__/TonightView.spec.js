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
const titles = (w) => w.findAll('.film .title').map((t) => t.text())
const film = (w, title) => w.findAll('.film').find((f) => f.find('.title').text() === title)
// un bloc par cinéma : [nom, [la prochaine, puis les suivantes]]
const lines = (f) => f.findAll('.cine').map((c) => [c.find('.cname').text(), [c.find('.c-next').text(), ...c.findAll('.slot b').map((b) => b.text())]])
const cine = (f, i = 0) => f.findAll('.cine')[i]

describe('TonightView', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
    vi.setSystemTime(new Date(at('2026-11-01T19:00:00')))
    getMovies.mockReset().mockResolvedValue(MOVIES)
    getCinemas.mockReset().mockResolvedValue(CINEMAS)
    getUpcomingShowtimes.mockReset().mockResolvedValue(SHOWTIMES)
  })
  afterEach(() => vi.useRealTimers())

  it("regroupe les séances d'ici minuit par film puis par cinéma, y compris celle commencée il y a moins de 15 min", async () => {
    const w = await mountTonight()
    expect(getUpcomingShowtimes).toHaveBeenCalledWith({ since: 15 })
    expect(w.find('.subline').text()).toBe('Il est 19 h 00 · 3 films, 4 séances d’ici minuit')
    // films dans l'ordre de leur première séance, cinémas aussi
    expect(titles(w)).toEqual(['Wicker', 'Dune', 'Court métrage'])
    expect(lines(film(w, 'Wicker'))).toEqual([['Odeon Ste-Foy', ['18 h 50']], ['Odeon Beauport', ['21 h 30']]])
    const link = film(w, 'Wicker').find('a')
    expect(link.attributes('href')).toBe('/movies/wicker')
    expect(link.attributes('aria-label')).toBe('Wicker : Odeon Ste-Foy, 18 h 50 ; Odeon Beauport, 21 h 30')
  })

  it('montre la prochaine heure en grand avec dans combien de temps, la prochaine de la soirée en or, la commencée en gris', async () => {
    const w = await mountTonight()
    const wicker = cine(film(w, 'Wicker'))
    expect(wicker.find('.c-next').classes()).toContain('started')
    expect(wicker.find('.c-in').text()).toBe('A commencé il y a 10 min')
    const dune = cine(film(w, 'Dune'))
    expect(dune.find('.c-next').classes()).toContain('gold')
    expect(dune.find('.format').text()).toBe('IMAX')
    expect(dune.find('.c-in').text()).toBe('dans 10 min')
    expect(cine(film(w, 'Court métrage')).find('.c-in').text()).toBe('dans 40 min')
    expect(cine(film(w, 'Court métrage')).find('.format').exists()).toBe(false) // Standard ne se nomme pas
    expect(w.findAll('.c-next.gold')).toHaveLength(1) // une seule prochaine séance sur la page
  })

  it('montre durée, deux genres et note IMDb, et rien de ce qui manque', async () => {
    const w = await mountTonight()
    expect(film(w, 'Wicker').find('.meta').text().replace(/\s+/g, ' ')).toBe('1 h 45· Horreur, Thriller· IMDb 7,4') // l'écart avant « · » vient du gap CSS
    expect(film(w, 'Dune').find('.meta').text()).toBe('2 h 45')
    expect(film(w, 'Court métrage').find('.meta').exists()).toBe(false) // ni durée ni genre : pas de ligne avec un tiret seul
  })

  it('met les heures suivantes après « puis », et une seule fois une minute jouée dans deux salles', async () => {
    getUpcomingShowtimes.mockResolvedValue([
      ...SHOWTIMES,
      { _id: 's2b', movie: 'dune', cinema: 'c1', datetime: at('2026-11-01T19:10:00'), format: 'Standard' },
      { _id: 's6', movie: 'dune', cinema: 'c1', datetime: at('2026-11-01T22:30:00'), format: 'DBOX' },
    ].sort((a, b) => a.datetime.localeCompare(b.datetime)))
    const w = await mountTonight()
    expect(lines(film(w, 'Dune'))).toEqual([['Odeon Beauport', ['19 h 10', '22 h 30']]])
    expect(cine(film(w, 'Dune')).find('.c-rest').text().replace(/\s+/g, ' ')).toBe('puis 22 h 30 DBOX')
  })

  it('garde le nombre d’heures du film ordinaire et renvoie le reste à la page du film', async () => {
    const extra = ['19:30', '20:00', '20:30', '21:00', '22:00', '23:00'].map((h, i) => ({ _id: `x${i}`, movie: 'dune', cinema: i % 2 ? 'c2' : 'c1', datetime: at(`2026-11-01T${h}:00`) }))
    getUpcomingShowtimes.mockResolvedValue([...SHOWTIMES, ...extra].sort((a, b) => a.datetime.localeCompare(b.datetime)))
    const w = await mountTonight()
    // médiane des autres : 1 ou 2 séances, donc 3 heures par carte (le minimum)
    const dune = film(w, 'Dune')
    expect(lines(dune)).toEqual([['Odeon Beauport', ['19 h 10', '19 h 30']], ['Odeon Ste-Foy', ['20 h 00']]])
    const more = dune.find('.more')
    expect(more.text()).toBe('Plus de séances')
    expect(more.attributes('href')).toBe('/movies/dune')
    expect(more.attributes('aria-label')).toBe('Plus de séances : 4 autres pour Dune')
    expect(dune.find('a').attributes('aria-label')).toBe('Dune : Odeon Beauport, 19 h 10, 19 h 30, 20 h 30, 22 h 00 ; Odeon Ste-Foy, 20 h 00, 21 h 00, 23 h 00') // le lien de la carte les dit toutes
    expect(film(w, 'Wicker').find('.more').exists()).toBe(false)
  })

  it('ne compte pas les séances commencées dans les heures de la carte', async () => {
    const extra = ['19:30', '20:00', '20:30', '21:00'].map((h, i) => ({ _id: `y${i}`, movie: 'wicker', cinema: 'c2', datetime: at(`2026-11-01T${h}:00`) }))
    getUpcomingShowtimes.mockResolvedValue([...SHOWTIMES, ...extra].sort((a, b) => a.datetime.localeCompare(b.datetime)))
    const w = await mountTonight()
    // 18 h 50 a commencé : elle reste, et les 3 prochaines (le minimum par carte) suivent
    expect(lines(film(w, 'Wicker'))[0]).toEqual(['Odeon Ste-Foy', ['18 h 50', '19 h 30', '20 h 00']])
    expect(lines(film(w, 'Wicker'))[1]).toEqual(['Odeon Beauport', ['21 h 30']]) // 19 h 30, 20 h 00, 21 h 30 : les 3 prochaines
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
    expect(lines(film(w, 'Dune'))).toEqual([['Odeon Ste-Foy', ['13 h 00']]])
    expect(w.find('.c-next.gold').exists()).toBe(true) // la première de demain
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
    expect(w.findAll('.film .c-next, .film .slot')).toHaveLength(4)
  })

  it("remplace une affiche qui ne se charge pas par la place vide prévue", async () => {
    const w = await mountTonight()
    const first = () => w.findAll('.film')[0]
    expect(first().find('img').exists()).toBe(true)
    await first().find('img').trigger('error')
    expect(first().find('img').exists()).toBe(false)
    expect(first().find('.art').exists()).toBe(true) // la place grise de l'affiche reste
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
