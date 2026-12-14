<script lang="ts">
  // 9–12 · Song-Countdown: Raster aus Covern, eines leuchtet auf, die Kamera
  // zoomt hinein, dann füllt das Cover die Karte (Prototyp: "9-12 countdown").
  // Auf Wunsch füllt das Cover bei allen drei Plätzen die ganze Karte.
  import Cover from './Cover.svelte'
  import Rich from './Rich.svelte'

  let {
    rank,
    grid,
    pos,
    image,
    title,
    artists,
    fact,
  }: {
    rank: number
    grid: { image: string | null; name: string }[]
    pos: number // welches Feld im Raster der Song ist
    image: string | null
    title: string
    artists: string
    fact: string[] // jedes zweite Stück fett
  } = $props()

  const col = $derived(pos % 4)
  const row = $derived(Math.floor(pos / 4))
</script>

<div class="cgrid" style="--ox:{(col + 0.5) * 25}%;--oy:{(row + 0.5) * 20}%">
  {#each grid as c, i (i)}
    <Cover image={c.image} name={c.name} cls={i === pos ? 'lit' : ''} />
  {/each}
</div>
<div class="chero full">
  <Cover kind="full" {image} name={title} />
  <div class="shade-b"></div>
</div>
<div class="ctext">
  <p class="s" style="font-weight:800;font-size:15px">{rank === 1 ? 'Dein Top-Song' : rank}</p>
  <p class="h xl">{title}</p>
  <p class="s" style="font-weight:700">{artists}</p>
  <p class="s"><Rich parts={fact} /></p>
</div>
