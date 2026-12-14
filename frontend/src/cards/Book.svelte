<script lang="ts">
  // Dein Jahr als Buch: zwölf Kapitel, antippen öffnet das Kapitel (Prototyp: "book")
  import type { SheetDef } from '../sheet/sheet'
  import type { CardApi } from '../story/card'
  import Bg from './Bg.svelte'
  import { blobs } from './backdrop'

  let {
    api,
    year,
    name,
    chapters,
    chapter,
  }: {
    api: CardApi
    year: number
    name: string
    chapters: { month: string; title: string | null; minutes: string }[]
    chapter: (month: number) => SheetDef
  } = $props()

  const WORDS = ['', 'Ein', 'Zwei', 'Drei', 'Vier', 'Fünf', 'Sechs', 'Sieben', 'Acht', 'Neun']
  const filled = $derived(chapters.filter((c) => c.title).length)
</script>

<Bg def={blobs(['#1d4f6b', '#5ff3e5', '#3b2fa8', '#1d6b5a'])} />
<p class="h a1">Dein Jahr als Buch</p>
<p class="s a2" style="margin:4px 0 12px">
  {[...WORDS, 'Zehn', 'Elf', 'Zwölf'][filled]} Kapitel. Tippe eins an.
</p>
<div class="book">
  <div class="pages">
    <h4>INHALT</h4>
    <ol>
      {#each chapters as c, m (m)}
        <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
        <li class:no={!c.title} onclick={() => c.title && api.openSheet(chapter(m))}>
          <i>{m + 1}</i><span>{c.month}{c.title ? ' · „' + c.title + '“' : ''}</span><i>
            {c.minutes}
          </i>
        </li>
      {/each}
    </ol>
  </div>
  <div class="cover">
    <b>{year}</b><span>Ein Jahr in {filled} Kapiteln</span><span
      style="margin-top:auto;font-weight:500;opacity:.85"
    >
      von {name || 'dir'}
    </span>
  </div>
</div>
