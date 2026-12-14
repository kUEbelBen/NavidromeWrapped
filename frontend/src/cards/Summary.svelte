<script lang="ts">
  // Zusammenfassung mit Teilen und "Nochmal ansehen" (Prototyp: "summary")
  import { SharePreview } from '../share/preview.svelte'
  import { summaryImage } from '../share/image'
  import type { CardApi } from '../story/card'
  import Bg from './Bg.svelte'
  import Cover from './Cover.svelte'
  import { blobs, RIB } from './backdrop'

  let {
    api,
    year,
    artist,
    artists,
    songs,
    minutes,
    topLabel,
    topValue,
  }: {
    api: CardApi
    year: number
    artist: { name: string; image: string | null } | null
    artists: string[]
    songs: string[]
    minutes: string
    topLabel: string // "Top-Genre" oder "Top-Album"
    topValue: string
  } = $props()

  const SPOTS = RIB.map(
    (c, i) =>
      `radial-gradient(circle at ${[10, 90, 30, 80][i]}% ${[20, 30, 90, 80][i]}%,${c},transparent 55%)`,
  ).join(',')

  function share() {
    const preview = new SharePreview(
      () => summaryImage({ year, artist, artists, songs, minutes, genre: topValue }),
      `musik-rueckblick-${year}.png`,
      `Mein Musik-Rückblick ${year}`,
    )
    api.openSheet({ title: 'Teilen', sub: 'Vorschau', share: preview })
  }
</script>

<Bg def={blobs(RIB)} />
<p class="h a1" style="margin-bottom:12px">Dein Jahr in Musik</p>
<div class="card a2">
  <div class="hd">
    <div class="bgb" style="background:{SPOTS}"></div>
    {#if artist}
      <div style="width:46%;position:relative">
        <Cover image={artist.image} name={artist.name} />
      </div>
    {/if}
  </div>
  <div class="cols">
    <div>
      <h4>Top-Künstler</h4>
      <ol>
        {#each artists as a, i (i)}<li><span>{i + 1}</span>{a}</li>{/each}
      </ol>
    </div>
    <div>
      <h4>Top-Songs</h4>
      <ol>
        {#each songs as s, i (i)}<li><span>{i + 1}</span>{s}</li>{/each}
      </ol>
    </div>
  </div>
  <div class="cols">
    <div>
      <h4>Gehörte Minuten</h4>
      <div class="bn">{minutes}</div>
    </div>
    <div>
      <h4>{topLabel}</h4>
      <div class="bn" style="font-size:clamp(15px,5cqw,20px)">{topValue}</div>
    </div>
  </div>
  <div style="font-size:11px;opacity:.7;font-weight:700">MUSIK-RÜCKBLICK {year}</div>
</div>
<div class="btns a3">
  <button class="btn" onclick={share}>Teilen</button>
  <button class="btn ghost" onclick={() => api.restart()}>Nochmal ansehen</button>
</div>
