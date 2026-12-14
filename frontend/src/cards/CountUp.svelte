<script lang="ts">
  // 5 · Musikalisches Alter: die Zahl zählt hoch (Prototyp: "5 listening age")
  import Bg from './Bg.svelte'
  import { VIOLET_WAVES, waves } from './backdrop'
  import { clamp, easeOut } from './motion'

  let { t, age, decade }: { t: number; age: number; decade: string } = $props()

  const value = $derived(Math.round(age * easeOut(clamp((t - 700) / 2200))))
</script>

<Bg def={waves(VIOLET_WAVES)} />
<div class="mid">
  <p class="h a1">Dein musikalisches Alter</p>
  <p class="num" style="font-size:clamp(90px,36cqw,170px)">{value}</p>
  <p class="s a4">Du hast vor allem Musik aus den <b>{decade}</b> gehört.</p>
</div>
