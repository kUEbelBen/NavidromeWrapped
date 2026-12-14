<script lang="ts">
  // 1 · Intro (Prototyp: "1 intro")
  import Bg from './Bg.svelte'
  import { VIOLET_WAVES, waves } from './backdrop'

  let { name }: { name: string } = $props()
</script>

<Bg def={waves(VIOLET_WAVES)} />
<div class="mid">
  <div class="orb a1"></div>
  <p class="h xl a2" style="margin-top:38px">
    Mach dich bereit{#if name},<br />{name}{/if}
  </p>
</div>
