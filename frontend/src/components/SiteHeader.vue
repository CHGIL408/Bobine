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
      bobine
    </RouterLink>
    <nav aria-label="Navigation principale">
      <!-- les icônes ne servent que dans la barre d'onglets du téléphone -->
      <RouterLink to="/">
        <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12-7.5z" /></svg>
        Films
      </RouterLink>
      <RouterLink to="/ce-soir">
        <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
        </svg>
        Ce soir
      </RouterLink>
      <RouterLink to="/cinemas">
        <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z" />
        </svg>
        Cinémas
      </RouterLink>
    </nav>
  </header>
</template>

<style scoped>
.topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 32px;
  height: 60px;
  /* same left edge as the page column (max 1200, 24px padding) */
  padding: 0 max(24px, calc((100% - 1152px) / 2));
  background: var(--ground);
}

.brand {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--text);
  font-size: 22px;
  font-weight: 800;
  letter-spacing: -0.04em;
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
  gap: 24px;
}

nav a {
  color: var(--idle);
  font-weight: 600;
  text-decoration: none;
  transition: color 0.15s;
}

nav a.router-link-exact-active {
  color: var(--text);
}

.icon {
  display: none;
  width: 20px;
  height: 20px;
  fill: currentColor;
}

@media (hover: hover) and (pointer: fine) {
  nav a:hover {
    color: var(--text);
  }
}

a:focus-visible {
  outline: 2px solid var(--text);
  outline-offset: 4px;
  border-radius: 4px;
}

/* téléphone : barre d'onglets flottante en verre dépoli, à portée du pouce */
@media (max-width: 640px) {
  /* transparent et au-dessus de la page : sur l'accueil, l'image en vedette passe dessous */
  .topbar {
    position: relative;
    z-index: 2;
    height: 56px;
    background: transparent;
  }

  nav {
    position: fixed;
    z-index: 20;
    left: 12px;
    right: 12px;
    bottom: calc(10px + env(safe-area-inset-bottom));
    gap: 0;
    height: var(--tabbar-height);
    background: var(--glass);
    -webkit-backdrop-filter: blur(24px) saturate(1.6);
    backdrop-filter: blur(24px) saturate(1.6);
    border: 1px solid rgb(255 255 255 / 0.08);
    border-radius: 24px;
  }

  nav a {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 3px;
    font-size: 11px;
  }

  .icon {
    display: block;
  }
}

/* sans flou (réglage d'accessibilité) : une barre opaque */
@media (max-width: 640px) and (prefers-reduced-transparency: reduce) {
  nav {
    background: var(--surface);
    -webkit-backdrop-filter: none;
    backdrop-filter: none;
  }
}
</style>
