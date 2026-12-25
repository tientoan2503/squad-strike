import { defineConfig, type Plugin } from 'vite';

/** Puts the script and styles inside index.html, so the game is one file that runs anywhere. */
const oneFile = (): Plugin => ({
  name: 'one-file',
  enforce: 'post',
  generateBundle(_, bundle) {
    const html = Object.values(bundle).find((f) => f.fileName === 'index.html');
    if (html?.type !== 'asset') return;
    let page = String(html.source), tail = '';
    for (const f of Object.values(bundle)) {
      if (f.type === 'chunk') {
        page = page.replace(new RegExp(`\\s*<script[^>]*${f.fileName}[^>]*></script>`), '');
        tail += `<script type="module">${f.code.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--')}</script>\n`;
        delete bundle[f.fileName];
      } else if (f.fileName.endsWith('.css')) {
        // woff2 is enough for every browser that can run the game.
        const css = String(f.source).replace(/,\s*url\([^)]*\)\s*format\(["']?woff["']?\)/g, '');
        page = page.replace(new RegExp(`\\s*<link[^>]*${f.fileName}[^>]*>`), () => `\n    <style>${css}</style>`);
        delete bundle[f.fileName];
      }
    }
    html.source = page.replace('</body>', () => `${tail}</body>`);
  },
});

export default defineConfig(({ mode }) => ({
  // The shared page lives under a path of its own, so its files are found relative to it.
  base: mode === 'artifact' ? './' : '/',
  server: { host: true, port: 5173, proxy: { '/ws': { target: `ws://localhost:${process.env.GAME_PORT ?? 8080}`, ws: true } } },
  plugins: mode === 'artifact' ? [oneFile()] : [],
  build: {
    target: 'es2022', chunkSizeWarningLimit: 1500,
    ...(mode === 'artifact' ? { outDir: 'dist-artifact', assetsInlineLimit: 1e8, modulePreload: false } : {}),
  },
}));
