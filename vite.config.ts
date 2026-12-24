import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// app/build.gradle is the single source of truth for the Android TV app version.
// The React UI receives the same version automatically during both local and CI builds.
const androidGradle = readFileSync(new URL('./app/build.gradle', import.meta.url), 'utf8');
const versionMatch = androidGradle.match(/def\s+ygVersionName\s*=\s*["']([^"']+)["']/);

if (!versionMatch) {
  throw new Error('Unable to read ygVersionName from app/build.gradle');
}

const appVersion = versionMatch[1];

export default defineConfig({
  plugins: [react(), tailwindcss()],
  define: {
    __APP_VERSION__: JSON.stringify(`${appVersion} TV`),
  },
  server: {
    host: '0.0.0.0',
    port: 3000,
    strictPort: true,
  },
  preview: {
    host: '0.0.0.0',
    port: 3000,
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
