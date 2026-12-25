/* r3d/qualidade.js — os níveis de qualidade e o modo Auto, que escolhe entre eles medindo. Só contas (sem three): é o que os testes conferem.
   dpr = densidade de pixels · sombra = lado do mapa, em px (0 = discos no chão) · cada = a sombra é refeita a cada N quadros · corte = até onde vai a árvore cheia, em m da câmera
   capim = raio do capim em volta do jogador, em m (0 = sem) · alcance = até onde se vê, em m · suave = tira o serrilhado */
export const NIVEIS = {
  baixa: { dpr: 1, sombra: 0, cada: 1, corte: 10, capim: 0, alcance: 60, suave: false },
  media: { dpr: 1.25, sombra: 1024, cada: 2, corte: 13, capim: 17, alcance: 110, suave: true },
  alta: { dpr: 2, sombra: 2048, cada: 1, corte: 19, capim: 24, alcance: 190, suave: true },
};
export const ORDEM = ['baixa', 'media', 'alta'];
export const percentil = (l, f) => { const o = [...l].sort((a, b) => a - b); return o.length ? o[Math.min(o.length - 1, Math.floor(o.length * f))] : 0; };

/* Auto: olha janelas de 5 s. Desce quando 1 quadro em 20 passa de 22 ms; sobe depois de 60 s seguidos de folga. Três cuidados:
   · um tropeço passageiro (um bicho novo chegando, outro programa) enche uma janela só: para descer são precisas duas seguidas. Muito ruim (45 ms), basta uma;
   · se subiu e teve de descer de novo, espera o dobro antes da próxima tentativa: sem isso o jogo engasgaria de minuto em minuto, para sempre;
   · quadro lento nem sempre é culpa do 3D (o navegador economizando bateria trava em 30 por segundo). Quando dá para cronometrar e o trabalho é pequeno, descer não ajudaria: fica. */
export const JANELA = 5000, LENTO = 22, PESSIMO = 45, LISO = 19, FOLGA = 60000, FOLGA_MAX = 960000, ASSENTA = 2000, SOBRA = { media: 10.5, alta: 6.5 }, LEVE = 9, REPROVA = 30, PROVA = 60000;      // SOBRA: com quanto trabalho ainda cabe subir para cada nível (a alta custa ~1,3 vez a média, e mais ainda em tela densa)
/* Veredito, para quem não escolheu o 3D: 'nao' se 3 janelas seguidas na Baixa têm 1 quadro em 20 acima de 30 ms; 'sim' com 60 s bons somados. Vale o primeiro que vier */
export function criaAuto(inicio) {
  let i = Math.max(0, ORDEM.indexOf(inicio)), l = [], soma = 0, ignora = ASSENTA, folga = 0, espera = FOLGA, subiu = false, ruins = 0, bom = 0, mau = 0, veredito = null; const zera = () => { l = []; soma = 0; };
  const muda = d => { i += d; subiu = d > 0; folga = ruins = 0; ignora = ASSENTA; return ORDEM[i]; };
  const julga = (p, ms, leve) => { if (!i && p > REPROVA && !leve) { if (++mau === 3) veredito ||= 'nao'; } else if (!i || p <= LENTO) { mau = 0; bom += ms; if (bom >= PROVA) veredito ||= 'sim'; } };
  return {
    veredito: () => veredito, nivel: () => ORDEM[i], espera: () => espera,
    /* ms = desde o quadro anterior · trabalho = ms que o 3D gastou de fato (o maior entre processador e placa), ou null se não dá para saber. Devolve o nível novo, ou null */
    quadro(ms, trabalho = null) {
      if (ms > 1000) { zera(); ignora = ASSENTA; return null; }      // a aba estava escondida
      if (ignora > 0) { ignora -= ms; return null; }
      l.push(ms); soma += ms; if (soma < JANELA) return null; const p = percentil(l, .95); folga += soma; julga(p, soma, trabalho !== null && trabalho < LEVE); zera();
      if (p > LENTO) { folga = 0; if (!i || trabalho !== null && trabalho < LEVE) return null; if (++ruins < 2 && p < PESSIMO) return null; if (subiu) espera = Math.min(FOLGA_MAX, espera * 2); return muda(-1); }
      ruins = 0; if (i === ORDEM.length - 1 || p > LISO || trabalho !== null && trabalho > SOBRA[ORDEM[i + 1]]) folga = 0; else if (folga >= espera) return muda(1);
      return null;
    },
  };
}

/* Quanto a placa de vídeo leva por quadro, em ms. Nem todo navegador deixa medir: aí ms() é null. A resposta chega alguns quadros depois, e nunca se espera por ela. */
export function criaCronometro(gl) {
  const X = gl.getExtension('EXT_disjoint_timer_query_webgl2'), fila = [], ult = []; let k = null, n = 0;
  return {
    comeca() { if (!X || fila.length > 3 || n++ % 6) return; k = gl.createQuery(); gl.beginQuery(X.TIME_ELAPSED_EXT, k); },      // um quadro em cada 6 basta, e perguntar também custa
    termina() {
      if (k) { gl.endQuery(X.TIME_ELAPSED_EXT); fila.push({ k, idade: 0 }); k = null; } if (!fila.length || ++fila[0].idade < 5) return;
      if (!gl.getQueryParameter(fila[0].k, gl.QUERY_RESULT_AVAILABLE)) { fila[0].idade = 0; return; }
      const q = fila.shift().k, ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; gl.deleteQuery(q); if (ms > 0 && ms < 1000) { ult.push(ms); if (ult.length > 15) ult.shift(); }
    },
    ms: () => ult.length < 5 ? null : percentil(ult, .5),
    descarta() { for (const f of fila) gl.deleteQuery(f.k); fila.length = 0; },
  };
}
