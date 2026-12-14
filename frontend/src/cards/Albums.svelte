<script lang="ts">
  // 18 · Top-Alben als Collage und Liste (Prototyp: "17/18 albums")
  import Bg from './Bg.svelte'
  import Cover from './Cover.svelte'
  import { blobs } from './backdrop'

  let { albums }: { albums: { image: string | null; name: string; sub: string }[] } = $props()

  const POS = [
    [2, 0, -7, 42],
    [54, 4, 6, 40],
    [20, 50, 4, 34],
    [62, 54, -5, 32],
    [40, 24, 2, 26],
  ]
</script>

<Bg def={blobs(['#5d7bff', '#c8f45a', '#7b5cff', '#3fd28a'])} />
<div class="mid">
  <p class="h a1">Deine Top-Alben</p>
  <div class="coll" style="height:clamp(210px,68cqw,300px)">
    {#each albums as b, i (i)}
      {@const p = POS[i]}
      <div
        style="left:{p[0]}%;top:{p[1]}%;width:{p[3]}%;transform:rotate({p[2]}deg);animation-delay:{0.4 +
          i * 0.2}s;z-index:{5 - i}"
      >
        <Cover image={b.image} name={b.name} />
      </div>
    {/each}
  </div>
  <ol class="al">
    {#each albums as b, i (i)}
      <li style="animation-delay:{1.4 + i * 0.18}s">
        <span>{i + 1}</span>
        <div><b>{b.name}</b><small>{b.sub}</small></div>
      </li>
    {/each}
  </ol>
</div>
