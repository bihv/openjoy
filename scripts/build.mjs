import fs from 'node:fs';
import { build } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from 'tailwindcss';
import autoprefixer from 'autoprefixer';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const outDir = path.resolve(rootDir, 'dist');
const isWatch = process.argv.includes('--watch');
const dictApiUrl = JSON.stringify(
  process.env.JOYDICT_DICT_API_URL || 'https://api.joydict.com',
);

/**
 * PostCSS plugin converting rem -> px (1rem = 16px) for Shadow DOM isolation.
 * Prevents host websites with custom html font-size (e.g., 62.5%) from distorting the popover.
 */
function remToPxPlugin() {
  return {
    postcssPlugin: 'joydict-rem-to-px',
    Declaration(decl) {
      if (decl.value && decl.value.includes('rem')) {
        decl.value = decl.value.replace(/(-?\d*\.?\d+)rem\b/g, (_, num) => {
          const px = parseFloat(num) * 16;
          return `${Number(px.toFixed(3))}px`;
        });
      }
    },
  };
}
remToPxPlugin.postcss = true;

async function runBuild() {
  // Clean dist once up front so --watch rebuilds of Pass 1 never wipe Pass 2's content.js
  fs.rmSync(outDir, { recursive: true, force: true });

  // Pass 1: Extension pages (Popup, Side Panel) + Background Service Worker + static public assets
  await build({
    root: rootDir,
    publicDir: path.resolve(rootDir, 'public'),
    plugins: [react()],
    base: './',
    define: {
      __JOYDICT_DICT_API_URL__: dictApiUrl,
    },
    build: {
      outDir: 'dist',
      emptyOutDir: false,
      sourcemap: isWatch,
      watch: isWatch ? {} : null,
      rollupOptions: {
        input: {
          popup: path.resolve(rootDir, 'popup.html'),
          sidepanel: path.resolve(rootDir, 'sidepanel.html'),
          options: path.resolve(rootDir, 'options.html'),
          background: path.resolve(rootDir, 'src/background/index.ts'),
        },
        output: {
          entryFileNames: (chunkInfo) =>
            chunkInfo.name === 'background' ? 'background.js' : 'assets/[name]-[hash].js',
          chunkFileNames: 'assets/[name]-[hash].js',
          assetFileNames: 'assets/[name]-[hash].[ext]',
        },
      },
    },
  });

  // Pass 2: Content Script as a single self-contained IIFE with Shadow DOM Tailwind CSS inlined
  await build({
    root: rootDir,
    publicDir: false,
    plugins: [react()],
    define: {
      'process.env.NODE_ENV': JSON.stringify(isWatch ? 'development' : 'production'),
      __JOYDICT_DICT_API_URL__: dictApiUrl,
    },
    css: {
      postcss: {
        plugins: [
          tailwindcss(path.resolve(rootDir, 'tailwind.config.js')),
          autoprefixer(),
          remToPxPlugin(),
        ],
      },
    },
    build: {
      outDir: 'dist',
      emptyOutDir: false,
      sourcemap: isWatch,
      watch: isWatch ? {} : null,
      lib: {
        entry: path.resolve(rootDir, 'src/content/index.tsx'),
        name: 'JoyDictContent',
        formats: ['iife'],
        fileName: () => 'content.js',
      },
      rollupOptions: {
        output: {
          inlineDynamicImports: true,
        },
      },
    },
  });

  // Pass 3: Lightweight MAIN-world YouTube caption & player metadata interceptor
  await build({
    root: rootDir,
    publicDir: false,
    define: {
      'process.env.NODE_ENV': JSON.stringify(isWatch ? 'development' : 'production'),
      __JOYDICT_DICT_API_URL__: dictApiUrl,
    },
    build: {
      outDir: 'dist',
      emptyOutDir: false,
      sourcemap: isWatch,
      watch: isWatch ? {} : null,
      lib: {
        entry: path.resolve(rootDir, 'src/content/video/youtubeMain.ts'),
        name: 'JoyDictYouTubeMain',
        formats: ['iife'],
        fileName: () => 'youtube-main.js',
      },
      rollupOptions: {
        output: {
          inlineDynamicImports: true,
        },
      },
    },
  });

  console.log('\n✓ JoyDict extension built successfully into dist/\n');
}

runBuild().catch((err) => {
  console.error('Build failed:', err);
  process.exit(1);
});
