<script lang="ts">
  // 13 · Top-Songs als Liste mit Covern (Prototyp: "13 top songs list")
  import Bg from './Bg.svelte'
  import Cover from './Cover.svelte'
  import { blobs } from './backdrop'

  let { items }: { items: { image: string | null; name: string; sub: string }[] } = $props()
</script>

<Bg def={blobs(['#ff5a4e', '#7b5cff', '#5ff3e5', '#3fd28a'])} />
<div class="mid">
  <p class="h a1">Deine Top-Songs</p>
  <ol class="ts big">
    {#each items as s, i (i)}
      <li style="animation-delay:{0.5 + i * 0.28}s">
        <span class="n">{i + 1}</span>
        <Cover kind="px" size={i ? 74 : 108} image={s.image} name={s.name} />
        <div><b>{s.name}</b><small>{s.sub}</small></div>
      </li>
    {/each}
  </ol>
</div>
