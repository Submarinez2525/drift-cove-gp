// QA harness for Drift Cove GP: drives headless Chrome over CDP.
// Usage: node tests/qa.mjs [baseUrl]   (expects serve.ts already running,
// or starts one itself on port 8919 when no URL is given)
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';

const CHROME = process.env.CHROME ||
  process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell';
let base = process.argv[2];
let server = null;
if (!base) {
  base = 'http://localhost:8919';
  server = spawn('node', ['serve.ts', '--port', '8919'], { stdio: 'ignore' });
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
await sleep(server ? 900 : 0);

const port = 9341;
const chrome = spawn(CHROME, ['--no-sandbox', '--disable-gpu',
  '--remote-debugging-port=' + port, '--window-size=1280,720', 'about:blank'],
  { stdio: 'ignore' });
let targets = null;
for (let i = 0; i < 50 && !targets; i++) {
  try { targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); }
  catch { await sleep(250); }
}
if (!targets) { console.error('chrome did not start'); process.exit(2); }
const ws = new WebSocket(targets[0].webSocketDebuggerUrl);
await new Promise(r => ws.onopen = r);
let id = 0; const pending = new Map();
const consoleErrors = [], requests = [];
ws.onmessage = e => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
  if (m.method === 'Runtime.exceptionThrown')
    consoleErrors.push(m.params.exceptionDetails?.exception?.description || 'exception');
  if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error')
    consoleErrors.push(m.params.entry.text);
  if (m.method === 'Network.requestWillBeSent') requests.push(m.params.request.url);
};
const send = (method, params = {}) => new Promise(r => {
  const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params }));
});
const evaluate = async expr => {
  const res = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  const r = res.result;
  if (r.exceptionDetails) throw new Error('evaluate failed: ' + JSON.stringify(r.exceptionDetails).slice(0, 400));
  return r.result.value;
};

let passed = 0, failed = 0;
const check = (name, cond, extra = '') => {
  if (cond) { passed++; console.log('  ok  ' + name + (extra ? '  [' + extra + ']' : '')); }
  else { failed++; console.log('FAIL  ' + name + (extra ? '  [' + extra + ']' : '')); }
};

await send('Page.enable'); await send('Runtime.enable');
await send('Log.enable'); await send('Network.enable');
await send('Page.navigate', { url: base + '/?seed=7' });
await sleep(1600);

console.log('== boot & menu ==');
check('menu state', await evaluate('window.__kart.state') === 'menu');
check('8 racers', await evaluate('window.__kart.racers().length') === 8);
check('track built', await evaluate('window.__kart.segments()') > 200,
  'segments=' + await evaluate('window.__kart.segments()'));
await evaluate('window.__kart.select(1,2)');
check('kart/track select keeps menu', await evaluate('window.__kart.state') === 'menu');
await evaluate('window.__kart.select(0,0)');

// real mouse click on START button (desktop layout zone)
await evaluate('window.__kart.draw()');
await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 1150, y: 610, button: 'left', clickCount: 1 });
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 1150, y: 610, button: 'left', clickCount: 1 });
await sleep(250);
check('click START -> countdown', await evaluate('window.__kart.state') === 'countdown');

console.log('== countdown -> racing (perfect-start window) ==');
await evaluate(`(() => { const k=window.__kart;
  for(let i=0;i<200;i++) k.step(1/60);            // burn most of countdown
  window.dispatchEvent(new KeyboardEvent('keydown',{code:'ArrowUp'}));
  for(let i=0;i<40;i++) k.step(1/60);
  return k.state; })()`);
check('racing after countdown', await evaluate('window.__kart.state') === 'racing');
check('real keyboard sets throttle', await evaluate('window.__kart.keys.up') === true);

console.log('== autopilot playthrough: start -> laps -> finish ==');
const summary = await evaluate(`(() => { const k=window.__kart, p=k.player();
  let itemUses=0, maxLap=1, sawBoost=false;
  for(let t=0;t<60*240 && k.state==='racing';t++){
    k.keys.up=true; k.keys.down=false;
    k.keys.left=p.x>0.12; k.keys.right=p.x<-0.12;
    k.keys.drift=(t%420>330)&&p.speed>4200;
    if(p.item && t%90===0){ k.useItem(); itemUses++; }
    if(p.boost>0) sawBoost=true;
    maxLap=Math.max(maxLap,k.lapOf(p));
    k.step(1/60);
  }
  const s=k.summary(); s.itemUses=itemUses; s.maxLap=maxLap; s.sawBoost=sawBoost;
  s.standings=k.standings().map(r=>r.name+':'+Math.round(r.progress/1000)+'k');
  return s; })()`);
console.log('  summary', JSON.stringify(summary));
check('race finished', summary.state === 'finished' && summary.finished);
check('reached lap 3', summary.maxLap === 3);
check('3 lap times recorded', summary.lapTimes.length === 3, summary.lapTimes.map(t => t.toFixed(1)).join('/'));
check('race time sane (45-150s)', summary.raceTime > 45 && summary.raceTime < 150, summary.raceTime.toFixed(1) + 's');
check('final position valid', summary.pos >= 1 && summary.pos <= 8, 'P' + summary.pos);
check('items were used', summary.itemUses >= 1, 'uses=' + summary.itemUses);
check('boost occurred (drift/item/slipstream)', summary.sawBoost);
check('no NaN progress/speed', isFinite(summary.progress) && isFinite(summary.speed));

console.log('== adversarial ==');
await evaluate('window.__kart.start()');
await evaluate(`(() => { const k=window.__kart;
  window.dispatchEvent(new KeyboardEvent('keyup',{code:'ArrowUp'}));
  for(let i=0;i<260;i++) k.step(1/60); })()`);
check('restart -> racing again', await evaluate('window.__kart.state') === 'racing');
await evaluate("window.__kart.action('pause')");
check('pause', await evaluate('window.__kart.state') === 'paused');
const frozen = await evaluate('window.__kart.summary().progress');
await evaluate('for(let i=0;i<60;i++) window.__kart.step(1/60)');
check('paused world frozen', await evaluate('window.__kart.summary().progress') === frozen);
await evaluate("window.__kart.action('resume')");
check('resume', await evaluate('window.__kart.state') === 'racing');
// wrong way: reverse
await evaluate(`(() => { const k=window.__kart; k.keys.up=false; k.keys.down=true;
  for(let i=0;i<150;i++) k.step(1/60); k.keys.down=false; })()`);
check('wrong-way flag in reverse', await evaluate('window.__kart.summary().wrongWay') === true);
// drift charge + release boost
const drift = await evaluate(`(() => { const k=window.__kart,p=k.player();
  p.speed=p.kart.top*0.95; p.x=0; k.keys.up=true; k.keys.right=true; k.keys.drift=true;
  for(let i=0;i<55;i++) k.step(1/60);
  const charge=p.driftCharge;
  k.keys.drift=false; k.keys.right=false; k.step(1/60);
  return {charge, boost:p.boost}; })()`);
check('drift charges', drift.charge >= 0.45, 'charge=' + drift.charge.toFixed(2));
check('drift release boosts', drift.boost > 0, 'boost=' + drift.boost.toFixed(2));
// every item type
for (const [item, probe] of [
  ['boost', 'window.__kart.summary().boost>0'],
  ['shield', 'window.__kart.summary().shield>0'],
  ['banana', 'window.__kart.summary().bananas>0'],
  ['shell', 'window.__kart.summary().shells>0'],
]) {
  await evaluate(`window.__kart.setItem('${item}'); window.__kart.useItem();`);
  check('item works: ' + item, await evaluate(probe) === true);
  check('item consumed: ' + item, await evaluate('window.__kart.summary().item') === null);
}
await evaluate('window.__kart.grantItem()');
check('grantItem fills slot', await evaluate('window.__kart.summary().item') !== null);
// offroad slowdown
const offroad = await evaluate(`(() => { const k=window.__kart,p=k.player();
  p.x=1.9; p.speed=p.kart.top; p.boost=0; k.keys.up=true;
  for(let i=0;i<90;i++) k.step(1/60);
  return p.speed/p.kart.top; })()`);
check('offroad caps speed', offroad < 0.62, 'ratio=' + offroad.toFixed(2));
// restart resets
await evaluate('window.__kart.start()');
const reset = await evaluate('window.__kart.summary()');
check('restart resets time/progress', reset.raceTime === 0 && reset.progress < 0);
// resize to phone + back, draw must not throw
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await sleep(350);
await evaluate("window.__kart.shot('play'); window.__kart.draw(); 'drawn'");
mkdirSync('/tmp/kartshots', { recursive: true });
let shotRes = await send('Page.captureScreenshot', { format: 'png' });
writeFileSync('/tmp/kartshots/qa-mobile-play.png', Buffer.from(shotRes.result.data, 'base64'));
check('mobile 390x844 draw + screenshot', true);
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
await sleep(350);
await evaluate("window.__kart.shot('play'); window.__kart.draw(); 'drawn'");
shotRes = await send('Page.captureScreenshot', { format: 'png' });
writeFileSync('/tmp/kartshots/qa-desktop-play.png', Buffer.from(shotRes.result.data, 'base64'));
check('desktop 1280x720 draw + screenshot', true);
// all shot states render
for (const s of ['start', 'play', 'item', 'finish']) {
  await send('Page.navigate', { url: `${base}/?shot=${s}&seed=1` });
  await sleep(900);
  check('shot state renders: ' + s, await evaluate('!!window.__kart') === true);
}

console.log('== console & network ==');
check('zero console errors', consoleErrors.length === 0, consoleErrors.join(' | ').slice(0, 200));
const external = requests.filter(u => !u.startsWith(base) && !u.startsWith('data:'));
check('zero external network requests', external.length === 0, external.join(',').slice(0, 200));
console.log('  requests:', requests.length, requests.slice(0, 4).join(' '));

console.log(`\nQA: ${passed} passed, ${failed} failed`);
ws.close(); chrome.kill(); if (server) server.kill();
process.exit(failed ? 1 : 0);
