<script lang="ts">
  // 3 · Erster Song, Teil 2: Cover und Titel
  import Bg from './Bg.svelte'
  import Cover from './Cover.svelte'
  import { blobs, RIB } from './backdrop'

  let {
    image,
    title,
    artists,
    date,
    time,
    year,
  }: {
    image: string | null
    title: string
    artists: string
    date: string
    time: string
    year: number
  } = $props()
</script>

<Bg def={blobs(RIB)} />
<div class="mid">
  <div class="pop" style="width:72%"><Cover {image} name={title} /></div>
  <p class="s a2" style="font-weight:800;margin-top:22px">Am {date} um {time}</p>
  <p class="s a3">Dein erster Song {year}</p>
  <p class="h a4" style="margin-top:6px">„{title}“ von {artists}</p>
</div>
