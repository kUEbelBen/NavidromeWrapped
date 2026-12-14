<script lang="ts">
  // 15/16 · Top-Playlists als Collage aus je vier Covern (Prototyp: "15/16 playlists")
  import type { CardApi } from '../story/card'
  import Bg from './Bg.svelte'
  import Cover from './Cover.svelte'
  import { blobs } from './backdrop'

  let {
    api,
    playlists,
  }: {
    api: CardApi
    playlists: {
      name: string
      image: string | null // eigenes Playlist-Bild; ohne: Collage aus vier Covern
      covers: { image: string | null; name: string }[]
    }[]
  } = $props()

  const SLOTS = [
    [2, 0, -5, 30],
    [35, 5, 3, 30],
    [68, 0, -3, 30],
    [17, 51, 4, 30],
    [52, 53, -4, 30],
  ]
</script>

<Bg def={blobs(['#7b5cff', '#3fd28a', '#ff5a4e', '#5d7bff'])} />
<div class="mid">
  <p class="h a1">Deine Top-Playlists</p>
  <p class="s w a1" style="opacity:.85">Tippe hier und schau dich um.</p>
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div
    class="coll"
    style="cursor:pointer;height:clamp(200px,64cqw,290px)"
    onclick={() => api.openTop()}
  >
    {#each playlists as p, i (i)}
      {@const s = SLOTS[i]}
      <div
        style="left:{s[0]}%;top:{s[1]}%;width:{s[3]}%;transform:rotate({s[2]}deg);animation-delay:{0.3 +
          i * 0.08}s;z-index:{20 - i}"
      >
        {#if p.image}
          <div class="mos one"><Cover image={p.image} name={p.name} /></div>
        {:else}
          <div class="mos">
            {#each [0, 1, 2, 3] as k (k)}
              {@const c = p.covers[k % Math.max(1, p.covers.length)] ?? {
                image: null,
                name: p.name,
              }}
              <Cover image={c.image} name={c.name} />
            {/each}
          </div>
        {/if}
      </div>
    {/each}
  </div>
  <ol class="al" style="text-align:center">
    {#each playlists as p, i (i)}
      <li style="grid-template-columns:1fr;animation-delay:{1.3 + i * 0.15}s">
        <b>{i + 1} {p.name}</b>
      </li>
    {/each}
  </ol>
</div>
