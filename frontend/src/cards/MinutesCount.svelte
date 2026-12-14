<script lang="ts">
  // 4 · Gehörte Minuten: der Zähler springt in Stufen hoch (Prototyp: "4 minutes")
  import type { CardApi } from '../story/card'
  import Bg from './Bg.svelte'
  import Rich from './Rich.svelte'
  import { blobs, RIB } from './backdrop'
  import { minuteSteps, minutesAt } from './counter'
  import { num } from './format'

  let {
    t,
    api,
    minutes,
    line,
    peak,
  }: {
    t: number
    api: CardApi
    minutes: number
    line: string[] // jedes zweite Stück fett
    peak: { date: string; minutes: number } | null
  } = $props()

  const plan = $derived(minuteSteps(minutes))
  const now = $derived(minutesAt(t, plan.steps))
  // Wie im Prototyp: Die Stufenfarbe gilt für die ganze Karte (auch die Flecken)
  $effect(() => api.accent(plan.colors[now.i]))
</script>

<Bg def={blobs(RIB)} />
<div class="mid">
  <p class="h" style="font-size:18px">{plan.words[now.i]}</p>
  <p class="num" class:glow={t > plan.doneT}>{num(now.value)}</p>
  <p class="h">Gehörte Minuten</p>
  <div
    style="opacity:{t > plan.doneT + 300
      ? 1
      : 0};transition:opacity .8s;margin-top:16px;display:flex;flex-direction:column;align-items:center;gap:16px"
  >
    <p class="s w" style="margin:0"><Rich parts={line} /></p>
    {#if peak}
      <div class="peak">
        <small>Dein Spitzentag</small><b>{peak.date}</b><span>{num(peak.minutes)} Minuten</span>
      </div>
    {/if}
  </div>
</div>
