 # Créditos dos recursos

Registro de origem e licença de todo material de terceiros usado no
protótipo. Preencher **no momento do download** — reconstituir depois é
trabalhoso e às vezes impossível.

Este arquivo é a fonte para a seção de agradecimentos ou de recursos do
TCC. Licenças CC-BY **exigem** atribuição; CC0 não exige, mas citar é
honestidade acadêmica.

---

## Modelos 3D

Obtidos nas plataformas Poly Pizza e Sketchfab. Nenhum foi modelado neste
projeto. Na cobra e na barata, autor, licença e endereço também estão
gravados nos metadados do próprio `.glb` (campo `asset.extras`).

| animal | arquivo | título | autor | plataforma | licença | link |
|---|---|---|---|---|---|---|
| Rato | `assets/models/rato.glb` | Rat | Quaternius | Poly Pizza | CC0 1.0 (domínio público) | https://poly.pizza/m/iltq5bVNaV |
| Aranha | `assets/models/aranha.glb` | Spider | Quaternius | Poly Pizza | CC0 1.0 (domínio público) | https://poly.pizza/m/yRYJiAJyiM |
| Sapo | `assets/models/sapo.glb` | Frog | Quaternius | Poly Pizza | CC0 1.0 (domínio público) | https://poly.pizza/m/9Z2V8fpazF |
| Cobra | `assets/models/cobra.glb` | Snake attack Animations (Multiple) | Imagigoo | Sketchfab | CC BY 4.0 | https://sketchfab.com/3d-models/snake-attack-animations-multiple-83c4290cd4b648fd942d4bbc2280a3f6 |
| Barata | `assets/models/barata.glb` | Giant cockroach | Drillimpact | Sketchfab | CC BY 4.0 | https://sketchfab.com/3d-models/giant-cockroach-4b19ed8851f74c278eef835250a82896 |

Arquivos adicionados ao repositório em 16/09/2026.

**Atribuição exigida (CC BY 4.0):**

- "Snake attack Animations (Multiple)" by Imagigoo, licensed under CC BY 4.0
  (https://creativecommons.org/licenses/by/4.0/).
- "Giant cockroach" by Drillimpact, licensed under CC BY 4.0
  (https://creativecommons.org/licenses/by/4.0/).

Os modelos da Quaternius são CC0: não exigem atribuição, mas a autoria é
citada.

Alterações feitas no projeto:

- sapo: o material do corpo é recolorido em tempo de execução (tons de
  marrom-ocre), sem alterar o arquivo;
- barata: 576 triângulos e seis animações, das quais o projeto usa `idle`,
  `walking`, `Attack` e as de voo.

---

## Sons

Todos os arquivos em `assets/sounds/` são **sintetizados** pelo script
`ferramentas/gerar-sons.py`, escrito para este projeto. Não há material de
terceiros. Cada um imita o que o animal produz de fato:

| arquivo | o que imita |
|---|---|
| `cobra-sibilo.wav` | o sibilo (ar forçado, 3–9 kHz) |
| `cobra-rastejar.wav` | o corpo arrastando sobre folhas secas |
| `rato-guincho.wav` | guinchos curtos e agudos (2,8–4,5 kHz) |
| `rato-patas.wav` | unhas no piso de madeira, em galope |
| `barata-patas.wav` | o tique-tique fino das patas no azulejo |
| `sapo-coaxar.wav` | coaxar em duas notas, com ressonância do saco vocal |
| `sapo-pouso.wav` | o baque do pouso na grama |
| `porta-armario.wav` | o rangido da porta do aparador (de onde sai a aranha) |
| `ambiente.wav` | o rumor de fundo do cômodo |

A aranha não tem som próprio: aranhas não produzem som audível.

São aproximações por síntese. Gravações reais aumentariam o realismo:
para trocar, substitua o `.wav` mantendo o nome e registre aqui a origem e a
licença de cada arquivo, no mesmo formato dos modelos.

---

## Bibliotecas

| biblioteca | versão | licença | uso |
|---|---|---|---|
| A-Frame | 1.7.0 | MIT | cena 3D e WebXR |
| Three.js | (incluído no A-Frame) | MIT | renderização e áudio |

Os componentes `animador` e `painel-texto` foram escritos para este
projeto, sem dependência externa.
