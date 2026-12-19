import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const outDir = path.join(root, 'dist', 'preview');

console.log('[build:preview] Building real React app with VITE_MOCK=1...');
execSync('npx vite build --outDir dist/preview', {
  cwd: root,
  stdio: 'inherit',
  env: { ...process.env, VITE_MOCK: '1' },
});

const htmlPath = path.join(outDir, 'index.html');
let html = fs.readFileSync(htmlPath, 'utf-8');

// Inline CSS <link rel="stylesheet" ... href="/assets/...">
html = html.replace(
  /<link\s+[^>]*rel="stylesheet"[^>]*href="(\/assets\/[^"]+\.css)"[^>]*>/g,
  (_match, href) => {
    const cssFile = path.join(outDir, href.replace(/^\//, ''));
    const css = fs.readFileSync(cssFile, 'utf-8');
    return `<style>\n${css}\n</style>`;
  },
);

// Inline JS <script type="module" ... src="/assets/..."></script>
html = html.replace(
  /<script\s+[^>]*type="module"[^>]*src="(\/assets\/[^"]+\.js)"[^>]*><\/script>/g,
  (_match, src) => {
    const jsFile = path.join(outDir, src.replace(/^\//, ''));
    const js = fs.readFileSync(jsFile, 'utf-8').replace(/<\/script>/gi, '<\\/script>');
    return `<script type="module">\n${js}\n</script>`;
  },
);

const singleFilePath = path.join(outDir, 'aniconn-preview.html');
fs.writeFileSync(singleFilePath, html, 'utf-8');
const kb = (fs.statSync(singleFilePath).size / 1024).toFixed(1);
console.log(`[build:preview] Single-file preview ready: ${singleFilePath} (${kb} KB)`);
