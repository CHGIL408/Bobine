<template>
  <main class="page">
    <h1>Page introuvable</h1>
    <p class="lead">
      Le film ou la page que vous cherchez n'existe pas, ou n'est plus à l'affiche.
    </p>
    <p class="actions">
      <RouterLink to="/" class="primary">Voir les films à l'affiche</RouterLink>
      <RouterLink to="/ce-soir" class="text-action">Ce soir</RouterLink>
    </p>
  </main>
</template>

<style scoped>
.page {
  max-width: 1200px; /* même colonne que les autres pages : le titre s'aligne sur le logo */
  margin: 0 auto;
  padding: 28px 24px 64px;
}

h1 {
  margin: 0;
}

.lead {
  max-width: 60ch;
  margin: 12px 0 28px;
  color: var(--muted);
  line-height: 1.6;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 24px;
  margin: 0;
}

.primary {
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

  .text-action:hover {
    text-decoration: underline;
  }
}

.primary:active {
  transform: scale(0.97);
}

.text-action {
  color: var(--text);
  font-weight: 500;
  text-decoration: none;
}

a:focus-visible {
  outline: 2px solid var(--text);
  outline-offset: 3px;
}
</style>
