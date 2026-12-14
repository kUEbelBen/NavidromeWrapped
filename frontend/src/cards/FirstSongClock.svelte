<script lang="ts">
  // 3 · Erster Song, Teil 1: die Uhr zählt bis zur Uhrzeit hoch (Prototyp: "3 first song")
  import Cover from './Cover.svelte'
  import { clamp, easeOut } from './motion'

  let {
    t,
    image,
    name,
    date,
    minuteOfDay,
  }: { t: number; image: string | null; name: string; date: string; minuteOfDay: number } = $props()

  const pad = (n: number) => String(n).padStart(2, '0')
  const clock = $derived.by(() => {
    const v = Math.round(minuteOfDay * easeOut(clamp((t - 900) / 2000)))
    return pad(Math.floor(v / 60)) + ' : ' + pad(v % 60)
  })
</script>

<Cover kind="full" {image} {name} />
<div class="shade-b"></div>
<div class="mid end">
  <p class="s a1" style="font-weight:800">Fangen wir ganz von vorne an</p>
  <p class="h xl a1" style="margin-top:6px">{date}</p>
  <p class="num" style="font-size:clamp(40px,13cqw,56px)">{clock}</p>
</div>
