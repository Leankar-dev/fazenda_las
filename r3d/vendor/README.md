# Bibliotecas do 3D

| Arquivo | Origem | Mudança |
|---|---|---|
| `three.module.js`, `three.core.js` | pacote npm `three` **0.188.0**, pasta `build/` | nenhuma |
| `HDRLoader.js` | mesmo pacote, `examples/jsm/loaders/` | `from 'three'` virou `from './three.module.js'` |
| `GLTFLoader.js` | mesmo pacote, `examples/jsm/loaders/` | `'three'` e `'../utils/…'` viraram caminhos desta pasta |
| `BufferGeometryUtils.js`, `SkeletonUtils.js` | mesmo pacote, `examples/jsm/utils/` | a mesma troca de `'three'` |
| `meshopt_decoder.module.js`, `meshopt_simplifier.module.js` | mesmo pacote, `examples/jsm/libs/` (projeto meshoptimizer, MIT, © Arseny Kapoulkine) | nenhuma |

Licença: MIT (`LICENSE-three.txt`). Ficam no repositório, com versão fixa, porque o jogo funciona offline e não tem etapa de build. Sem *import map*, o navegador não resolve `'three'`: por isso o caminho relativo.

Para atualizar, copie os mesmos arquivos da versão nova, refaça a troca e rode `node tests/camera3d.test.js` e `node tests/construcoes3d.test.js`.
