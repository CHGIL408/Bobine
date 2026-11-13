<template>
  <header class="topbar">
    <RouterLink to="/" class="brand">
      <svg class="mark" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="11" fill="currentColor" />
        <g class="holes">
          <circle cx="12" cy="12" r="2" />
          <circle cx="12" cy="5.5" r="2.6" />
          <circle cx="18.2" cy="10" r="2.6" />
          <circle cx="15.8" cy="17.3" r="2.6" />
          <circle cx="8.2" cy="17.3" r="2.6" />
          <circle cx="5.8" cy="10" r="2.6" />
        </g>
      </svg>
      Bobine
    </RouterLink>
    <nav aria-label="Navigation principale">
      <RouterLink to="/">Films</RouterLink>
      <RouterLink to="/ce-soir">Ce soir</RouterLink>
      <RouterLink to="/cinemas">Cinémas</RouterLink>
    </nav>
  </header>
</template>

<style scoped>
.topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 32px;
  height: 64px;
  /* same left edge as the page column (max 1200, 24px padding) */
  padding: 0 max(24px, calc((100% - 1152px) / 2));
  background: var(--ground);
  border-bottom: 1px solid var(--text); /* filet d'encre, comme le haut d'une affiche */
}

.brand {
  display: flex;
  align-items: center;
  gap: 10px;
  color: var(--text);
  font-family: var(--font-display);
  font-size: 28px;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  text-decoration: none;
}

.mark {
  width: 22px;
  height: 22px;
  color: var(--accent);
}

.holes {
  fill: var(--ground);
}

nav {
  display: flex;
  gap: 28px;
}

nav a {
  color: var(--idle);
  font-size: var(--fs-small);
  font-weight: 600;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  text-decoration: none;
  transition: color 0.15s;
}

nav a.router-link-exact-active {
  color: var(--text);
}

@media (hover: hover) and (pointer: fine) {
  nav a:hover {
    color: var(--text);
  }
}

a:focus-visible {
  outline: 2px solid var(--text);
  outline-offset: 4px;
  border-radius: 2px;
}

/* téléphone : la navigation devient une barre d'onglets en bas, à portée du pouce */
@media (max-width: 640px) {
  .topbar {
    justify-content: center;
    height: 52px;
  }

  .brand {
    font-size: 24px;
  }

  nav {
    position: fixed;
    z-index: 20;
    inset: auto 0 0;
    gap: 0;
    height: calc(var(--tabbar-height) + env(safe-area-inset-bottom));
    padding-bottom: env(safe-area-inset-bottom);
    background: var(--ground);
    border-top: 1px solid var(--text);
  }

  nav a {
    position: relative;
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  /* l'onglet actif : un trait rouge en haut, comme un repère sur une bobine */
  nav a.router-link-exact-active::before {
    content: '';
    position: absolute;
    top: -1px;
    left: 30%;
    right: 30%;
    height: 3px;
    background: var(--accent);
  }
}
</style>
