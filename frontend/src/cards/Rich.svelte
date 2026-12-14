<script lang="ts">
  // Text mit fetten Stellen ohne HTML: ['Du hast ', '1.516 Songs', ' gehört'] –
  // jedes zweite Stück (ungerade Nummer) wird fett.
  let { parts }: { parts: string[] } = $props()
</script>

{#each parts as part, i (i)}{#if i % 2}<b>{part}</b>{:else}{part}{/if}{/each}
