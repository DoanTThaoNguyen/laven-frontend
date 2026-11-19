import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// React chạy ở cổng 5173 – trùng với app.cors.allowed-origins của backend LAVEN
export default defineConfig({
  plugins: [react()],
  server: { port: 5173 },
});
