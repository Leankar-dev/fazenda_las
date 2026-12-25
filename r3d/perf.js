/* r3d/perf.js — o painel de `?perf=1`: quanto custa cada quadro, duas vezes por segundo. */
import { percentil } from './qualidade.js';

export const quer = () => /[?&]perf=1\b/.test(location.search);
export function criaPerf(gl) {
  const o = document.createElement('pre'); o.id = 'perf3d'; o.setAttribute('aria-hidden', 'true'); document.body.appendChild(o);
  const e = gl.getExtension('WEBGL_debug_renderer_info'), placa = String(e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)).replace(/^ANGLE \([^,]+, (.+?)( \(0x[0-9A-F]+\))?( Direct3D.*)?(, .*)?\)$/i, '$1'), n = (x, c = 1) => x === null ? '–' : x.toFixed(c).replace('.', ',');
  let l = [], cpu = [], desde = 0, visto = null;
  return {
    /* ms = desde o quadro anterior · uso = ms do processador neste quadro · placaMs = da placa, ou null · m = medidas() · nivel = texto */
    quadro(ms, uso, placaMs, m, nivel) {
      l.push(ms); cpu.push(uso); if (l.length > 300) { l.shift(); cpu.shift(); } if ((desde += ms) < 500) return; desde = 0; const fim = l.slice(-60), media = fim.reduce((a, b) => a + b, 0) / fim.length, mem = performance.memory;
      visto = { fps: 1000 / media, p95: percentil(l, .95), cpu: percentil(cpu, .5), gpu: placaMs };
      o.textContent = `${n(visto.fps, 0)} fps · p95 ${n(visto.p95)} ms\nprocessador ${n(visto.cpu)} ms · placa ${n(placaMs)} ms\n${(m.triangulos / 1e6).toFixed(2).replace('.', ',')} mi triângulos · ${m.draws} draws\n${m.geometrias} geometrias · ${m.texturas} texturas${mem ? ` · ${Math.round(mem.usedJSHeapSize / 1048576)} MB` : ''}\n${nivel} · ${gl.drawingBufferWidth}×${gl.drawingBufferHeight}\n${placa}`;
    },
    visto: () => visto, descarta() { o.remove(); },
  };
}
