import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  // Two pages: the app, and the capsule machine it shows in a frame (kept apart so its styles and 3D stay out of the app's).
  build: { rollupOptions: { input: ['index.html', 'capsule.html'] } },
  server: {
    // This computer only. To test on a phone, run `npm run dev -- --host` on a trusted network:
    // the dev server is not meant to be reachable from public Wi-Fi.
    port: 5173,
  },
});
