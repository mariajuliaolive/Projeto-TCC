 # Créditos dos recursos

Registro de origem e licença de todo material de terceiros usado no
protótipo. Preencher **no momento do download** — reconstituir depois é
trabalhoso e às vezes impossível.

Este arquivo é a fonte para a seção de agradecimentos ou de recursos do
TCC. Licenças CC-BY **exigem** atribuição; CC0 não exige, mas citar é
honestidade acadêmica.

---

## Modelos 3D

### Barata — `assets/models/barata.glb`

| campo | valor |
|---|---|
| Título | American cockroach |
| Autor | rstr_tv |
| Origem | Sketchfab |
| Link | https://sketchfab.com/3d-models/american-cockroach-7c26fbd1de9443cf89b6f9f02ddcf015 |
| Licença | *(a confirmar na página de download)* |
| Baixado em | *(preencher)* |

Modelo de 576 triângulos com textura 512x256 — o mais leve do conjunto.
Traz seis animações, das quais o projeto usa apenas `idle` e `walking`.

### Cobra — `assets/models/cobra.glb`

| campo | valor |
|---|---|
| Título | *(preencher)* |
| Autor | *(preencher)* |
| Origem | *(preencher)* |
| Link | *(preencher)* |
| Licença | *(preencher)* |

### Rato — `assets/models/rato.glb`

| campo | valor |
|---|---|
| Título | *(preencher)* |
| Autor | *(preencher)* |
| Origem | *(preencher)* |
| Link | *(preencher)* |
| Licença | *(preencher)* |

Obs.: a textura original deste modelo foi reduzida de 2048x2048 para
512x512 pixels, para viabilizar o uso em dispositivos móveis. O arquivo
passou de 5,03 MB para 0,31 MB.

### Aranha — `assets/models/aranha.glb`

| campo | valor |
|---|---|
| Título | *(preencher)* |
| Autor | *(preencher)* |
| Origem | *(preencher)* |
| Link | *(preencher)* |
| Licença | *(preencher)* |

### Sapo — `assets/models/sapo.glb`

| campo | valor |
|---|---|
| Título | *(preencher)* |
| Autor | *(preencher)* |
| Origem | *(preencher)* |
| Link | *(preencher)* |
| Licença | *(preencher)* |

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
