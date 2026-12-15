import { defineConfig } from 'astro/config';
import node from '@astrojs/node';

export default defineConfig({
  site: 'https://telvy.net',
  // NUNCA usar 'always': es global en Astro y mete 301 en los POST de /api/ (los clientes pierden el cuerpo).
  trailingSlash: 'ignore',
  output: 'server',
  adapter: node({
    mode: 'standalone'
  }),
  server: {
    host: '0.0.0.0',
    port: 3000
  }
});

