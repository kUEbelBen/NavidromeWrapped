<script lang="ts">
  // 6/7 · Top-Genres: Die Story geht von selbst durch die Genres, jedes mit
  // eigener Farbe und eigenem Song. Antippen des aktiven Genres = nächster Song,
  // eines anderen = dorthin springen (Prototyp: "6/7 genres").
  import type { Track } from '../audio/player.svelte'
  import type { CardApi } from '../story/card'
  import Bg from './Bg.svelte'
  import { blobs, RIB } from './backdrop'

  let {
    t,
    active,
    api,
    genres,
  }: { t: number; active: boolean; api: CardApi; genres: { name: string; tracks: Track[] }[] } =
    $props()

  const GT = 3400 // so lange bleibt jedes Genre aktiv
  const GC = ['#ff8a7a', '#c8f45a', '#a395ff', '#ff8a7a', '#c8f45a']
  const GB = [
    RIB,
    ['#ff5a4e', '#2f9b5a', '#7b5cff', '#ff5a4e'],
    ['#3fd28a', '#5d7bff', '#c8f45a', '#3fd28a'],
    RIB,
    ['#ff5a4e', '#2f9b5a', '#7b5cff', '#ff5a4e'],
  ]

  // Der Genre-Wechsel hat seine eigene Uhr (Versatz goff), der Balken bleibt unberührt.
  // Nach dem letzten Genre geht es wieder beim ersten los.
  let goff = $state(0)
  // slot zählt die Genre-Abschnitte durch (auch über die Runde hinaus),
  // gi ist das Genre dazu
  const slot = $derived(Math.floor(Math.max(0, t - goff) / GT))
  const gi = $derived(slot % genres.length)
  // Durch Antippen gewählter Song: gilt nur für diesen einen Abschnitt. Kommt
  // ein Genre (wieder) von selbst dran, beginnt es mit seinem ersten Song.
  let pick = $state({ slot: 0, song: 0 })

  // Beim Betreten von vorn beginnen
  $effect(() => {
    if (active) {
      goff = 0
      pick = { slot: 0, song: 0 }
    }
  })

  $effect(() => {
    if (!active) return
    api.accent(GC[gi])
    const list = genres[gi].tracks
    const song = pick.slot === slot ? pick.song : 0
    if (list.length) api.play(list[song % list.length])
  })

  // Jeder Klick startet die Uhr des Genres neu, damit nicht gleich danach
  // das nächste Genre kommt
  function tap(i: number) {
    // Aktives Genre angetippt: nächster Song; anderes Genre: dessen erster
    const playing = pick.slot === slot ? pick.song : 0
    const song = i === gi ? playing + 1 : 0
    goff = t - i * GT
    pick = { slot: i, song }
  }
</script>

<Bg def={blobs(GB[gi])} />
<div class="mid">
  <p class="h a1">Deine Top-Genres</p>
  <ol class="gl">
    {#each genres as g, i (g.name)}
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
      <li class:act={i === gi} style="animation-delay:{0.4 + i * 0.12}s" onclick={() => tap(i)}>
        <span class="n">{i + 1}</span>
        <div><b>{g.name}</b><small>Zum Ändern des Songs tippen</small></div>
        <span class="ic">
          {#if i === gi}<span class="eq"><i></i><i></i><i></i></span>{:else}▶{/if}
        </span>
      </li>
    {/each}
  </ol>
</div>
