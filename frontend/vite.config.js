import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    // Gọi /api khi chạy `npm run dev` → chuyển sang backend Python ở máy (FastAPI mặc định chạy cổng 8000)
    proxy: { '/api': 'http://localhost:8000' },
  },
});
