'use strict';
/* Abre em Node um GLB de assets3d/, com o GLTFLoader e os clipes de verdade, mas SEM texturas (o Node não decodifica imagem). Usado pelos testes do 3D. */
const fs = require('fs'), path = require('path'), { pathToFileURL } = require('url');
const R = path.join(__dirname, '..'), abre = f => import(pathToFileURL(path.join(R, 'r3d', f)).href), LISTA = JSON.parse(fs.readFileSync(path.join(R, 'assets3d/manifesto.json'), 'utf8')).modelos;
async function glb(nome) {
  const { GLTFLoader } = await abre('vendor/GLTFLoader.js'), { MeshoptDecoder } = await abre('vendor/meshopt_decoder.module.js');
  const b = fs.readFileSync(path.join(R, 'assets3d', LISTA[nome].arquivo)), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)), bin = b.subarray(20 + n);
  delete j.textures; delete j.images; delete j.samplers; j.materials = j.materials.map(({ name, doubleSided, pbrMetallicRoughness: { baseColorFactor, roughnessFactor } = {} }) => ({ name, doubleSided, pbrMetallicRoughness: { baseColorFactor, roughnessFactor } })); j.extensionsUsed = j.extensionsUsed.filter(e => !/texture|materials/.test(e)); j.extensionsRequired = (j.extensionsRequired || []).filter(e => !/texture|materials/.test(e));
  let t = Buffer.from(JSON.stringify(j)); t = Buffer.concat([t, Buffer.alloc((4 - t.length % 4) % 4, 32)]);
  const cab = Buffer.alloc(20); cab.writeUInt32LE(0x46546c67, 0); cab.writeUInt32LE(2, 4); cab.writeUInt32LE(20 + t.length + bin.length, 8); cab.writeUInt32LE(t.length, 12); cab.writeUInt32LE(0x4e4f534a, 16);
  const g = new GLTFLoader(); g.setMeshoptDecoder(MeshoptDecoder); const tudo = Buffer.concat([cab, t, bin]); return g.parseAsync(tudo.buffer.slice(tudo.byteOffset, tudo.byteOffset + tudo.length), '');
}
module.exports = { R, abre, LISTA, glb };
