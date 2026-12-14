<script lang="ts">
  // Hintergründe wie im Prototyp (Funktion bg): Farbflecken, Leuchten, Wellen.
  import type { BackdropDef } from './backdrop'

  let { def }: { def: BackdropDef } = $props()

  const BLOBS = ['#7b5cff', '#c8f45a', '#ff5a4e', '#5ff3e5']
</script>

{#if def.kind === 'waves'}
  {@const c = def.colors ?? BLOBS}
  <div class="bg waves">
    <svg viewBox="0 0 400 720" preserveAspectRatio="xMidYMid slice">
      {#each [-10, 730] as cy (cy)}
        <g>
          {#each [0, 1, 2, 3, 4] as i (i)}
            <ellipse
              cx="200"
              {cy}
              rx={90 + i * 48}
              ry={36 + i * 30}
              fill="none"
              stroke={i % 2 ? c[1] : c[0]}
              stroke-width={24 - i * 3}
              opacity={1 - i * 0.12}
            />
          {/each}
        </g>
      {/each}
    </svg>
  </div>
{:else if def.kind === 'glow'}
  <div class="bg blobs glow1"><i class="bl" style="background-color:{def.color}"></i></div>
{:else if def.kind === 'blobs'}
  <div class="bg blobs">
    {#each def.colors ?? BLOBS as col, i (i)}
      <i class="bl b{i}" style="background-color:{col}"></i>
    {/each}
  </div>
{/if}
