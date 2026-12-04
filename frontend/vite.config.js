import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    // During `npm run dev`, /api calls → proxied to the local Python backend (FastAPI defaults to port 8000)
    proxy: { '/api': 'http://localhost:8000' },
  },
});
