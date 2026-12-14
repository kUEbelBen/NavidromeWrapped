/// <reference types="vitest/config" />
// Die Zeile oben macht TypeScript den Abschnitt "test" (Vitest) bekannt.
import { defineConfig } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'

// https://vite.dev/config/
export default defineConfig({
  plugins: [svelte()],

  // Die Seite läuft direkt unter /.
  base: '/',

  server: {
    // Auch von anderen Geräten im Heimnetz erreichbar (nicht nur vom Pi selbst).
    host: true,

    // Beim Entwickeln leitet Vite Anfragen an API und Medien an das
    // FastAPI-Backend weiter. Port 8091, weil 8090 der fertige Container belegt.
    proxy: {
      '/api': 'http://127.0.0.1:8091',
      '/medien': 'http://127.0.0.1:8091',
    },
  },

  test: {
    // Tests liegen direkt neben dem Code: md5.ts → md5.test.ts
    include: ['src/**/*.test.ts'],
  },
})
