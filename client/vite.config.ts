import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
});
// Trigger Vite Dev Server Restart to load Tailwind CSS!
