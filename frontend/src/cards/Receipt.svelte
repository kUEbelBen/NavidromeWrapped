<script lang="ts">
  // Kassenbon: die Top 10 als Posten (Prototyp: "receipt")
  import Bg from './Bg.svelte'
  import { blobs } from './backdrop'

  let {
    year,
    period,
    bon,
    time,
    lines,
    rest,
    total,
    peak,
  }: {
    year: number
    period: string
    bon: string
    time: string
    lines: { text: string; minutes: string }[]
    rest: { text: string; minutes: string }
    total: string
    peak: string | null
  } = $props()
</script>

<Bg def={blobs(['#1d6b3a', '#3fd28a', '#14233f', '#c8f45a'])} />
<p class="h a1" style="margin-bottom:14px">Dein Kassenbon</p>
<div class="rc">
  <div class="c"><b>MUSIK-MARKT {year}</b><br />Filiale Navidrome<br />{period}</div>
  <hr />
  <div class="ln"><span>Bon-Nr. {bon}</span><span>{time}</span></div>
  <hr />
  {#each lines as l, i (i)}
    <div class="ln"><span>{l.text}</span><span>{l.minutes}</span></div>
  {/each}
  <div class="ln"><span>{rest.text}</span><span>{rest.minutes}</span></div>
  <hr />
  <div class="ln tot"><span>SUMME MIN</span><span>{total}</span></div>
  <div class="ln"><span>Gezahlt mit</span><span>Zeit</span></div>
  {#if peak}<div class="ln"><span>Spitzentag</span><span>{peak}</span></div>{/if}
  <div class="bar"></div>
  <div class="c" style="margin-top:6px">Danke fürs Zuhören!</div>
</div>
