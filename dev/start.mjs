// npm run dev: game server with test commands, plus the page that reloads as the code changes. One process, so it works in every shell.
// Its own port keeps it clear of a normal server started with "npm run play".
process.env.PORT = process.env.GAME_PORT ??= '8090';
process.env.GAME_DEBUG = '1';
const { createServer } = await import('vite');
const { matches } = await import('./monitor.js'), { labState, startLab, stopLab } = await import('./lab.js'), { brief, reviewState, startReview, stopReview } = await import('./review.js');
const { savePose } = await import('./savepose.mjs'), { saveSkin } = await import('./saveskin.mjs'), { saveStand } = await import('./savestand.mjs'), { saveHit, saveFit, saveTrials } = await import('./savehit.mjs'), { saveCamera } = await import('./savecamera.mjs'), { saveExecute } = await import('./saveexecute.mjs'), { saveRobot } = await import('./saverobot.mjs');
await import('../server/index.js');
// A tick under the stances changes stands.json, the test panel camera.json, and the hit zones have files of their own; reloading every open page for each one would get in the way. The game sees it at its next reload.
const quiet = ({ file }) => (/\/dev\/monitor-log\/|\/src\/(stands|camera)\.json$|\/dev\/robot\.json$|\/shared\/hit(box|vault)\.json$|\/dev\/hit-trials\.json$/.test(file) ? [] : undefined);
// The robot and its pilot are tried in the test map at an address like that of any character: /?try=robot (/?try=meo is the same). Their page is dev/robot.html.
function robot(req, res, next) {
  const url = new URL(req.url, 'http://dev');
  if (url.pathname === '/dev/robot.html') { res.writeHead(302, { location: '/?try=robot' }); res.end(); return; }
  if (url.pathname === '/' && ['robot', 'meo'].includes(url.searchParams.get('try'))) req.url = `/dev/robot.html${url.search}`;
  next();
}
const vite = await createServer({ plugins: [{ name: 'dev-files', handleHotUpdate: quiet, configureServer(s) { s.middlewares.use(robot); s.middlewares.use('/dev/monitor-data', matches); s.middlewares.use('/dev/lab-start', startLab); s.middlewares.use('/dev/lab-stop', stopLab); s.middlewares.use('/dev/lab-state', labState); s.middlewares.use('/dev/ai-start', startReview); s.middlewares.use('/dev/ai-stop', stopReview); s.middlewares.use('/dev/ai-state', reviewState); s.middlewares.use('/dev/ai-brief', brief); s.middlewares.use('/dev/save-pose', savePose); s.middlewares.use('/dev/save-skin', saveSkin); s.middlewares.use('/dev/save-stand', saveStand); s.middlewares.use('/dev/save-hit', saveHit); s.middlewares.use('/dev/save-fit', saveFit); s.middlewares.use('/dev/save-trials', saveTrials); s.middlewares.use('/dev/save-camera', saveCamera); s.middlewares.use('/dev/save-execute', saveExecute); s.middlewares.use('/dev/save-robot', saveRobot); } }] });
await vite.listen();
const at = vite.resolvedUrls.local[0];
console.log(`\n  Game:          ${at}\n  Công cụ dev:   ${at}dev/\n`);
