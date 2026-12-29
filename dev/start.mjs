// npm run dev: game server with test commands, plus the page that reloads as the code changes. One process, so it works in every shell.
// Its own port keeps it clear of a normal server started with "npm run play".
process.env.PORT = process.env.GAME_PORT ??= '8090';
process.env.GAME_DEBUG = '1';
const { createServer } = await import('vite');
const { savePose } = await import('./savepose.mjs'), { saveSkin } = await import('./saveskin.mjs'), { saveStand } = await import('./savestand.mjs'), { saveHit } = await import('./savehit.mjs'), { saveCamera } = await import('./savecamera.mjs'), { saveExecute } = await import('./saveexecute.mjs');
await import('../server/index.js');
// A tick under the stances changes stands.json, and the test panel camera.json; reloading every open page for each one would get in the way. The game sees it at its next reload.
const quiet = ({ file }) => (/\/src\/(stands|camera)\.json$/.test(file) ? [] : undefined);
const vite = await createServer({ plugins: [{ name: 'dev-files', handleHotUpdate: quiet, configureServer(s) { s.middlewares.use('/dev/save-pose', savePose); s.middlewares.use('/dev/save-skin', saveSkin); s.middlewares.use('/dev/save-stand', saveStand); s.middlewares.use('/dev/save-hit', saveHit); s.middlewares.use('/dev/save-camera', saveCamera); s.middlewares.use('/dev/save-execute', saveExecute); } }] });
await vite.listen();
const at = vite.resolvedUrls.local[0];
console.log(`\n  Game:          ${at}\n  Công cụ dev:   ${at}dev/\n`);
