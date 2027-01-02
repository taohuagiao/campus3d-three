import { defineConfig } from 'vite';

export default defineConfig(async ({command,mode})=>({
  base: './',
  plugins: command==='build'&&mode!=='offline'
    ? [await (await import('./scripts/pack-buildings.mjs')).campusAssets()] : [],
  server: { proxy: { '/ws': { target: 'ws://127.0.0.1:8081', ws: true } } },
}));
