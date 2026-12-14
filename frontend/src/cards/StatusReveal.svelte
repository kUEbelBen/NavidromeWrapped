<script lang="ts">
  // 8 · Sound-Status (Prototyp: "8 sound status")
  import Bg from './Bg.svelte'
  import { glow } from './backdrop'

  let { name, emoji, text }: { name: string; emoji: string; text: string } = $props()
</script>

<Bg def={glow('#5b3fd6')} />
<p class="s a1" style="font-weight:800">Dein Sound-Status</p>
<p class="h xl a1" style="margin-top:4px">{name}</p>
<div class="mid"><div class="emo pop">{emoji}</div></div>
<p class="s a3">{text}</p>
