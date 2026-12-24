/* Comprime os GLB crus (WebP + meshopt) e escreve o manifesto.   uso: node otimiza.mjs <pasta crua> <pasta final>
   Por que meshopt e não Draco: descomprime ~10x mais rápido, comprime também as animações e o decodificador tem ~30 KB. */
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO, getBounds } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, resample, textureCompress, meshopt, weld } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
const [, , ENTRA, SAI] = process.argv; if (!ENTRA || !SAI) { console.error('uso: node otimiza.mjs <crua> <final>'); process.exit(2); }
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const LADO = { bichos: 1024, pessoas: 1024, construcoes: 1024, aves: 1024, natureza: 1024, objetos: 512, peixes: 512, plantacoes: 512, insetos: 256 };   // teto da textura de cor
const man = { versao: 1, escala: '1 tile = 1,1 m; frente = +Z; cima = +Y; origem = chão no centro da base', modelos: {} }; let total = 0;
const VELHO = path.join(SAI, 'manifesto.json'); if (fs.existsSync(VELHO)) for (const [n, m] of Object.entries(JSON.parse(fs.readFileSync(VELHO, 'utf8')).modelos)) if (fs.existsSync(path.join(SAI, m.arquivo))) man.modelos[n] = m;      // a pasta crua pode ter só o que mudou: os outros modelos ficam como estão
for (const cat of Object.keys(LADO)) {
  const d = path.join(ENTRA, cat); if (!fs.existsSync(d)) continue; fs.mkdirSync(path.join(SAI, cat), { recursive: true });
  for (const f of fs.readdirSync(d).filter(f => f.endsWith('.glb')).sort()) {
    const nome = f.slice(0, -4), doc = await io.read(path.join(d, f)), r = doc.getRoot(), T = cat === 'construcoes' && !['casa', 'emporio'].includes(nome) ? 512 : LADO[cat], pq = T >= 1024 ? T / 2 : T;
    const b = getBounds(r.getDefaultScene() || r.listScenes()[0]);
    for (const m of r.listMaterials()) if (m.getAlphaMode() === 'MASK') m.setAlphaCutoff(.45);
    await doc.transform(dedup(), weld(), resample(), prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /baseColor/i, resize: [T, T], quality: 84 }), textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /normal|metallicRoughness|occlusion/i, resize: [pq, pq], quality: 80 }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
    const saida = path.join(SAI, cat, f); await io.write(saida, doc); const bytes = fs.statSync(saida).size; total += bytes; let tris = 0;
    for (const m of r.listMeshes()) for (const p of m.listPrimitives()) tris += (p.getIndices() || p.getAttribute('POSITION')).getCount() / 3;
    const j = path.join(d, nome + '.json'), extra = fs.existsSync(j) ? JSON.parse(fs.readFileSync(j, 'utf8')) : {}; delete extra.arquivo;
    man.modelos[nome] = { categoria: cat, arquivo: cat + '/' + f, kb: Math.round(bytes / 1024), tris: Math.round(tris), dim_m: [0, 1, 2].map(i => +(b.max[i] - b.min[i]).toFixed(2)), nos: r.listNodes().filter(n => n.getMesh()).map(n => n.getName()), clipes: r.listAnimations().map(a => a.getName()), ...extra };
  }
}
const te = path.join(ENTRA, 'terreno');
if (fs.existsSync(te)) { const o = path.join(SAI, 'terreno'); fs.mkdirSync(o, { recursive: true }); for (const f of fs.readdirSync(te)) { const s = f.endsWith('.jpg') ? path.join(o, f.replace('.jpg', '.webp')) : path.join(o, f); if (f.endsWith('.jpg')) await sharp(path.join(te, f)).webp({ quality: 82 }).toFile(s); else fs.copyFileSync(path.join(te, f), s); total += fs.statSync(s).size; } }
const ORDEM = Object.keys(LADO), ch = ([n, m]) => ORDEM.indexOf(m.categoria) + ' ' + m.arquivo; man.modelos = Object.fromEntries(Object.entries(man.modelos).sort((a, b) => ch(a) < ch(b) ? -1 : 1));
fs.writeFileSync(path.join(SAI, 'manifesto.json'), JSON.stringify(man, null, 1)); console.log(Object.keys(man.modelos).length + ' modelos, ' + (total / 1048576).toFixed(1) + ' MB');
