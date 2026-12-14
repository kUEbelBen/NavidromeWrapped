<script lang="ts">
  import { onMount } from 'svelte'

  import { logout, me, type UserInfo } from './api/client'
  import Login from './pages/Login.svelte'
  import Wrapped from './pages/Wrapped.svelte'
  import Years from './pages/Years.svelte'

  // undefined = wird noch geprüft, null = nicht angemeldet
  let user = $state<UserInfo | null | undefined>(undefined)
  // Das geöffnete Jahr, null = Jahresübersicht
  let openYear = $state<number | null>(null)

  // Beim Laden der Seite: Gibt es schon ein gültiges Sitzungs-Cookie?
  onMount(async () => {
    try {
      user = await me()
    } catch {
      user = null
    }
  })

  async function signOut() {
    await logout()
    user = null
    openYear = null
  }
</script>

{#if user === undefined}
  <!-- kurz beim Laden, meist nicht zu sehen -->
{:else if user === null}
  <Login onLogin={(u) => (user = u)} />
{:else if openYear === null}
  <Years {user} onOpen={(year) => (openYear = year)} onLogout={signOut} />
{:else}
  <Wrapped year={openYear} onBack={() => (openYear = null)} />
{/if}
