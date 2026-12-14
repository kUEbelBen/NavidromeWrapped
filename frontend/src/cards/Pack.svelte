<script lang="ts">
  // Sammelkartenpack: antippen oder zur Seite wischen reißt es auf, danach geht
  // es von selbst zur ersten Sammelkarte (Prototyp: "24-28 artists").
  import type { CardApi } from '../story/card'
  import Bg from './Bg.svelte'
  import { glow } from './backdrop'

  let { active, api, year, count }: { active: boolean; api: CardApi; year: number; count: number } =
    $props()

  let open = $state(false)

  function openPack() {
    if (open) return
    open = true
    setTimeout(() => {
      if (active) api.next()
    }, 950)
  }

  $effect(() => {
    if (!active) return
    open = false
    api.onSwipeX(openPack)
    return () => api.onSwipeX(null)
  })
</script>

<Bg def={glow('#3b2fa8')} />
<div class="mid">
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="pack pop" class:open onclick={openPack}>
    <div class="beam"></div>
    <div class="strip"></div>
    <div class="bd">
      <span class="big">Deine<br />Top-<br />Künstler</span>
      <span class="side">{year} · RÜCKBLICK</span>
      <span class="ft"><span>SAMMELKARTENPACK</span><span>Nr. 1–{count}</span></span>
    </div>
  </div>
  <p class="s w a3" style="margin-top:22px">
    Zum Öffnen wischen oder tippen<br /><i>*knister knister*</i>
  </p>
</div>
