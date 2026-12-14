<script lang="ts">
  // Outro: die Jahreszahl (Prototyp: "outro")
  import Bg from './Bg.svelte'
  import { VIOLET_WAVES, waves } from './backdrop'

  let { year }: { year: number } = $props()
</script>

<Bg def={waves(VIOLET_WAVES)} />
<div class="mid">
  <div class="yearbig pop">{year}</div>
  <p class="s a3">Danke fürs Zuhören.</p>
</div>
