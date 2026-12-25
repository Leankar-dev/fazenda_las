/* r3d/rotulos.js — a etiqueta do alvo e os balões ("leite pronto", "fruta madura", o "!" do peixe), em HTML presos ao mundo por projeta().
   Em HTML e não em 3D: o texto fica nítido em qualquer resolução e o leitor de tela lê a etiqueta.
   Só o alvo e os BALOES mais próximos ganham elemento: um por bicho custaria caro a cada quadro. */
import { M } from './camera.js';

export const BALOES = 6, MARGEM = 8, PASSO = .3;      // PASSO: até onde (em telas) a etiqueta persegue um alvo fora da tela antes de sumir

/* Onde pôr uma caixa w × h com a ponta de baixo em (x, y), sem sair da tela L × A. null = o alvo está longe demais da tela para valer a pena */
export function cabe(q, w, h, L, A, m = MARGEM) {
  if (!q || q.x < -L * PASSO || q.x > L * (1 + PASSO) || q.y < -A * PASSO || q.y > A * (1 + PASSO)) return null;
  return { x: Math.max(m, Math.min(L - w - m, q.x - w / 2)), y: Math.max(m, Math.min(A - h - m, q.y - h)) };
}

/* camada = elemento HTML; projeta = (x, y, alturaM) → px da tela; altura = (id, x, y) → altura em m de quem tem esse id, ou 0 */
export function criaRotulos(camada, projeta, altura) {
  const novo = classe => { const o = document.createElement('div'); o.className = classe; o.hidden = true; camada.appendChild(o); return o; };
  const dica = novo('dica'); dica.setAttribute('role', 'status'); let texto = '', dw = 0, dh = 0, L = 1, A = 1;
  const fisga = novo('balao fisga'); fisga.textContent = '!'; fisga.setAttribute('aria-hidden', 'true');
  const pool = Array.from({ length: BALOES }, () => { const o = novo('balao'), img = document.createElement('img'); img.alt = ''; o.setAttribute('aria-hidden', 'true'); o.appendChild(img); return { o, img, src: '' }; }), perto = [];
  const poe = (o, p) => { o.hidden = !p; if (p) o.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`; };
  return {
    dica, pool, fisga, tamanho(l, a) { L = l; A = a; dw = 0; },
    atualiza(q, calmo = false) {
      const a = q.alvo, t = a ? a.dica || '' : '', j = q.jogador;
      if (t !== texto || t && !dw) { texto = t; dica.textContent = t; dica.className = 'dica' + (a && !a.bom ? ' nao' : ''); dica.hidden = !t; dw = dica.offsetWidth; dh = dica.offsetHeight; }      // mede só quando o texto muda: medir obriga o navegador a refazer o layout
      if (t) poe(dica, cabe(projeta(a.x, a.y, (a.id && altura(a.id) || .35) + .25), dw, dh, L, A));
      perto.length = 0; for (const b of q.baloes || []) if (!a || b.dono !== a.id) { b.d = Math.hypot(b.x - j.x, b.y - j.y); perto.push(b); }      // o alvo já tem a etiqueta: dois avisos no mesmo lugar se tapam
      perto.sort((m, n) => m.d - n.d);
      pool.forEach((p, i) => {
        const b = perto[i], s = b && projeta(b.x, b.y, (altura(b.dono) || 1.2) + .2); if (!s || s.x < -40 || s.x > L + 40 || s.y < -40 || s.y > A + 40) { p.o.hidden = true; return; }      // balão de quem está fora da tela não é empurrado para dentro
        if (p.src !== b.icone) p.img.src = p.src = b.icone; poe(p.o, { x: s.x - 18, y: s.y - 44 + (calmo ? 0 : Math.sin(q.tempo * 3 + b.x) * 2.5) });
      });
      const l = q.pesca && q.pesca.linha, s = l && l.fase === 'bite' && projeta(j.x, j.y, 1.95); poe(fisga, s ? { x: s.x - 20, y: s.y - 50 + (calmo ? 0 : Math.sin(q.tempo * 18) * 2.5) } : null);
    },
    descarta() { camada.replaceChildren(); },
  };
}
