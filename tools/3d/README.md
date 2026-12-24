# Ferramentas dos assets 3D

Geram tudo o que está em `assets3d/`. O jogo **não** depende desta pasta.

## Ver os modelos

```
cd tools/3d && npm install
node servidor.mjs            # abre http://localhost:8123/tools/3d/vitrine.html
```

A vitrine mostra a fazenda montada ou um modelo por vez (menu no canto). Endereços úteis: `?m=vaca&clipe=walk`, `?noite`, `?semcapim`.

## Gerar de novo

Precisa de Python 3.13 com `pip install bpy pillow scipy scikit-image`. Os geradores escrevem os GLB crus em `FAZENDA3D_OUT`; use uma pasta fora do repositório.

```
python cc0.py baixar         # texturas e modelos CC0 do Poly Haven (~80 MB, em FAZENDA3D_CACHE)
python cc0.py modelos && python cc0.py terreno
python bichos.py             # aceita nomes: python bichos.py vaca porco
python aves.py               # aves, peixes e insetos
python natureza.py           # árvores, plantações, brejo e capim
python construcoes.py        # casa, cercas, cochos, ferramentas
python pessoas.py            # precisa do MPFB2 e dos assets do MakeHuman (FAZENDA3D_MPFB e FAZENDA3D_MH)
node otimiza.mjs <pasta crua> ../../assets3d
```

A pasta crua pode ter só os modelos que mudaram: os outros continuam no manifesto.

As folhas 2D do esquilo e do macaco-prego são fotos destes modelos. Depois de mudar um dos dois:

```
node sprites.mjs              # escreve assets/animais/esquilo e assets/animais/macaco (usa o Chrome instalado)
```

Para mudar uma espécie, edite a tabela dela (`B` em `bichos.py`, `A` e `PX` em `aves.py`, `ARV` em `natureza.py`).
