import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { handleAnalyzeInsights } from './api/_lib/analyzeInsights';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '128kb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.post('/api/insights/analyze', async (req, res) => {
  await handleAnalyzeInsights(req, res);
});

// Mount Vite middlewares in dev or serve built dist in production
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const port = Number(process.env.PORT) || 3000;

  if (!isProd) {
    // HMR is disabled behind the preview proxy; serve a stub /@vite/client
    // implementing Vite's client exports so the browser never opens a dead WebSocket.
    app.get('/@vite/client', (_req, res) => {
      res
        .type('application/javascript')
        .send(
          [
            'export class ErrorOverlay extends HTMLElement {}',
            'export function createHotContext() {',
            '  return { accept() {}, acceptExports() {}, dispose() {}, prune() {}, invalidate() {}, on() {}, off() {}, send() {}, data: {} };',
            '}',
            'export function injectQuery(url) { return url; }',
            'export function updateStyle(id, content) {',
            '  let el = document.querySelector(`style[data-vite-dev-id="${id}"]`);',
            '  if (!el) {',
            '    el = document.createElement("style");',
            '    el.setAttribute("data-vite-dev-id", id);',
            '    document.head.appendChild(el);',
            '  }',
            '  el.textContent = content;',
            '}',
            'export function removeStyle(id) {',
            '  const el = document.querySelector(`style[data-vite-dev-id="${id}"]`);',
            '  if (el) el.remove();',
            '}',
          ].join('\n')
        );
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Petal server listening on port ${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
