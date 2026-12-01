# Protótipo VR - Exposição Gradual (TCC)

Protótipo acadêmico de Realidade Virtual para navegador, desenvolvido como
Trabalho de Conclusão de Curso em Ciência da Computação.

O sistema simula cenários com cinco animais (cobra, rato, barata, aranha e sapo)
em cinco níveis progressivos de aproximação, com o objetivo de estudar
usabilidade, imersão, interação e percepção do usuário.

**Aviso:** este é um protótipo acadêmico. Não constitui tratamento médico ou
psicológico e não realiza diagnóstico.

## Tecnologias

HTML, CSS, JavaScript, A-Frame, Three.js e WebXR.

## Publicacao

O projeto e estatico: HTML, CSS, JavaScript e arquivos de midia, sem
servidor e sem etapa de build. Qualquer hospedagem de site estatico serve
(GitHub Pages, Vercel, Netlify, Cloudflare Pages).

Todos os caminhos do codigo sao **relativos**, entao o sistema funciona
tanto na raiz de um dominio quanto dentro de uma subpasta.

**HTTPS e obrigatorio** para o WebXR e para os sensores do celular. Todas
as opcoes acima fornecem HTTPS automaticamente; abrir por `http://` ou por
`file://` desliga o modo VR.

O arquivo `.nojekyll` existe para o GitHub Pages servir os arquivos como
estao, sem passar pelo Jekyll.

## Como executar

É necessário um servidor local (arquivos 3D não carregam abrindo o HTML
diretamente pelo sistema de arquivos).

```bash
python3 -m http.server 8000
```

Depois abra http://localhost:8000 no navegador.

## Estrutura atual

As paginas ficam na raiz, para os enderecos do site nao mudarem
(`.../cadastro.html`, `.../selecao.html`...). Estilos e scripts ficam em
pastas.

```
PAGINAS (raiz)
index.html         pagina inicial
cadastro.html      consentimento, cadastro e questionario de rastreio (4 passos)
selecao.html       escolha do estimulo, do nivel e do modo (tela ou VR Box)
vrbox.html         preparar o VR Box: controle, calibracao, ajuste das lentes
experiencia.html   cena 3D em A-Frame
final.html         questionario final de percepcao e tela de resultados
admin.html         area do pesquisador (acesso restrito): acompanhamento e exportacao

css/               um arquivo por pagina, mais base.css (comum a todas)

js/comum/          usados por mais de uma pagina
  dados.js           os 5 animais e os 5 niveis (fonte unica de verdade)
  pesquisa.js        textos do consentimento, campos e perguntas dos questionarios
  configuracao.js    endereco e chave PUBLICA do Supabase
  armazenamento.js   grava no navegador e envia ao Supabase (fila)
  joystick.js        le e calibra qualquer controle Bluetooth
  base.js            menu do celular e animacao de entrada

js/paginas/        o script de cada pagina
  inicio.js          os niveis da pagina inicial, lidos de dados.js
  cadastro.js        os 4 passos do cadastro
  selecao.js         escolha do estimulo e do nivel
  vrbox-entrada.js   preparo do VR Box
  final.js           questionario final
  resultados.js      regras da tela de resultados (perfil x comportamento)

js/cena/           a cena 3D (carregados por experiencia.html)
  experiencia.js     monta a cena, agenda as aparicoes e conduz a sessao
  cenarios.js        os quatro ambientes, superficies, obstaculos e entradas
  comportamentos.js  como cada especie se move (vida-animal) e a agenda
  metricas.js        calcula as metricas de cada nivel
  sons.js            os sons dos animais, tocados como acontecimentos
  animador.js        toca as animacoes que vem dentro do .glb
  descoberta.js      portas de armario
  controles.js       andar no celular (joystick de toque)
  painel.js          paineis de texto desenhados num canvas (usados no VR)
  console.js         o painel de comandos dentro do oculos
  vrbox.js           modo VR Box: tela dividida, mira, controle e marcha

OUTRAS PASTAS
assets/            modelos 3D (.glb) e sons (.wav); creditos em CREDITOS.md
supabase/          esquema.sql (tabelas), visoes.sql (planilhas de analise),
                   consultas.sql (consultas prontas e limpeza de testes),
                   limpeza.sql (manter um participante e apagar o resto)
ferramentas/       diagnostico e utilitarios (nao fazem parte do site):
                   teste-sistema.html, teste-banco.html, teste-sensor.html,
                   gerar-sons.py, reduzir-texturas.py, tcc-para-word.py
data/revisao/      busca e triagem da revisao de literatura
data/analytics/    plano da analise dos dados (ainda nao implementado)
docs/              relatorio dos testes tecnicos
latex/             o texto do TCC (main.tex e sections/)
```

## Cenarios

Os cinco niveis (nomes em `dados.js`): 1 Visualizacao Distante,
2 Aproximacao Moderada, 3 Movimento do Estimulo, 4 Proximidade Elevada e
5 Proximidade e Interacao.

Cada estimulo aparece no ambiente em que costuma ser visto:

| animal | cenario  | o que tem |
|--------|----------|-----------|
| Cobra  | Floresta | arvores, arbustos, troncos caidos, chao de terra e folhas |
| Barata | Cozinha  | piso ladrilhado, bancada, pia, armarios, geladeira, fogao, lixeira |
| Aranha | Sala     | sofa, mesa de centro, estante com televisao, tapete, luminaria |
| Rato   | Sala     | o mesmo cenario da aranha |
| Sapo   | Quintal  | gramado, muro, canteiro, tanque de agua, varal, arvores |

Todos sao construidos com primitivas do A-Frame em `cenarios.js`, sem
nenhum arquivo externo. Para acrescentar um cenario, escreva a funcao e
registre-a em `CENARIOS`, no fim do arquivo.

Dois padroes de chao (o ladrilho da cozinha e o solo organico da floresta
e do quintal) sao **pintados num canvas** e usados como textura repetida.
A primeira versao desenhava dezenas de pecas separadas para o mesmo
efeito; pintar uma vez e repetir custa um desenho em vez de noventa.

## Fluxo de navegacao

```
index.html -> cadastro.html -> selecao.html -> experiencia.html?animal=<id>&nivel=<n> -> final.html
                                     |
                                     +-> vrbox.html -> experiencia.html?...&vrbox=1 (dentro de um quadro)
```

A area do pesquisador (`admin.html`) fica fora desse fluxo; o link esta
no rodape da pagina inicial.

A escolha viaja pela URL, entao cada cenario pode ser aberto direto para
teste isolado. Exemplos:

```
experiencia.html?animal=cobra&nivel=1
experiencia.html?animal=aranha&nivel=4
```

Os identificadores validos estao em `dados.js`.

## Distancias dos niveis

Cada animal tem sua propria escala de distancias, porque os tamanhos
variam muito: a 7 metros, uma cobra de 1,2 m e visivel e uma barata de
5 cm ocupa menos de 2 pixels na tela.

Em `dados.js`, cada animal declara `distanciaLonge` (nivel 1) e
`distanciaPerto` (nivel 5); cada nivel declara uma `proporcao` entre as
duas. A funcao `distanciaDoNivel(animal, nivel)` faz a conta.

| animal | n1     | n2     | n3     | n4     | n5     |
|--------|--------|--------|--------|--------|--------|
| Cobra  | 5,50 m | 3,61 m | 3,61 m | 2,14 m | 1,30 m |
| Rato   | 3,20 m | 2,17 m | 2,17 m | 1,36 m | 0,90 m |
| Aranha | 2,60 m | 1,81 m | 1,81 m | 1,20 m | 0,85 m |
| Sapo   | 2,60 m | 1,81 m | 1,81 m | 1,20 m | 0,85 m |
| Barata | 1,90 m | 1,38 m | 1,38 m | 0,98 m | 0,75 m |

A camera inclinada 28 graus para baixo garante que o animal fique dentro
do campo de visao em todas as 25 combinacoes.

## Quantidade por nivel

O nivel diz a quantidade base; o animal ajusta com o campo
`fatorQuantidade` (`dados.js`). "Muitos" nao quer dizer a mesma coisa
para todo bicho: uma cozinha com 24 baratas e uma cena reconhecivel, uma
mata com 15 cobras de 1,4 m nao e. O nivel 1 ignora o fator — o primeiro
contato e sempre com UM animal, para todos os participantes.

| animal | fator | n1 | n2 | n3 | n4 | n5 |
|--------|-------|----|----|----|----|----|
| Barata | 1,6   | 1  | 5  | 10 | 16 | 24 |
| Rato   | 1     | 1  | 3  | 6  | 10 | 15 |
| Aranha | 1     | 1  | 3  | 6  | 10 | 15 |
| Sapo   | 1     | 1  | 3  | 6  | 10 | 15 |
| Cobra  | 0,5   | 1  | 2  | 3  | 5  | 8  |

## Aparicao dos animais

Nao ha procura. Parte dos animais ja esta na cena quando o nivel comeca;
os outros APARECEM em instantes combinados (o primeiro aos 4 s, os demais
ao longo dos 40 s seguintes), vindos de um elemento do cenario:

| animal | ja na cena | de onde aparece |
|--------|------------|-----------------|
| Cobra  | todas      | nao aparece: esta no chao da mata desde o inicio |
| Aranha | nenhuma nos niveis 1-2; 30% do 3 em diante | sai do aparador (a porta abre sozinha, com rangido), de tras dos quadros, da cortina e da tevê, ou desce do teto por um fio |
| Barata | metade     | de baixo dos armarios, de tras da geladeira, do fogao e da lixeira |
| Rato   | metade     | de baixo do sofa, da mesa, da estante; de tras da luminaria e do vaso |
| Sapo   | um terco   | vem pulando do fundo do quintal ou do tanque |

No nivel 1, o unico animal aparece (menos a cobra). Os pontos de entrada
estao em `cenarios.js` (`esconderijo` e `esconderijoNaSuperficie`, com a
lista de especies que podem sair de cada um). A agenda (componente
`agenda`, em `comportamentos.js`) conta o tempo de cena: com a aba em
segundo plano, ninguem aparece.

## Modelos 3D

Os modelos vao em `assets/models/`, no formato `.glb`, com o nome do `id`
do animal definido em `dados.js`:

```
assets/models/cobra.glb
assets/models/rato.glb
assets/models/barata.glb
assets/models/aranha.glb
assets/models/sapo.glb
```

Enquanto um arquivo nao existir, a cena mostra uma caixa provisoria com as
dimensoes reais do animal, e o console avisa qual arquivo falta.

Nao e preciso ajustar a escala do arquivo antes de usar: o codigo mede o
modelo e o redimensiona para o `tamanhoReal` (em metros) informado em
`dados.js`, alem de apoiar a base dele no chao. Se o animal aparecer de
costas ou de lado, ajuste o campo `rotacao` do mesmo arquivo.

O campo `medida` diz a qual dimensao o `tamanhoReal` se refere. O padrao
`'maior'` serve para a maioria dos modelos; use `'altura'`, `'largura'`
ou `'profundidade'` quando a pose do modelo nao acompanhar a forma do
animal (a cobra, por exemplo, vem empinada).

## Movimento

O componente `animador` (arquivo `animador.js`) toca as animacoes que ja
vem dentro do `.glb`. Basta um pedaco do nome: o modelo pode chamar de
`SnakeArmature|Snake_Idle`, e `Idle` encontra.

A animacao de ataque (`Attack`) so e usada no **bote**, nos niveis 4 e 5.
O bote depende do OLHAR: so conta enquanto a pessoa encara o animal (a
menos de 15 graus do centro da visao, a ate 4,5 m). Na metade do tempo
(`nivel.bote.observacao`, 5 s; no papel "atento", em 1 s) ele para e vira
para a pessoa (evento `encarado`); se ela desviar, a contagem cai e ele
volta ao que fazia. Completado o tempo, ele AVANCA de verdade na direcao
da camera, ate 40 cm dos pes (no maximo `perfil.bote` m: cobra 1,6;
aranha 1,8; sapo 2,2; rato e barata 2,4), segura, recua parte e sai de
perto. Nos niveis 1 a 3 nao ha ataque.

**Ate os pes** (niveis 4 e 5, `nivel.aosPes` em `dados.js`): de tempos
em tempos, `experiencia.js` (agendarIdasAosPes) manda um animal do chao
ate os pes da pessoa, preferindo o papel "aproximador" e quem esta a
frente dela. O destino e recalculado 4 vezes por segundo pela posicao
REAL da camera (se a pessoa anda, ele segue); ele para a `chegada` (35 cm
no nivel 4, 30 cm no 5), vira para ela, fica 2,5 a 5 s e vai embora.

**Passagem perto do rosto** (`nivel.passagemRosto`): a barata voa (clipe
`flying`, som `barata-voo.wav`) entrando por uma borda da imagem, passando
a 22-42 cm dos olhos e saindo pela outra, em direcao sorteada (esquerda,
direita, cima, baixo, diagonal), com curva, altura e velocidade variadas,
e pousa no chao adiante (ou atras da pessoa, se subiu). A aranha: do
teto, atravessa de lado no fio (pendulo) ou desce reto ate o chao; do
chao, sobe pelo fio ate o teto. Uma passagem por vez.

Durante a ida aos pes, o bote e a passagem, e enquanto o animal sai de
perto depois deles, ele fica marcado (`__foraDaRegra`) e sai das medidas
de distancia (metricas.js); tudo vira evento da sessao (`aos-pes`,
`bote`, `passagem-rosto`, `encarado`).

**Papeis**: cada copia recebe um papel (lento, rapido, hesitante,
errante, aproximador, atento; `PAPEIS` em `comportamentos.js`),
distribuidos em ordem embaralhada entre as copias, e ainda sorteia o seu
jeito (velocidade, pausas, curiosidade).

**Cobras**: na cobra, o papel muda o proprio modo de rastejar
(`MOVIMENTO_DA_COBRA`): velocidade (a rapida ~0,35 m/s, a lenta ~0,08),
frequencia e amplitude do serpenteio, curvatura do caminho (a errante
anda em arcos), pausas (a hesitante fica parada 5-10 s no inicio),
trecho e velocidade da animacao. A atenta entra em ALERTA (para, vira
para a pessoa, ergue a cabeca) quando a pessoa chega perto ou a cada
9-16 s. Cada copia comeca a animacao numa fase diferente (`animador`,
`fase`), para nao ondularem em compasso.

**Baratas nos armarios** (cozinha, niveis 2-5): ~30% das baratas (max. 8)
em ate 3 portas sorteadas: a primeira na frente da porta, as outras dentro
(estado `espreita`). Ao abrir a porta (evento `porta-aberta`), a da frente
pula no chao e corre; as de dentro saem uma a uma, cada uma com atraso,
direcao (leque a frente do armario), distancia e pressa proprios
(`portaAbriu` em `experiencia.js`). Baratas agendadas nao saem mais por
armario de porta fechada.

**Sapos**: corpo recolorido (material `Green` do modelo -> tons de
sapo-cururu, `animal.recolorir` em `dados.js`), fator de quantidade 1,6
(5/10/16/24 nos niveis 2-5), metade ja na cena, espalhados pelo quintal
todo (`posicoesEspalhadas`).

A troca de nivel acontece na mesma pagina (`trocarNivel`, em
`experiencia.js`): o modo VR (WebXR ou VR Box) e o som continuam.

O console (`console-flutuante`, em `console.js`) fica estacionado acima
da area principal do campo de visao, so com a fileira de botoes
aparecendo no alto. Quando a pessoa olha para cima (20 graus acima da
inclinacao de repouso), ou aponta para ele, desce suavemente para a
frente dela; quando volta a olhar para a frente (menos de 6 graus) e nao
esta apontando, sobe de novo. Ele mostra o animal, o nivel atual, a instrucao, o tempo do nivel
(componente `cronometro`: le o relogio do aparelho a cada quadro e, de
reserva, a cada meio segundo; zera e liga quando o nivel comeca), o ultimo desconforto e o
proximo nivel; o botao de avancar diz para onde leva ("Ir ao Nivel 3").
Tudo e atualizado a cada troca de nivel. A mensagem do nivel mora nele; o painel de
avisos (`aviso-flutuante`) so aparece para avisos curtos (desce por 3 s)
e para a preparacao do VR Box.

**Textura do painel.** O painel e os botoes sao desenhados num canvas
enviado a placa de video como textura. Quando o canvas muda de tamanho
(troca de arranjo ao entrar no VR, girar o celular), `console-cena` e
`painel-texto` criam uma textura nova: reaproveitar a antiga fazia a placa
recusar os envios (GL_INVALID_VALUE) e o painel congelava em "Nivel 1 de 5"
e "00:00", mesmo com os dados certos.

**Versao.** `VERSAO_DO_SISTEMA` (em `dados.js`) aparece pequena no canto
do painel. A cada publicacao, mude esse valor e o `?v=` dos arquivos nas
paginas HTML: assim o navegador baixa a versao nova em vez de usar a
copia guardada.

### Comportamento de cada copia

Todos os animais se movem, em todos os niveis, pelo componente
`vida-animal` (`comportamentos.js`): a barata corre e sobe pelas paredes,
armarios e teto; a aranha anda por paredes e teto e desce por um fio; o
rato anda, para, corre e se esconde sob os moveis; o sapo pula; a cobra
rasteja. O que muda entre os niveis:

- a **distancia do nivel** (`dados.js`): a menor distancia a que um
  animal chega da pessoa por conta propria. A pessoa pode chegar mais
  perto — e isso e medido;
- o **ritmo** (`ritmo` em `dados.js`): 0,6 e 0,75 nos niveis 1 e 2
  (mais devagar, pausas mais longas), 1 do nivel 3 em diante;
- a **quantidade**.

Ate 16 copias tocam a animacao do arquivo (`LIMITE_ANIMADOS`, em
`experiencia.js`); as demais andam do mesmo jeito, so com a respiracao.

No nivel 5, tocar um animal exige chegar a menos de 1 m dele e
seleciona-lo. Sem essa regra, no celular e no VR Box, so olhar para um
animal por 1,5 s contaria como toque.

### Modelos em uso

| arquivo    | tamanho | triangulos | texturas | animacoes usadas | animacoes no arquivo |
|------------|---------|------------|----------|------------------|----------------------|
| cobra.glb  | 3,82 MB | 4.380      | 5 x 512  | Animation        | Animation |
| aranha.glb | 0,43 MB | 2.712      | -        | Idle, Walk, Jump | + Attack, Death |
| sapo.glb   | 0,56 MB | 4.920      | -        | Idle, Jump       | + Attack, Death |
| rato.glb   | 0,53 MB | 4.004      | -        | Idle, Walk, Jump | + Run, Attack, Death |
| barata.glb | 0,52 MB | 576        | 1 x 512  | idle, walking    | + Attack, death, flying x2 |

Os cinco animais estao implementados.

A cobra teve as cinco texturas reduzidas de 1024x1024 para 512x512 com
`ferramentas/reduzir-texturas.py`: o arquivo caiu de 6,13 MB para 3,82 MB
e a memoria de video ocupada por ela caiu de cerca de 20 MB para 5 MB.

```bash
python3 ferramentas/reduzir-texturas.py assets/models/cobra.glb 512
```

O arquivo `cobra.glb` traz duas cobras; o codigo mostra so a primeira
(`umaArmacao`, em `dados.js`).

Os modelos anteriores (`cobra1.glb` e `rato1.glb`) foram retirados da
pasta porque nenhuma pagina os usava. Continuam no historico do Git, no
commit `6cd182b`, se um dia forem necessarios.

## Ferramentas de diagnostico

A pasta `ferramentas/` guarda paginas que ajudam no desenvolvimento, mas
nao fazem parte do sistema. Elas ficam separadas de proposito: o que o
participante usa e o que a pesquisadora usa tem publicos diferentes.

- `ferramentas/teste-sistema.html` — percorre as 25 combinacoes de animal
  e nivel, verifica se cada uma carrega, se o modelo foi dimensionado e
  apoiado corretamente, se o animal fica dentro do campo de visao, e mede
  os quadros por segundo. Gera um relatorio em texto pronto para o TCC.
  Vale rodar em cada aparelho que for usado nos testes com usuarios: os
  numeros de desempenho sao do aparelho, nao do sistema.
- `ferramentas/gerar-sons.py` — gera os sons provisorios.
- `ferramentas/teste-sensor.html` — verifica se um aparelho Bluetooth
  publica o servico padrao de frequencia cardiaca (0x180D), que e o unico
  que a Web Bluetooth consegue ler. Cintas toracicas costumam publicar;
  relogios de entrada costumam usar protocolo proprio. Precisa de HTTPS
  (ou localhost) e de Chrome ou Edge; nao funciona em iPhone.

### Resultado do teste com sensores

| Aparelho testado | Publica o servico 0x180D? | Legivel pelo navegador? |
|------------------|---------------------------|-------------------------|
| Relogio X-WATCH  | nao                       | nao                     |

O relogio conecta por Bluetooth normalmente e mede a frequencia cardiaca,
mas nao publica o servico padrao: transmite por protocolo proprio, legivel
apenas pelo aplicativo do fabricante. O mesmo vale para a maioria dos
relogios de entrada e para Apple Watch e Galaxy Watch.

Cintas toracicas (Polar H9/H10, Wahoo TICKR, Garmin HRM-Dual, Coospo,
Magene) implementam o perfil padrao e seriam legiveis diretamente.

O sistema em si **nao coleta** frequencia cardiaca. A linha existe no HUD
mostrando a ausencia de sensor. A coleta efetiva demandaria, alem do
hardware adequado, aprovacao em Comite de Etica em Pesquisa.

## Audio

Cada som e um ACONTECIMENTO (`sons.js`): toca uma vez, de onde esta o
animal que o produziu, quando ele faz aquilo. Nada toca em laco, alem do
ambiente.

| animal | som e momento |
|--------|---------------|
| Rato   | guincho ao parar (as vezes); unhas no piso ao correr |
| Barata | tique-tique das patas a cada arrancada |
| Sapo   | coaxar ao chegar e ao parar (as vezes); baque ao pousar |
| Cobra  | farfalhar de folhas ao rastejar; sibilo quando a pessoa chega perto |
| Aranha | nenhum (aranhas nao fazem som audivel); rangido da porta do aparador |

Os arquivos e volumes estao no campo `sons` de cada animal, em
`dados.js`. Os `.wav` sao gerados por `ferramentas/gerar-sons.py`
(sintese); para usar gravacoes reais, troque o arquivo mantendo o nome e
registre a origem em `assets/CREDITOS.md`.

O som comeca desligado: navegadores proibem tocar audio antes de a
pessoa interagir com a pagina. O botao "Som" liga, e a escolha vale para
os niveis seguintes.

## Metricas

Calculadas por `metricas.js`, dez vezes por segundo, so com tempo de
cena (aba em segundo plano nao conta) e so com os animais VISIVEIS:

| metrica | o que e |
|---------|---------|
| duracao, tempo_exposto | s de cena; s com algum animal visivel |
| distancia_minima, distancia_media | m, no plano do chao, ate o animal visivel mais proximo |
| aproximacao, afastamento | m que a PESSOA andou em direcao ao animal mais proximo / para longe (o movimento do animal nao conta) |
| recuos | episodios de afastamento de 15 cm ou mais |
| agitacao_media | graus por segundo de giro da cabeca (pelo quaternio, sem o salto de 180 graus) |
| tempo_olhando | fracao do tempo exposto com algum animal a menos de 30 graus do olhar |
| aparicoes, aparicoes_vistas, latencia_media | animais que surgiram, quantos foram olhados, tempo medio ate olhar |
| deslocamento | m percorridos |
| tocou, toques | toque no nivel 5 |
| desconforto, desconforto_maximo, relatos_desconforto | ultimo e maior autorrelato (0 a 10), quantos relatos |
| distancia_nivel, som_ligado, encerramento | contexto do nivel |

Nada e sorteado: sem dado, a metrica fica vazia (null). Se a pagina vai
para o segundo plano, fica gravado um resumo parcial ("interrompida");
se a pessoa volta, a medicao continua e o resumo final o substitui.

**Medidas extras** (evento `resumo-do-nivel`, gravado ao fechar o nivel;
a tabela `metricas` nao mudou):

| medida | o que e |
|--------|---------|
| tempo_de_costas | fracao do tempo com o animal mais proximo a mais de 100 graus da frente do olhar (de costas para ele) |
| tempo_alem_do_nivel | fracao do tempo mais perto de um animal do que a distancia do nivel (so a pessoa consegue) |
| desconforto_primeiro, desconforto_ultimo, desconforto_variacao | primeiro e ultimo relato do nivel; variacao = primeiro - ultimo (positiva = diminuiu), so com 2 relatos ou mais |
| rastreio_posicional | se o aparelho acompanha a posicao da cabeca (a altura variou mais de 2 cm); no computador, celular e VR Box nao |

**Contexto, nao comportamento**: `distancia_nivel`, `aparicoes`,
`som_ligado` e `encerramento` continuam gravados, mas sao decididos pelo
sistema; no JSON ficam em `contexto`, separados das metricas. `tocou` saiu
da analise (e `toques > 0`).

**Dispositivo**: no computador a cabeca gira pelo mouse e recuar e
apertar uma tecla; no celular e no VR Box o giro e o da cabeca e recuar e
usar o controle; so nos oculos o recuo e um passo. Agitacao, sobressalto,
recuos, aproximacao e afastamento se comparam DENTRO de cada dispositivo
(filtro e agregado por dispositivo no admin).

**Reacoes nos momentos-chave** (evento `reacao`, um por janela): quando
o animal chega aos pes (`pes`), da o bote (`bote`), passa perto do rosto
(`rosto`) ou a porta de um armario com baratas abre com a pessoa a ate
2 m dela (`armario`), o `metricas.js` mede `recuo_m`, `latencia_recuo_s`,
`deslocamento_m`, `abaixou_m`, `olhando`, `agitacao`, `agitacao_base`,
`sobressalto`, `distancia_min_m` e `desconforto` (relato ate 10 s
depois) e classifica: `recuou` (recuo >= 15 cm; no rosto, com rastreio
posicional, tambem cabeca 10 cm ou abaixar 8 cm), `desviou` (olhou menos de 30% da janela) ou
`permaneceu`. E descritivo, nao escore clinico. Sem rastreio posicional,
`deslocamento_m` e `abaixou_m` saem `null` (nao medidos), e nao 0.

**Indice de permanencia aos pes** (0 a 100, calculado no `admin.js`):
media de `1 - min(recuo/0,5 m, 1)`, `olhando` e `1` sem sobressalto (0
com). 100 = ficou, olhando, sem sobressalto. O desconforto fica de fora
(so existe quando relatado, o que tornaria os indices incomparaveis) e e
mostrado ao lado. Sem validacao clinica; compare dentro do mesmo
dispositivo.

**Faixa etaria**: idade em anos completos na data do consentimento, em
ate 19, 20 a 24, 25 a 29, 30 a 39, 40 ou mais, e "sem data".

## Realidade Virtual (WebXR)

A pagina detecta o suporte a WebXR e informa na barra superior. Quando ha
suporte, o botao do A-Frame no canto inferior direito entra no modo VR.

Dentro do oculos o HUD em HTML desaparece: o navegador mostra apenas a
cena 3D. Por isso a informacao essencial (nivel, instrucao, avancar e
sair) e reconstruida como objetos 3D, no bloco `#uiVR`. Os paineis sao
desenhados em canvas pelo componente `painel-texto` (`painel.js`), sem
depender de arquivo de fonte externo.

Os paineis ficam a esquerda de quem usa e sao filhos do rig: acompanham a
pessoa se ela andar, mas nao giram junto com a cabeca. Interface presa ao
rosto causa desconforto e tampa a cena.

A selecao dentro do oculos usa o raio dos controles de mao
(`laser-controls`, do proprio A-Frame) ou, sem controle, o olhar demorado.

Para andar dentro do oculos: o joystick do controle de mao (nos niveis
que permitem andar) ou o deslocamento fisico no espaco real. Nao ha
teleporte.

## VR Box (celular dentro de um oculos de papelao ou plastico)

A pagina `vrbox.html` prepara tudo antes de entrar: testa o controle
Bluetooth, calibra o joystick (empurrar para frente e para a direita),
liga ou desliga a marcha no lugar e ajusta a distancia entre as lentes.
A experiencia abre dentro de um quadro nessa pagina, para a tela cheia nao
cair a cada troca de nivel.

Dentro da caixa: a tela e dividida em duas (`vrbox.js`), seleciona-se com
o olhar demorado ou com qualquer botao do controle, e anda-se com o
joystick ou marchando no lugar (o celular percebe os passos).

Limites: no iPhone, controles Bluetooth comuns so mudam o volume e o
navegador nao os enxerga; o celular sabe para onde a pessoa olha, mas nao
onde ela esta, entao nao ha caminhar de verdade pelo comodo.

## Controles da cena

| Dispositivo | Olhar          | Andar     | Selecionar            |
|-------------|----------------|-----------|-----------------------|
| Computador  | arrastar mouse | W A S D   | clique                |
| Celular     | girar aparelho | controle circular no canto da tela | manter a mira no alvo |
| Oculos VR   | mover a cabeca | joystick do controle, ou andar no espaco fisico | raio do controle, ou olhar demorado |
| VR Box      | mover a cabeca | joystick do controle Bluetooth, ou marchar no lugar | olhar demorado, ou qualquer botao |

A camera fica a 1,6 m do chao (altura media dos olhos) e a velocidade de
caminhada e de cerca de 1,4 m/s, proxima da caminhada humana. Valores mais
altos causam desconforto em Realidade Virtual.

### Andar no celular

No computador existe teclado, e o A-Frame ja traz o `wasd-controls`. No
celular nao ha teclado nenhum: girar o aparelho olha em volta, mas nao
move ninguem do lugar — e sem andar nao da para explorar o ambiente nem
se aproximar dos animais.

O componente `andar-toque` (`controles.js`) desenha um controle circular
no canto de baixo. Arrastar o dedo a partir do centro anda naquela
direcao, como nos jogos de celular. Dois cuidados:

- a direcao e **relativa ao olhar**: empurrar para cima anda para onde a
  pessoa esta olhando, nao para o norte do mundo;
- o deslocamento e **aparado pelos limites do cenario** (declarados em
  `LIMITES`, no fim de `cenarios.js`), com 45 cm de folga, para ninguem
  atravessar parede.

O controle so aparece em aparelhos com tela sensivel ao toque.

## Pesquisa e dados

O participante passa pelo cadastro (`cadastro.html`) antes de qualquer
contato com o ambiente virtual: consentimento, dados basicos e o
**questionario de rastreio** (medo de 0 a 5 por animal e dez frases de
impacto, de 0 a 4, sobre o animal de maior nota). Os textos estao todos
em `pesquisa.js`, e sao os mesmos do TCC: o rastreio no Anexo A e o
questionario final no Apendice B.

Tudo e gravado primeiro no navegador e depois enviado ao Supabase
(`armazenamento.js`). Se a rede cair, nada se perde: o envio e tentado de
novo depois.

No fim, depois do questionario final, a tela de resultados mostra o
perfil declarado (medo por animal e somas do questionario) ao lado das
metricas de cada nivel, com frases geradas por regras fixas
(`resultados.js`). Nao e diagnostico.

No Supabase:

1. `supabase/esquema.sql` cria as sete tabelas e as regras de acesso
   (o site so pode INSERIR, nunca ler). Rode de novo sempre que o arquivo
   mudar; ele nao apaga nada.
2. `supabase/visoes.sql` cria, no esquema `analise`, as planilhas legiveis
   (participantes sem e-mail, sessoes, por animal, rastreio, questionario
   final e conferencia).
3. `supabase/consultas.sql` traz consultas prontas e, no fim, os comandos
   para apagar os dados de teste antes da coleta. `supabase/limpeza.sql`
   mantem UM participante (pelo codigo) e apaga todo o resto, em passos:
   ver, conferir, apagar (tudo ou nada) e, se quiser, renumerar.
4. `supabase/admin.sql` libera a LEITURA so para a conta administradora,
   usada pela area do pesquisador (abaixo).

### Area do pesquisador (`admin.html`)

Fluxo: participante faz a experiencia -> os dados sao gravados sozinhos
-> ficam no banco -> a pesquisadora entra em `admin.html` e acompanha.

**Como ativar (uma vez):**

1. Supabase -> Authentication -> Users -> Add user -> Create new user:
   seu e-mail e uma senha forte, com "Auto Confirm User".
2. Supabase -> Authentication -> Sign In / Providers: desligue
   "Allow new users to sign up" (ninguem cria conta pelo site).
3. SQL Editor -> cole `supabase/admin.sql` -> Run.
4. SQL Editor, trocando pelo seu e-mail:
   `insert into administradores (user_id) select id from auth.users where email = 'SEU_EMAIL_AQUI' on conflict do nothing;`
5. Abra `admin.html` e entre.

**Quem consegue ler:** so quem entrou com e-mail e senha E esta na tabela
`administradores`. A regra esta no banco (funcao `eh_admin()` e politicas
de leitura), entao alterar a pagina no navegador nao da acesso a nada. A
pagina nao altera nem apaga dados. A sessao fica so na aba
(sessionStorage) e acaba ao fechar a aba ou clicar em Sair.

**O que mostra** (com filtros de periodo, participante, animal, nivel,
faixa etaria e dispositivo):

- Visao geral: indicadores (inclusive o indice medio aos pes) e nove
  graficos (participantes por nivel, distancia minima, tempo de
  exposicao, desconforto, medo declarado, questionario final, reacoes
  nos momentos-chave, por faixa etaria e por dispositivo), cada um com
  "Ver tabela".
- Participantes e etapas: cadastro, rastreio, niveis 1 a 5 (concluido,
  iniciado ou nao feito) e questionario final de cada participante.
- Historico de sessoes, com as metricas gravadas, variacao do
  desconforto, tempo de costas e reacoes aos pes.
- Detalhe de um participante (clique na linha): perfil, rastreio,
  metricas por nivel, reacoes nos momentos-chave (tabela e frase
  descritiva, com o indice aos pes), relatos de desconforto,
  questionario final e as
  frases da tela de resultados. O e-mail fica oculto ate ser pedido.
- Exportar tudo (JSON): `exposicao_vr_tudo_AAAA-MM-DD.json`, um arquivo
  so, por participante (perfil, idade, faixa, medo, rastreio,
  questionario final, resumo) e, dentro, por sessao (contexto, metricas,
  extras, reacoes com indice aos pes, eventos); mais `definicoes` de cada
  medida e `agregados` por nivel, animal, dispositivo, faixa etaria e
  momento-chave. Sem
  e-mail e sem data de nascimento, a menos que a caixa seja marcada.
- Planilhas: `sessoes_e_metricas.csv`, `participantes.csv` e `eventos.csv`
  (separador `;`, virgula decimal, sem e-mail).

A pagina rele o banco a cada 20 s (pode desligar) e avisa quantos
registros novos chegaram. Os graficos sao SVG desenhados pelo
`admin.js`, sem biblioteca externa.

A chave do Supabase que fica no codigo e a **publica**
(`sb_publishable_...`). A chave secreta nunca entra em arquivo nenhum do
projeto.

