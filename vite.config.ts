import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import * as esbuild from 'esbuild';
import fs from 'fs';
import path from 'path';
import {defineConfig, type ViteDevServer} from 'vite';

const MAIN_TSX_ENTRY = path.resolve(__dirname, 'src/main.tsx');
const SRC_DIR = path.resolve(__dirname, 'src');

function getLatestSrcMtimeMs(dir: string): number {
  let latest = 0;
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    if (entry.name === '__tests__' || entry.name === 'node_modules') {
      continue;
    }
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const sub = getLatestSrcMtimeMs(fullPath);
      if (sub > latest) latest = sub;
    } else if (
      /\.(ts|tsx|js)$/.test(entry.name) &&
      !entry.name.endsWith('.test.ts') &&
      !entry.name.endsWith('.test.tsx')
    ) {
      const mtime = fs.statSync(fullPath).mtimeMs;
      if (mtime > latest) latest = mtime;
    }
  }
  return latest;
}

function createDevSingleBundlePlugin() {
  let cachedBuf: Buffer | null = null;
  let cachedMtime = -1;
  let inflight: Promise<Buffer> | null = null;

  async function buildBundle(): Promise<Buffer> {
    const latestMtime = getLatestSrcMtimeMs(SRC_DIR);
    if (cachedBuf && latestMtime === cachedMtime) {
      return cachedBuf;
    }
    if (inflight) {
      return inflight;
    }
    inflight = esbuild
      .build({
        entryPoints: [MAIN_TSX_ENTRY],
        bundle: true,
        format: 'esm',
        jsx: 'automatic',
        target: 'es2022',
        minify: true,
        sourcemap: false,
        write: false,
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
        const bytes = Buffer.from(res.outputFiles[0]?.contents ?? new Uint8Array());
        cachedBuf = bytes;
        cachedMtime = latestMtime;
        inflight = null;
        return bytes;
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
      // Pre-warm the complete self-contained bundle in memory on boot (~700ms)
      void buildBundle().catch((err) => {
        console.error('[meraki-dev-single-bundle] warmup error:', err);
      });

      // Serve /src/main.tsx directly as a single self-contained ES module (0 sub-imports)
      // so the browser loads 1 HTML + 1 CSS + 1 JS file instead of 21+ dev requests.
      server.middlewares.use(async (req, res, next) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          return next();
        }
        const pathname = (req.url ?? '').split('?')[0];
        if (pathname !== '/src/main.tsx') {
          return next();
        }
        try {
          const buf = await buildBundle();
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          res.setHeader('Content-Length', String(buf.byteLength));
          res.setHeader('Cache-Control', 'no-cache');
          if (req.method === 'HEAD') {
            res.end();
          } else {
            res.end(buf);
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
      target: 'es2022',
      chunkSizeWarningLimit: 900,
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'vendor-three',
                test: /node_modules[\\/]three([\\/]|$)/,
                priority: 40,
              },
              {
                name: 'vendor-react',
                test: /node_modules[\\/](?:react|react-dom|scheduler)([\\/]|$)/,
                priority: 35,
              },
              {
                name: 'vendor-fmu-zip',
                test: /node_modules[\\/]fflate([\\/]|$)/,
                priority: 30,
              },
              {
                name: 'vendor-ui',
                test: /node_modules[\\/](?:lucide-react|d3(?:-[^\\/]+)?)([\\/]|$)/,
                priority: 20,
              },
            ],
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

