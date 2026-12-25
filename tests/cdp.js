'use strict';
/* Um Chrome de verdade, em TEMPO REAL, pelo protocolo de depuração (CDP): sem dependências, Node 22+ (WebSocket). Usado por tests/pwa.js e tests/3d.js. */
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), cp = require('child_process');
const lib = require('./lib');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.json': 'application/json', '.webp': 'image/webp' };

async function attach(url) {
  const ws = new WebSocket(url); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0; const pend = {}, erros = [];
  ws.onmessage = e => {
    const m = JSON.parse(e.data); if (m.id && pend[m.id]) { pend[m.id](m); delete pend[m.id]; }
    if (m.method === 'Runtime.exceptionThrown') { const d = m.params.exceptionDetails; erros.push((d.exception && d.exception.description || d.text).slice(0, 300)); }
  };
  const send = (method, params) => new Promise(r => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async expr => { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.error) throw new Error(r.error.message); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 600)); return r.result.result.value; };
  const until = async (expr, ms = 20000) => { const t0 = Date.now(); for (;;) { try { if (await ev(expr)) return true; } catch (e) { /* página carregando */ } if (Date.now() - t0 > ms) return false; await sleep(150); } };
  return { send, ev, until, erros, close: () => ws.close() };
}

/* Encerra um Chrome de teste. São ~8 processos: matar só o principal deixa os outros vivos, e em cem cenários eles comem toda a memória.
   Espera até `ms` ele sair por conta própria; senão, mata a árvore inteira. */
async function encerra(child, ms = 0) {
  const saiu = child.exitCode !== null || child.signalCode ? Promise.resolve() : new Promise(r => { child.once('exit', r); child.once('error', r); });
  if (await Promise.race([saiu.then(() => true), sleep(ms)])) return;
  if (process.platform === 'win32') cp.spawnSync('taskkill', ['/T', '/F', '/PID', String(child.pid)], { stdio: 'ignore' }); else child.kill('SIGKILL');
  await Promise.race([saiu, sleep(3000)]);
}

/* abre o Chrome com perfil limpo. `aba({ antes, celular })` = uma aba num contexto só dela (armazenamento separado); `antes` é um script que roda antes da página */
async function abreChrome({ chrome, args = [] } = {}) {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'fazenda-cdp-'));
  const child = cp.spawn(lib.findChrome(chrome), ['--headless=new', '--no-first-run', '--enable-unsafe-swiftshader', '--window-size=1000,700', '--user-data-dir=' + prof, '--remote-debugging-port=0', ...args, ...(process.env.CHROME_ARGS || '').split(' ').filter(Boolean), 'about:blank'], { stdio: 'ignore' });
  let porta = null; for (let i = 0; i < 100 && !porta; i++) { try { porta = fs.readFileSync(path.join(prof, 'DevToolsActivePort'), 'utf8').split('\n')[0]; } catch (e) { await sleep(150); } }
  if (!porta) { await encerra(child); throw new Error('Chrome não respondeu'); }
  const geral = await attach((await (await fetch('http://127.0.0.1:' + porta + '/json/version')).json()).webSocketDebuggerUrl);
  return {
    async aba({ antes, celular } = {}) {
      const { browserContextId } = (await geral.send('Target.createBrowserContext', {})).result, { targetId } = (await geral.send('Target.createTarget', { url: 'about:blank', browserContextId })).result;
      const t = await attach('ws://127.0.0.1:' + porta + '/devtools/page/' + targetId); await t.send('Page.enable', {}); await t.send('Runtime.enable', {});
      await t.send('Emulation.setDeviceMetricsOverride', celular ? { width: 360, height: 640, deviceScaleFactor: 2, mobile: true } : { width: 960, height: 540, deviceScaleFactor: 1, mobile: false });
      if (celular) await t.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
      if (antes) await t.send('Page.addScriptToEvaluateOnNewDocument', { source: antes });
      return Object.assign(t, { abre: url => t.send('Page.navigate', { url }), fecha: async () => { t.close(); await geral.send('Target.disposeBrowserContext', { browserContextId }); } });
    },
    // a placa de vídeo reinicia: vale para TODAS as abas (use um Chrome só seu)
    derrubaPlaca: () => geral.send('Browser.crashGpuProcess', {}),
    async fecha() { try { geral.send('Browser.close', {}).catch(() => { }); } catch (e) { /* já fechou */ } await encerra(child, 8000); geral.close(); await sleep(200); try { fs.rmSync(prof, { recursive: true, force: true }); } catch (e) { /* perfil preso: ignora */ } },
  };
}

/* servidor de uma pasta. `troca(rel, resposta)` pode devolver true se já respondeu; `hits` = tudo o que foi pedido */
async function serve(dir, troca = () => false) {
  const hits = [], srv = http.createServer((q, r) => {
    const rel = decodeURIComponent(q.url.split('?')[0]).slice(1) || 'index.html', f = path.join(dir, rel); hits.push(rel); if (troca(rel, r, q.url)) return;
    if (!f.startsWith(dir) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; r.end('nada'); return; }
    r.setHeader('content-type', TYPES[path.extname(f)] || 'application/octet-stream'); r.end(fs.readFileSync(f));
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); return { hits, url: 'http://127.0.0.1:' + srv.address().port + '/index.html', fecha: () => new Promise(r => { srv.closeAllConnections(); srv.close(r); }) };
}
module.exports = { sleep, TYPES, attach, encerra, abreChrome, serve };
