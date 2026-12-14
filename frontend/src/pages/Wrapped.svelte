<script lang="ts">
  // Lädt den Schnappschuss eines Jahres (und, falls vorhanden, den des
  // Vorjahres für "neu entdeckt"), rechnet die Zahlen aus und startet die Story.
  import { onMount } from 'svelte'

  import type { Track } from '../audio/player.svelte'
  import { ApiError, comparison, wrapped, years, type Snapshot } from '../api/client'
  import { buildDeck, fillerTracks } from '../cards/deck'
  import { computeStats } from '../stats'
  import type { CardDef } from '../story/card'
  import Story from '../story/Story.svelte'
  import '../story/story.css'

  let { year, onBack }: { year: number; onBack: () => void } = $props()

  let cards = $state<CardDef[] | null>(null)
  let fillers = $state<Track[]>([])
  let waiting = $state(false) // true = das Backend erstellt gerade
  let error = $state('')

  onMount(async () => {
    try {
      const list = await years()
      const hasPrevious = list.some((y) => y.year === year - 1 && y.ready)
      const [snapshot, previous] = await Promise.all([
        wrapped(year, { onWaiting: () => (waiting = true) }),
        hasPrevious ? wrapped(year - 1).catch((): Snapshot | null => null) : null,
      ])
      // Vergleich mit den anderen Hörern des Servers; ohne ihn geht es auch
      const peers = await comparison(year).catch(() => [])
      const stats = computeStats(snapshot, previous)
      fillers = fillerTracks(stats)
      cards = buildDeck(stats, peers)
    } catch (e) {
      error = e instanceof ApiError ? e.message : 'Der Rückblick konnte nicht geladen werden.'
    }
  })
</script>

{#if cards}
  <Story {cards} {year} {fillers} onClose={onBack} />
{:else}
  <!-- Ladebildschirm wie im Prototyp (#loading) -->
  <div id="stage">
    <div id="story">
      <div class="top">
        <button onclick={onBack} aria-label="Zurück">
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2.6"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </button>
      </div>
      <div id="loading">
        <p class="h">{error ? 'Das hat nicht geklappt' : 'Die Daten werden geladen'}</p>
        <p class="s">
          {error ||
            (waiting
              ? 'Dein Rückblick wird gerade erstellt. Beim ersten Mal dauert das etwa eine halbe Minute …'
              : 'Noch einen kurzen Moment …')}
        </p>
      </div>
    </div>
  </div>
{/if}
