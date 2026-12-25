'use strict';
/* O manifesto.json contra os arquivos de assets3d/, em Node puro:   node tests/manifesto3d.test.js
   O jogo confia no manifesto (nome, clipes, nós): um GLB refeito sem atualizar a lista só apareceria como bicho parado ou modelo sumido. */
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const R = path.join(__dirname, '../assets3d'), { modelos } = JSON.parse(fs.readFileSync(path.join(R, 'manifesto.json'), 'utf8'));
const le = f => { const b = fs.readFileSync(path.join(R, f)); assert.strictEqual(b.toString('latin1', 0, 4), 'glTF', f); assert.strictEqual(b.readUInt32LE(8), b.length, f + ': arquivo cortado'); return { b, j: JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12))) }; };
const anda = (d, o = []) => { for (const n of fs.readdirSync(path.join(R, d))) { const p = path.posix.join(d, n); fs.statSync(path.join(R, p)).isDirectory() ? anda(p, o) : o.push(p); } return o; };

test('todo GLB está no manifesto, uma vez só, e todo item do manifesto tem o seu GLB (caixa das letras incluída)', () => {
  const tem = anda('').filter(f => f.endsWith('.glb')).sort(), cita = Object.values(modelos).map(m => m.arquivo).sort(); assert.deepStrictEqual(cita, tem); assert.ok(tem.length > 100);
  for (const [nome, m] of Object.entries(modelos)) assert.strictEqual(m.arquivo, m.categoria + '/' + nome + '.glb', nome);
});
test('tamanho, triângulos e clipes (nome e duração) são os do arquivo', () => {
  for (const [nome, m] of Object.entries(modelos)) {
    const { b, j } = le(m.arquivo); assert.ok(Math.abs(b.length / 1024 - m.kb) <= 1.01, `${nome}: ${m.kb} KB no manifesto, ${(b.length / 1024).toFixed(1)} no arquivo`);
    let tris = 0; const visita = i => { const n = j.nodes[i]; if (n.mesh !== undefined) for (const p of j.meshes[n.mesh].primitives) tris += j.accessors[p.indices !== undefined ? p.indices : p.attributes.POSITION].count / 3; (n.children || []).forEach(visita); }; j.scenes[j.scene || 0].nodes.forEach(visita); assert.strictEqual(tris, m.tris, nome + ': triângulos');
    const clipes = Object.fromEntries((j.animations || []).map(a => [a.name, Math.max(...a.samplers.map(s => j.accessors[s.input].max[0]))])); assert.deepStrictEqual(Object.keys(clipes).sort(), Object.keys(m.clipes || {}).sort(), nome + ': clipes');
    for (const k in clipes) assert.ok(Math.abs(clipes[k] - m.clipes[k]) < .06, `${nome}.${k}: ${m.clipes[k]} s no manifesto, ${clipes[k]} no arquivo`);
  }
});
test('nenhum GLB busca arquivo de fora: abre offline e não depende de outro servidor', () => {
  for (const m of Object.values(modelos)) { const { j } = le(m.arquivo); for (const x of [...(j.buffers || []), ...(j.images || [])]) assert.ok(!x.uri || x.uri.startsWith('data:'), m.arquivo + ': ' + x.uri); }
});
