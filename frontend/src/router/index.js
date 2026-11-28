import { createRouter, createWebHistory } from 'vue-router'
import HomeView from '../views/HomeView.vue'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  // retour arrière : on retrouve l'endroit où on était ; nouvelle page : on part du haut
  scrollBehavior: (to, from, savedPosition) =>
    savedPosition ?? (to.hash ? { el: to.hash } : { top: 0 }),
  routes: [
    {
      path: '/',
      name: 'home',
      component: HomeView,
    },
    {
      path: '/movies/:id',
      name: 'movie-details',
      meta: { title: 'Film' }, // remplacé par le titre du film une fois chargé
      component: () => import('../views/MovieView.vue'),
    },
    {
      path: '/movies/tmdb/:tmdbId', // prochaine sortie, pas encore en base
      name: 'upcoming-movie',
      meta: { title: 'Film' },
      component: () => import('../views/MovieView.vue'),
    },
    {
      path: '/ce-soir',
      name: 'tonight',
      meta: { title: 'Ce soir' },
      component: () => import('../views/TonightView.vue'),
    },
    {
      path: '/cinemas',
      name : 'cinemas',
      meta: { title: 'Cinémas' },
      component: () => import('../views/CinemasView.vue'),
    },
    {
      path: '/admin',
      name: 'admin',
      meta: { title: 'Administration' },
      component: () => import('../views/AdminView.vue'),
    },
    {
      path: '/conditions',
      name: 'legal',
      meta: { title: 'Conditions et confidentialité' },
      component: () => import('../views/LegalView.vue'),
    },
    {
      path: '/:pathMatch(.*)*', // toute autre adresse ; aussi un film absent (MovieView y renvoie)
      name: 'not-found',
      meta: { title: 'Page introuvable' },
      component: () => import('../views/NotFoundView.vue'),
    },
  ],
})

router.afterEach((to) => {
  document.title = to.meta.title ? `${to.meta.title} · Bobine` : 'Bobine'
})

export default router
