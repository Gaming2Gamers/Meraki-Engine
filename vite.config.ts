import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import * as esbuild from 'esbuild';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import {defineConfig, type ViteDevServer} from 'vite';

const MAIN_TSX_ENTRY = path.resolve(__dirname, 'src/main.tsx');
const SRC_DIR = path.resolve(__dirname, 'src');

interface PrebuiltChunk {
  raw: Buffer;
  gz: Buffer;
  immutable: boolean;
}

function getLatestSrcMtimeMs(dir: string): number {
  let latest = 0;
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const sub = getLatestSrcMtimeMs(fullPath);
      if (sub > latest) latest = sub;
    } else if (/\.(ts|tsx|js)$/.test(entry.name) && !entry.name.endsWith('.test.ts')) {
      const mtime = fs.statSync(fullPath).mtimeMs;
      if (mtime > latest) latest = mtime;
    }
  }
  return latest;
}

function createDevSingleBundlePlugin() {
  let cachedFiles: Map<string, PrebuiltChunk> | null = null;
  const historicalChunks = new Map<string, PrebuiltChunk>();
  let cachedMtime = -1;
  let inflight: Promise<Map<string, PrebuiltChunk>> | null = null;

  async function buildBundle(): Promise<Map<string, PrebuiltChunk>> {
    const latestMtime = getLatestSrcMtimeMs(SRC_DIR);
    if (cachedFiles && latestMtime === cachedMtime) {
      return cachedFiles;
    }
    if (inflight) {
      return inflight;
    }
    inflight = esbuild
      .build({
        entryPoints: {
          main: MAIN_TSX_ENTRY,
          v_three: 'three',
          v_split_a: 'virtual:meraki-split-a',
          v_split_b: 'virtual:meraki-split-b',
        },
        plugins: [
          {
            name: 'meraki-virtual-splits',
            setup(b) {
              b.onResolve({filter: /^virtual:meraki-split-/}, (args) => ({
                path: args.path,
                namespace: 'meraki-vsplit',
              }));
              b.onLoad({filter: /.*/, namespace: 'meraki-vsplit'}, (args) => ({
                resolveDir: SRC_DIR,
                loader: 'ts',
                contents: args.path.endsWith('-a')
                  ? [
                      'export * from "./customAssets/construction/constructionCatalog";',
                      'export * from "./customAssets/armor/britishTigerCatalog";',
                      'export * from "./customAssets/aircraft/b747Catalog";',
                      'export * from "./customAssets/rail/trainCatalog";',
                      'export * from "./customAssets/vehicleCompleteV8";',
                      'export * from "./customAssets/vtolComplete";',
                      'export * from "./customAssets/heliComplete";',
                      'export * from "./customAssets/motoComplete";',
                    ].join('\n')
                  : [
                      'export * from "./customAssets/vegetables/vegetableCatalog";',
                      'export * from "./customAssets/fruits/fruitCatalog";',
                      'export * from "./customAssets/seating/seatingCatalog";',
                      'export * from "./customAssets/tables/tableCatalog";',
                      'export * from "./customAssets/medical/medicalCatalog";',
                      'export * from "./customAssets/music/instrumentCatalog";',
                      'export * from "./customAssets/weapons/weaponCatalog";',
                      'export * from "./customAssets/housekeeping/housekeepingCatalog";',
                      'export * from "./customAssets/maritime/maritimeCatalog";',
                    ].join('\n'),
              }));
            },
          },
        ],
        bundle: true,
        splitting: true,
        format: 'esm',
        jsx: 'automatic',
        target: 'es2022',
        minify: true,
        sourcemap: false,
        write: false,
        outdir: SRC_DIR,
        entryNames: '[name]',
        chunkNames: 'chunk-[hash]',
        alias: {
          '@': path.resolve(__dirname, '.'),
        },
        define: {
          'process.env.NODE_ENV': '"production"',
          'import.meta.env.DEV': 'true',
          'import.meta.env.PROD': 'false',
          'import.meta.env.MODE': '"development"',
          'import.meta.env.BASE_URL': '"/"',
        },
      })
      .then((res) => {
        const nextFiles = new Map<string, PrebuiltChunk>();
        for (const file of res.outputFiles) {
          const relName = path.relative(SRC_DIR, file.path).replace(/\\/g, '/');
          const urlPath = `/src/${relName}`;
          const raw = Buffer.from(file.contents);
          const gz = zlib.gzipSync(raw, {level: 6});
          const isImmutableChunk = relName.startsWith('chunk-');
          const record: PrebuiltChunk = {raw, gz, immutable: isImmutableChunk};
          nextFiles.set(urlPath, record);
          if (relName === 'main.js') {
            nextFiles.set('/src/main.tsx', {raw, gz, immutable: false});
          }
          if (isImmutableChunk) {
            historicalChunks.set(urlPath, record);
            if (historicalChunks.size > 96) {
              const oldestKey = historicalChunks.keys().next().value;
              if (oldestKey) historicalChunks.delete(oldestKey);
            }
          }
        }
        cachedFiles = nextFiles;
        cachedMtime = latestMtime;
        inflight = null;
        return nextFiles;
      })
      .catch((err) => {
        inflight = null;
        throw err;
      });
    return inflight;
  }

  return {
    name: 'meraki-dev-single-bundle',
    apply: 'serve' as const,
    enforce: 'pre' as const,
    configureServer(server: ViteDevServer) {
      // Pre-warm the code-split + gzipped ESM bundle in memory on boot
      void buildBundle().catch((err) => {
        console.error('[meraki-dev-single-bundle] warmup error:', err);
      });

      // Serve /src/main.tsx and its 6 content-hashed /src/chunk-*.js splits with gzip compression
      // so every HTTP response stays < 1.65 MB raw (< 500 KB gzipped), well under proxy frame limits.
      server.middlewares.use(async (req, res, next) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          return next();
        }
        const pathname = (req.url ?? '').split('?')[0];
        const isMainEntry = pathname === '/src/main.tsx' || pathname === '/src/main.js';
        const isChunkRequest = pathname.startsWith('/src/chunk-') && pathname.endsWith('.js');
        if (!isMainEntry && !isChunkRequest) {
          return next();
        }
        try {
          const files = await buildBundle();
          const hit = files.get(pathname) ?? historicalChunks.get(pathname);
          if (!hit) {
            return next();
          }
          const acceptEncoding = String(req.headers['accept-encoding'] ?? '');
          const useGzip = /\bgzip\b/i.test(acceptEncoding);
          const payload = useGzip ? hit.gz : hit.raw;

          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          res.setHeader('Vary', 'Accept-Encoding');
          if (useGzip) {
            res.setHeader('Content-Encoding', 'gzip');
          }
          res.setHeader('Content-Length', String(payload.byteLength));
          res.setHeader(
            'Cache-Control',
            hit.immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
          );
          if (req.method === 'HEAD') {
            res.end();
          } else {
            res.end(payload);
          }
        } catch (err) {
          next(err);
        }
      });
    },
  };
}

export default defineConfig(({command}) => {
  return {
    plugins: [
      createDevSingleBundlePlugin(),
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build' as const,
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    build: {
      chunkSizeWarningLimit: 2000,
      rollupOptions: {
        output: {
          manualChunks(id: string) {
            if (id.includes('node_modules/three')) {
              return 'vendor-three';
            }
            if (id.includes('node_modules/')) {
              return 'vendor-ui';
            }
            if (
              id.includes('/src/customAssets/construction/') ||
              id.includes('/src/customAssets/armor/') ||
              id.includes('/src/customAssets/aircraft/') ||
              id.includes('/src/customAssets/rail/') ||
              id.includes('/src/customAssets/vehicle') ||
              id.includes('/src/customAssets/vtol') ||
              id.includes('/src/customAssets/heli') ||
              id.includes('/src/customAssets/moto')
            ) {
              return 'assets-heavy';
            }
            if (
              id.includes('/src/customAssets/vegetables/') ||
              id.includes('/src/customAssets/fruits/') ||
              id.includes('/src/customAssets/seating/') ||
              id.includes('/src/customAssets/tables/') ||
              id.includes('/src/customAssets/medical/') ||
              id.includes('/src/customAssets/music/') ||
              id.includes('/src/customAssets/weapons/') ||
              id.includes('/src/customAssets/housekeeping/') ||
              id.includes('/src/customAssets/maritime/')
            ) {
              return 'assets-catalogs';
            }
            if (id.includes('/src/customAssets/')) {
              return 'assets-core';
            }
            return undefined;
          },
        },
      },
    },
    css: {
      devSourcemap: false,
    },
    // In serve mode, meraki-dev-single-bundle bundles all JS dependencies directly into /src/main.tsx,
    // so skipping Vite dep discovery avoids pre-bundling 12 MB of .vite/deps on cold boot.
    optimizeDeps:
      command === 'serve'
        ? {
            noDiscovery: true,
            include: [],
          }
        : {
            entries: ['index.html'],
          },
    resolve: {
      dedupe: ['react', 'react-dom', 'three'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      cors: true,
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});

