'use strict';
/* Service worker do FAZENDA LAS — GERADO pelo `tools/build-site.js` (não é carregado direto: os marcadores de versão e de lista de arquivos, nas 2 constantes abaixo, são trocados no build).
   Objetivo: depois da 1ª visita o jogo abre SEM rede, e um deploy novo chega sem perder o save (o save mora no localStorage, que o SW nunca toca).
   • VERSION = hash do conteúdo de tudo o que foi publicado: muda a cada deploy com mudança, e só então. O cache se chama `fazenda-las-<VERSION>`.
   • install: baixa TUDO (`cache:'reload'`, sem passar pelo cache HTTP da CDN) e só então vale — se um arquivo falhar, o SW novo não instala e o antigo continua.
   • activate: apaga só os caches `fazenda-las-*` antigos (a origem github.io é compartilhada com outros projetos: nunca mexer em cache alheio).
   • página (navegação): REDE PRIMEIRO (com limite de 4 s) → cópia guardada se estiver sem rede. O HTML novo aponta para `game.js?v=<novo>`, então o código novo
     chega sozinho. A cópia só é atualizada se o HTML for DESTA versão (senão ela citaria scripts que este cache não tem).
   • visual 3D (`r3d-<versão>/` e `assets3d/…?v=<hash>`): fica FORA da lista acima e num cache só dele, `fazenda3d`, que atravessa os deploys. Guarda o que for pedido (jogando em 3D ou pelo
     botão "Baixar 3D"). Limpeza: quando chega a `lista.json` de uma versão nova, sai tudo o que ela não cita, menos a pasta de código anterior (pode haver uma aba aberta com ela).
   • scripts/estilos (`?v=`): só pelo URL exato (um `?v=` velho nunca serve código de outra versão). Imagens e o resto: cache primeiro. Sem rede e fora do cache: falha normal. */
const VERSION = '__VERSION__';
const PREFIX = 'fazenda-las-', CACHE = PREFIX + VERSION;
const PRECACHE = __PRECACHE__;
const PAGE = new URL('index.html', self.location).href;
const NET_TIMEOUT = 4000;
const CACHE_3D = 'fazenda3d', LIMITE_3D = 400;      // nº de arquivos: uma versão tem uns 170, mais o código da anterior. Passou disso, saem os mais antigos

self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(CACHE);
  await c.addAll(PRECACHE.map(u => new Request(u, { cache: 'reload' })));
  await self.skipWaiting();       // o código novo vale na próxima abertura; a página aberta continua com o que já carregou (o jogo não recarrega sozinho)
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith(PREFIX) && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

async function pageRequest(req) {
  const cache = await caches.open(CACHE);
  try {
    const res = await Promise.race([
      fetch(req, { cache: 'no-cache' }),
      new Promise((_, no) => setTimeout(() => no(new Error('timeout')), NET_TIMEOUT)),
    ]);
    if (res.ok && res.type === 'basic') {
      try { if ((await res.clone().text()).includes('name="fazenda-build" content="' + VERSION + '"')) await cache.put(PAGE, res.clone()); } catch (e) { /* guardar é um extra */ }
    }
    return res;
  } catch (err) {
    const hit = await cache.match(PAGE);
    if (hit) return hit;
    throw err;
  }
}

async function assetRequest(req) {
  const cache = await caches.open(CACHE);
  const exact = await cache.match(req);
  if (exact) return exact;
  const code = /\.(js|css)$/.test(new URL(req.url).pathname);
  if (!code) { const loose = await cache.match(req, { ignoreSearch: true }); if (loose) return loose; }      // ex.: `x.png?r=1` (o jogo tenta de novo com ?r=)
  return fetch(req);
}

/* ---- visual 3D ---- */
const RAIZ = new URL('./', self.location).href;
// 'r3d-abc/main.js', 'assets3d/bichos/vaca.glb' ou '' (não é do 3D)
function nome3d(url) {
  const n = url.href.startsWith(RAIZ) ? url.href.slice(RAIZ.length).split('?')[0] : '';
  return /^r3d-[^/]+\/./.test(n) || (n.startsWith('assets3d/') && url.searchParams.has('v')) ? n : '';
}
async function confere(res, hash) {      // o conteúdo é mesmo o da versão pedida? Logo depois de um deploy a CDN ainda pode mandar o arquivo antigo no endereço novo
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', await res.clone().arrayBuffer()));
  return Array.from(d, b => b.toString(16).padStart(2, '0')).join('').startsWith(hash);
}
async function limpa3d(cache, pasta, lista) {
  const vale = new Set(Object.entries(lista.assets).map(([f, [h]]) => RAIZ + 'assets3d/' + f + '?v=' + h)), urls = (await cache.keys()).map(r => r.url);
  const de = u => (u.slice(RAIZ.length).match(/^r3d-[^/]+/) || [''])[0], outras = [...new Set(urls.map(de))].filter(p => p && p !== pasta), anterior = outras[outras.length - 1];      // keys() vem na ordem em que entraram
  for (const u of urls) { const p = de(u); if (p ? p !== pasta && p !== anterior : !vale.has(u)) await cache.delete(u); }
}
async function request3d(req, url, nome) {
  let cache = null; try { cache = await caches.open(CACHE_3D); const hit = await cache.match(req.url, { ignoreVary: true }); if (hit) return hit; } catch (e) { /* sem cache: só a rede */ }
  let res = await fetch(req); if (!cache || res.status !== 200) return res;
  try {
    const hash = nome.startsWith('assets3d/') && url.searchParams.get('v');
    if (hash && !await confere(res, hash)) { const nova = await fetch(req.url, { cache: 'reload' }); if (nova.status !== 200) return res; res = nova; if (!await confere(res, hash)) return res; }      // serve, mas não guarda
    await cache.put(req.url, res.clone());
    if (/^r3d-[^/]+\/lista\.json$/.test(nome)) await limpa3d(cache, nome.split('/')[0], await res.clone().json());
    const todas = await cache.keys(); for (const r of todas.slice(0, Math.max(0, todas.length - LIMITE_3D))) await cache.delete(r);
  } catch (e) { /* sem espaço: o jogo segue pela rede */ }
  return res;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const nome = nome3d(url);
  if (req.mode === 'navigate') e.respondWith(pageRequest(req));
  else if (nome) e.respondWith(request3d(req, url, nome));
  else e.respondWith(assetRequest(req));
});
