<script lang="ts">
  import { onMount } from 'svelte'

  import { ApiError, years, type UserInfo, type YearInfo } from '../api/client'

  let {
    user,
    onOpen,
    onLogout,
  }: { user: UserInfo; onOpen: (year: number) => void; onLogout: () => void } = $props()

  let list = $state<YearInfo[] | null>(null) // null = lädt noch
  let error = $state('')

  // Farben für die Jahres-Kacheln, reihum
  const COLORS = ['#c8f45a', '#a395ff', '#ff8a7a', '#7ff0e6', '#ffd88a', '#ff8ad8']

  onMount(async () => {
    try {
      list = await years()
    } catch (e) {
      error = e instanceof ApiError ? e.message : 'Die Jahre konnten nicht geladen werden.'
    }
  })
</script>

<main class="page">
  <header>
    <h1>Hallo {user.name}</h1>
    <button class="btn ghost sm" onclick={onLogout}>Abmelden</button>
  </header>

  {#if error}
    <p class="muted">{error}</p>
  {:else if list === null}
    <p class="muted">Lade deine Rückblicke …</p>
  {:else if list.length === 0}
    <p class="muted">
      Noch kein Rückblick da. Das laufende Jahr erscheint hier ab dem 1. Dezember.
    </p>
  {:else}
    <ul>
      {#each list as info, i (info.year)}
        <li>
          <button style="--c:{COLORS[i % COLORS.length]}" onclick={() => onOpen(info.year)}>
            <b>{info.year}</b>
            <span>
              {#if info.final}
                Dein Jahr
              {:else if info.ready}
                Vorschau, bis gestern
              {:else}
                Vorschau, wird beim Öffnen erstellt
              {/if}
            </span>
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</main>

<style>
  header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 16px;
    margin-bottom: clamp(28px, 4vw, 48px);
  }

  h1 {
    font-size: clamp(28px, 5vw, 48px);
  }

  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
    gap: 12px;
  }

  li button {
    width: 100%;
    aspect-ratio: 4 / 3;
    border: 0;
    border-radius: 18px;
    padding: 16px;
    background: var(--c);
    color: #111;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    text-align: left;
    cursor: pointer;
    transition: transform 0.15s;
  }

  li button:hover {
    transform: translateY(-3px);
  }

  b {
    font-family: var(--head);
    font-weight: 800;
    font-size: clamp(44px, 8vw, 64px);
    line-height: 1;
    letter-spacing: -0.04em;
  }

  span {
    font-weight: 700;
    font-size: 14px;
  }
</style>
