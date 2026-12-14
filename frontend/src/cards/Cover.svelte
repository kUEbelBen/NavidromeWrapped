<script lang="ts">
  // Ein Cover wie im Prototyp (cover / cf / cfull): Farbverlauf mit Initialen,
  // darüber das Bild, sobald es geladen ist.
  import { mediaUrl } from '../api/client'
  import { hash } from './motion'

  let {
    image,
    name,
    kind = 'fit',
    size = 0,
    round = false,
    cls = '',
  }: {
    image: string | null // Verweis aus dem Schnappschuss, z. B. "c/ab12…"
    name: string
    kind?: 'fit' | 'full' | 'px' // fit = cf(), full = cfull(), px = cover() mit fester Größe
    size?: number // nur bei kind="px"
    round?: boolean
    cls?: string // zusätzliche Klasse, z. B. "lit" im Countdown-Raster
  } = $props()

  const h = $derived(hash(name))
  const a = $derived(h % 360)
  const b = $derived((a + 50 + ((h >> 9) % 90)) % 360)
  const bg = $derived(`linear-gradient(${(h >> 3) % 360}deg,hsl(${a} 85% 58%),hsl(${b} 80% 38%))`)
  const ini = $derived(
    name
      .replace(/[^\p{L}\p{N} ]/gu, '')
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0])
      .join('')
      .toUpperCase() || '♪',
  )

  // Wie im Prototyp: das Bild erst zeigen, wenn es geladen ist
  let loaded = $state(false)
</script>

{#snippet img()}
  {#if image}
    <img
      src={mediaUrl(image)}
      alt=""
      draggable="false"
      style:display={loaded ? null : 'none'}
      onload={() => (loaded = true)}
    />
  {/if}
{/snippet}

{#if kind === 'px'}
  <div
    class="cv"
    class:round
    style="width:{size}px;height:{size}px;font-size:{Math.round(size * 0.36)}px;background:{bg}"
  >
    {ini}{@render img()}
  </div>
{:else if kind === 'full'}
  <div class="cv full" style="background:{bg}"><span>{ini}</span>{@render img()}</div>
{:else}
  <div class="cv fit {cls}" class:round style="background:{bg}">
    <span>{ini}</span>{@render img()}
  </div>
{/if}
