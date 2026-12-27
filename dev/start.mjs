// npm run dev: game server with test commands, plus the page that reloads as the code changes. One process, so it works in every shell.
// Its own port keeps it clear of a normal server started with "npm run play".
process.env.PORT = process.env.GAME_PORT ??= '8090';
process.env.GAME_DEBUG = '1';
const { createServer } = await import('vite');
const { savePose } = await import('./savepose.mjs');
await import('../server/index.js');
const vite = await createServer({ plugins: [{ name: 'save-pose', configureServer(s) { s.middlewares.use('/dev/save-pose', savePose); } }] });
await vite.listen();
const at = vite.resolvedUrls.local[0];
console.log(`\n  Game:          ${at}\n  Công cụ dev:   ${at}dev/\n`);
