<script lang="ts">
  // Künstler-Sammelkarte #5 … #1: antippen dreht sie um, zur Seite wischen geht
  // weiter. #1 ist holografisch und dreht sich herein (Prototyp: "24-28 artists").
  import type { CardApi } from '../story/card'
  import Bg from './Bg.svelte'
  import Cover from './Cover.svelte'
  import { glow } from './backdrop'
  import { hash } from './motion'

  let {
    active,
    api,
    rank,
    year,
    name,
    image,
    power,
    minutes,
    share,
    first,
    songs,
    days,
    topSong,
  }: {
    active: boolean
    api: CardApi
    rank: number
    year: number
    name: string
    image: string | null
    power: number // Listening Power, 0–999
    minutes: string
    share: string // Anteil an der Hörzeit, z. B. "12,3"
    first: string // erster Stream, z. B. "11. Nov."
    songs: number
    days: number
    topSong: { title: string; image: string | null } | null
  } = $props()

  const STYLES = ['holo', 'violet', 'dark', 'violet', 'dark']
  const sparks = Array.from({ length: 9 }, (_, k) => ({
    left: (hash('x' + k) % 90) + 3,
    top: (hash('y' + k) % 70) + 18,
    delay: -(k * 0.37),
  }))

  let flipped = $state(false)

  $effect(() => {
    if (!active) return
    flipped = false
    api.onSwipeX(() => api.next())
    return () => api.onSwipeX(null)
  })
</script>

<Bg def={glow(rank === 1 ? '#4a3bc4' : '#2c2380')} />
{#if rank === 1}
  {#each sparks as sp, k (k)}
    <span class="spark" style="left:{sp.left}%;top:{sp.top}%;animation-delay:{sp.delay}s">✦</span>
  {/each}
  <p class="h a1">Dein Top-Künstler</p>
  <p class="s a2" style="margin:6px 0 14px">
    Ihr habt <b>{minutes} Minuten</b> miteinander verbracht. Das sind {share} % deiner Hörzeit.
  </p>
{:else}
  <p class="rk a1">#{rank}</p>
{/if}
<div class="tcw {rank === 1 ? 'tcspin' : 'tcin'}">
  <div class="st2"></div>
  <div class="st1"></div>
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="tc {STYLES[rank - 1]}" class:flip={flipped} onclick={() => (flipped = !flipped)}>
    <div class="face">
      <div class="side">
        <span>{year} RÜCKBLICK</span><span>#{rank} TOP-KÜNSTLER</span><em>{power}</em>
      </div>
      <div class="ph"><Cover {image} {name} round /></div>
      <div class="nm">{name}</div>
    </div>
    <div class="face bk">
      <div class="side"><span>#{rank} TOP-KÜNSTLER</span><em>{power}</em></div>
      <div class="nm">{name}</div>
      <div class="gr">
        <div><small>ERSTER STREAM</small><b>{first}</b></div>
        <div><small>GESPIELTE SONGS</small><b>{songs}</b></div>
        <div><small>TAGE GEHÖRT</small><b>{days}</b></div>
        <div><small>LISTENING POWER</small><b>{power}<i>/1000</i></b></div>
      </div>
      {#if topSong}
        <div class="tsng">
          <Cover image={topSong.image} name={topSong.title} />
          <div>
            <small style="font-size:8.5px;font-weight:800;letter-spacing:.08em;opacity:.8">
              TOP-SONG
            </small><b>{topSong.title}</b>
          </div>
        </div>
      {/if}
    </div>
  </div>
</div>
<p class="hint a3">Zum Umdrehen tippen<br />Zum Weitermachen zur Seite wischen</p>
