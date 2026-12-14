<script lang="ts">
  // Intro-Song: womit die meisten Hör-Sessions begannen (Prototyp: "intro track")
  import Bg from './Bg.svelte'
  import Cover from './Cover.svelte'
  import { blobs } from './backdrop'
  import { num } from './format'

  let {
    image,
    title,
    artists,
    count,
    sessions,
  }: { image: string | null; title: string; artists: string; count: number; sessions: number } =
    $props()
</script>

<Bg def={blobs(['#2b6b3a', '#c8f45a', '#1d1d6b', '#3fd28a'])} />
<p class="h a1">Dein Intro-Song</p>
<div class="mid">
  <div class="disc pop"><Cover kind="px" size={120} round {image} name={title} /></div>
</div>
<p class="h a2">„{title}“</p>
<p class="s a2">{artists}</p>
<p class="s a3">
  Mit diesem Song hast du am häufigsten losgelegt: <b>{count}</b> deiner <b>{num(sessions)}</b> Hör-Sessions
  begannen damit.
</p>
