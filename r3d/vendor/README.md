# Bibliotecas do 3D

| Arquivo | Origem | Mudança |
|---|---|---|
| `three.module.js`, `three.core.js` | pacote npm `three` **0.188.0**, pasta `build/` | nenhuma |
| `HDRLoader.js` | mesmo pacote, `examples/jsm/loaders/` | `from 'three'` virou `from './three.module.js'` |

Licença: MIT (`LICENSE-three.txt`). Ficam no repositório, com versão fixa, porque o jogo funciona offline e não tem etapa de build. Sem *import map*, o navegador não resolve `'three'`: por isso o caminho relativo.

Para atualizar, copie os mesmos arquivos da versão nova, refaça a troca e rode `node tests/camera3d.test.js`.
