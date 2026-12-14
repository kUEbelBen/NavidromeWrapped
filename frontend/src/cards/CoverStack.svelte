<script lang="ts">
  // 17 · Alben-Einstieg: drei Polaroids fächern sich auf (Prototyp: "17/18 albums")
  import Bg from './Bg.svelte'
  import Cover from './Cover.svelte'
  import { blobs } from './backdrop'

  let { items, count }: { items: { image: string | null; name: string }[]; count: number } =
    $props()
</script>

<Bg def={blobs(['#5d7bff', '#c8f45a', '#7b5cff', '#3fd28a'])} />
<div class="mid">
  <div class="stack">
    {#each items as b, i (i)}
      <div class="pola p{i}"><Cover image={b.image} name={b.name} /></div>
    {/each}
  </div>
  <p class="h xl a3" style="margin-top:40px">
    Du hast {count}
    {count === 1 ? 'Album' : 'Alben'} gehört
  </p>
  <p class="s a4">Stöbere etwas herum und finde dein Top-Album.</p>
</div>
