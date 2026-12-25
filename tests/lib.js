'use strict';
/* Utilitários dos testes: copia o projeto para uma pasta temporária, injeta os cenários no index.html da cópia
   (o jogo de verdade não é alterado) e roda cada cenário num Chrome/Edge headless com perfil limpo. Sem dependências. */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');

const ROOT = path.resolve(__dirname, '..');

function findChrome(custom) {
  const cands = [custom, process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'].filter(Boolean);
  const found = cands.find(p => { try { return fs.existsSync(p); } catch (e) { return false; } });
  if (!found) throw new Error('Chrome/Edge não encontrado. Defina CHROME_PATH ou use --chrome=<caminho>.');
  return found;
}

// monta uma cópia do site em `dest`. `files` = { 'game.js': '<conteúdo>' } sobrescreve arquivos (usado para rodar código de um commit antigo).
function buildSite(dest, { files = {}, fixtures = {}, scenarioFile = path.join(__dirname, 'browser', 'scenarios.js') } = {}) {
  fs.rmSync(dest, { recursive: true, force: true });
  fs.mkdirSync(dest, { recursive: true });
  for (const f of ['index.html', 'style.css', 'art.js', 'animais.js', 'pesca.js', 'rebanho.js', 'floresta.js', 'fauna.js', 'save.js', 'game.js']) fs.copyFileSync(path.join(ROOT, f), path.join(dest, f));
  fs.cpSync(path.join(ROOT, 'assets'), path.join(dest, 'assets'), { recursive: true });
  for (const [name, content] of Object.entries(files)) fs.writeFileSync(path.join(dest, name), content);
  fs.writeFileSync(path.join(dest, 'tests-fixtures.js'), 'window.FIXTURES = ' + JSON.stringify(fixtures) + ';');
  fs.copyFileSync(path.join(__dirname, 'fakes.js'), path.join(dest, 'tests-fakes.js'));
  fs.copyFileSync(scenarioFile, path.join(dest, 'tests-scenarios.js'));
  let html = fs.readFileSync(path.join(dest, 'index.html'), 'utf8');
  const tag = '<script src="game.js"></script>';
  if (!html.includes(tag)) throw new Error('index.html sem a tag do game.js');
  // requestAnimationFrame com FALLBACK LENTO: o rAF real continua valendo (com o display funcionando o comportamento é o de sempre), mas se nenhum quadro vier em
  // 250 ms um temporizador entrega o callback. SEMPRE com performance.now() (o timestamp do rAF real é de outra base: misturar os dois dava dt NEGATIVO → time regredia → ellipse com raio negativo). O Chrome headless NÃO produz quadros com a tela do Windows bloqueada/apagada (medido: 2 quadros em 3 s);
  // sem isto os testes ficam presos em "Carregando..." e estouram o tempo.
  const raf = '<script>(function(){var r=window.requestAnimationFrame.bind(window);window.requestAnimationFrame=function(cb){var d=false,f=function(){if(!d){d=true;cb(performance.now())}};r(f);setTimeout(f,250);return 0}})();</script>';
  // Web Locks/BroadcastChannel FALSOS em toda página (o resultado não pode depender de outras abas — ver tests/fakes.js); a aba "que já joga" dos cenários usa estes mesmos falsos
  const fakes = '<script src="tests-fakes.js"></script><script>(function(){var L=Fakes.fakeLocks(),B=Fakes.fakeBus();Object.defineProperty(navigator,"locks",{value:L,configurable:true});window.BroadcastChannel=function(n){return B(n)};window.__fake={locks:L,bus:B}})();</script>';
  html = html.replace(tag, raf + fakes + '<script src="tests-fixtures.js"></script><script>window.__errs=[];window.addEventListener("error",function(e){window.__errs.push(e.message)});</script>'
    + tag + '<script src="tests-scenarios.js"></script>');
  fs.writeFileSync(path.join(dest, 'index.html'), html);
  return dest;
}

// cenários que rodam como o jogador que abre o index.html com dois cliques: sem a permissão extra, o navegador proíbe ler os pixels das imagens
const SEM_ACESSO = ['arquivo-local'];

/* Roda um cenário e devolve { tests: [{ ok, name, detail }], data }. Um Chrome novo por cenário, em TEMPO REAL, pelo protocolo de depuração (tests/cdp.js).
   Antes usava --virtual-time-budget, e o Chrome 159 trava com ele. Sem resposta em `limiteMs`, tenta mais uma vez (o Chrome às vezes não abre) e desiste.
   --disable-gpu: os cenários desenham centenas de quadros sem pausa; com a placa a fila deles passa de 4 GB e o navegador apaga os canvas no meio do teste. */
async function runScenario(chrome, siteDir, scenario, { limiteMs = 150000, attempts = 2 } = {}) {
  const { abreChrome } = require('./cdp'), url = pathToFileURL(path.join(siteDir, 'index.html')).href + '?debug#' + scenario; let detalhe = '';
  for (let i = 1; i <= attempts; i++) {
    let c = null;
    try {
      c = await abreChrome({ chrome, args: ['--window-size=800,600', '--disable-gpu', ...(SEM_ACESSO.includes(scenario) ? [] : ['--allow-file-access-from-files'])] });
      const t = await c.aba(); await t.send('Emulation.clearDeviceMetricsOverride', {}); await t.abre(url);
      if (await t.until(`!!document.getElementById('results')`, limiteMs)) return JSON.parse(await t.ev(`document.getElementById('results').textContent`));
      detalhe = 'sem <pre id="results"> em ' + limiteMs / 1000 + ' s; erros: ' + (t.erros.join(' | ') || 'nenhum');
    } catch (e) { detalhe = e.message; } finally { if (c) await c.fecha(); }
  }
  return { tests: [{ ok: false, name: scenario + ': cenário terminou sem resultado', detail: detalhe + ' (' + attempts + ' tentativas)' }], data: null };
}

// executa `jobs` (funções async) com no máximo `n` em paralelo, mantendo a ordem dos resultados
async function pool(jobs, n) {
  const res = new Array(jobs.length); let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, jobs.length) }, async () => { while (next < jobs.length) { const i = next++; res[i] = await jobs[i](); } }));
  return res;
}

module.exports = { ROOT, findChrome, buildSite, runScenario, pool, SEM_ACESSO };
