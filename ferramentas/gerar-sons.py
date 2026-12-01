#!/usr/bin/env python3
"""
Gera os arquivos de som do projeto, por síntese.

Por que existem: os sons definitivos devem vir de um banco com
licença adequada (Freesound.org, por exemplo). Enquanto eles não
chegam, estes arquivos sintetizados permitem avaliar o sistema de
áudio — volume, espacialização, ritmo — sem depender de download.

É a mesma ideia da caixa provisória que aparece quando o modelo 3D
ainda não existe: primeiro o comportamento, depois o conteúdo.

Para substituir por sons reais, basta trocar o arquivo .wav
mantendo o nome. Nenhum código precisa mudar.

Uso:  python3 ferramentas/gerar-sons.py
"""

import math
import random
import struct
import wave
import os

random.seed(7)   # mesma semente = mesmo resultado toda vez

PASTA = os.path.join(os.path.dirname(__file__), '..', 'assets', 'sounds')


# ---------------------------------------------------------------
# Utilitários
# ---------------------------------------------------------------

def salvar(nome, amostras, taxa):
    """Grava uma lista de números entre -1 e 1 como arquivo WAV."""
    caminho = os.path.join(PASTA, nome)
    with wave.open(caminho, 'w') as arquivo:
        arquivo.setnchannels(1)       # mono
        arquivo.setsampwidth(2)       # 16 bits por amostra
        arquivo.setframerate(taxa)
        dados = b''.join(
            struct.pack('<h', int(max(-1.0, min(1.0, v)) * 32767))
            for v in amostras
        )
        arquivo.writeframes(dados)
    print(f'{nome:16} {len(amostras)/taxa:5.1f}s  {os.path.getsize(caminho)//1024:4} KB')


def passa_baixa(amostras, corte, taxa):
    """Suaviza o som, tirando as frequências agudas.
    Filtro de um polo: cada amostra é uma mistura da anterior
    com a atual. Quanto maior o peso da anterior, mais suave."""
    peso = math.exp(-2 * math.pi * corte / taxa)
    saida, anterior = [], 0.0
    for v in amostras:
        anterior = v * (1 - peso) + anterior * peso
        saida.append(anterior)
    return saida


def passa_alta(amostras, corte, taxa):
    """O contrário: tira os graves, deixa os agudos."""
    baixas = passa_baixa(amostras, corte, taxa)
    return [v - b for v, b in zip(amostras, baixas)]


def envelope(amostras, subida, descida, taxa):
    """Faz o som nascer e morrer suavemente, em vez de estalar.
    Um som que começa de repente produz um clique audível."""
    n = len(amostras)
    n_sub = max(1, int(subida * taxa))
    n_des = max(1, int(descida * taxa))
    saida = []
    for i, v in enumerate(amostras):
        if i < n_sub:
            ganho = i / n_sub
        elif i > n - n_des:
            ganho = (n - i) / n_des
        else:
            ganho = 1.0
        saida.append(v * ganho)
    return saida


def silencio(segundos, taxa):
    return [0.0] * int(segundos * taxa)


def ruido(segundos, taxa):
    return [random.uniform(-1, 1) for _ in range(int(segundos * taxa))]


def normalizar(amostras, pico=0.9):
    maior = max(abs(v) for v in amostras) or 1.0
    return [v / maior * pico for v in amostras]


# ---------------------------------------------------------------
# AMBIENTE — o "silêncio" de um quarto fechado
#
# Nenhum ambiente real é mudo. Há sempre um rumor de fundo: ar,
# rua distante, a própria casa. Sem isso a cena soa morta, e a
# ausência de som chama mais atenção que um som discreto.
# ---------------------------------------------------------------

def gerar_ambiente(taxa=11025, duracao=8.0):
    base = ruido(duracao, taxa)
    base = passa_baixa(base, 320, taxa)      # só o rumor grave
    base = passa_baixa(base, 320, taxa)      # duas vezes = mais abafado
    base = normalizar(base, 0.5)

    # um zumbido muito leve, como o de um aparelho ligado longe
    n = len(base)
    saida = []
    for i in range(n):
        t = i / taxa
        zumbido = 0.05 * math.sin(2 * math.pi * 84 * t)
        # variação lenta de intensidade, para não soar mecânico
        respiracao = 0.85 + 0.15 * math.sin(2 * math.pi * 0.08 * t)
        saida.append((base[i] * 0.5 + zumbido) * respiracao)

    # as pontas se encontram na repetição: suaviza para não estalar
    return envelope(saida, 0.6, 0.6, taxa)


# ---------------------------------------------------------------
# RESSONADOR (filtro passa-faixa)
#
# Um corpo que vibra — a garganta do sapo, a madeira da porta —
# reforça algumas frequências e apaga as outras. O ressonador
# imita isso: deixa passar uma faixa em volta de "centro". Quanto
# maior o "q", mais estreita a faixa e mais "afinado" o som.
# (Filtro biquadrático passa-faixa, na forma de R. Bristow-
# Johnson, "Audio EQ Cookbook".)
# ---------------------------------------------------------------

def ressonador(amostras, centro, q, taxa):
    w = 2 * math.pi * centro / taxa
    alfa = math.sin(w) / (2 * q)
    b0, b1, b2 = alfa, 0.0, -alfa
    a0, a1, a2 = 1 + alfa, -2 * math.cos(w), 1 - alfa
    b0, b1, b2, a1, a2 = b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0
    x1 = x2 = y1 = y2 = 0.0
    saida = []
    for x in amostras:
        y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
        x2, x1, y2, y1 = x1, x, y1, y
        saida.append(y)
    return saida


def somar(*listas):
    n = max(len(l) for l in listas)
    return [sum(l[i] if i < len(l) else 0.0 for l in listas) for i in range(n)]


def estalo(taxa, duracao, grave, agudo, ganho):
    """Um clique seco: ruído curtíssimo, só na faixa pedida."""
    e = ruido(duracao, taxa)
    e = passa_alta(e, grave, taxa)
    e = passa_baixa(e, agudo, taxa)
    e = envelope(e, 0.0005, duracao * 0.9, taxa)
    return normalizar(e, ganho)


def colar(saida, trecho, inicio, taxa):
    """Soma "trecho" em "saida" a partir de "inicio" segundos."""
    p = int(inicio * taxa)
    if p + len(trecho) > len(saida):
        saida.extend([0.0] * (p + len(trecho) - len(saida)))
    for i, v in enumerate(trecho):
        saida[p + i] += v


# ---------------------------------------------------------------
# SONS DOS ANIMAIS
#
# Cada arquivo é UM acontecimento, curto e sem silêncio sobrando:
# o código toca uma vez, quando o animal faz aquilo (ver sons.js
# e o campo "sons" de cada animal em dados.js). Nada toca em laço.
#
# A aranha não tem arquivo: aranhas não produzem som audível. O
# que se ouve quando ela aparece é a porta do aparador.
# ---------------------------------------------------------------

def gerar_cobra_sibilo(taxa=22050):
    """O sibilo da cobra é ar forçado pela glote: um chiado largo,
    concentrado entre 3 e 9 kHz, com ataque rápido e fim
    arrastado, e um leve pulsar de quem expira com força."""
    n = int(1.2 * taxa)
    chiado = ruido(1.2, taxa)
    chiado = passa_alta(chiado, 2800, taxa)
    chiado = passa_baixa(chiado, 9000, taxa)
    pulsar = [0.8 + 0.2 * math.sin(2 * math.pi * 6 * i / taxa) for i in range(n)]
    chiado = [c * p for c, p in zip(chiado, pulsar)]
    chiado = envelope(chiado, 0.04, 0.5, taxa)
    return normalizar(chiado, 0.8)


def gerar_cobra_rastejar(taxa=22050):
    """O corpo da cobra arrastando sobre folhas secas: estalidos
    miúdos e esparsos, mais densos no meio do movimento."""
    saida = [0.0] * int(1.4 * taxa)
    t = 0.0
    while t < 1.3:
        densidade = math.sin(math.pi * t / 1.3)            # cresce e some
        colar(saida, estalo(taxa, random.uniform(0.004, 0.012), 1200, 6000,
                            random.uniform(0.15, 0.5) * (0.3 + densidade)), t, taxa)
        t += random.uniform(0.008, 0.05) / (0.3 + densidade)
    return normalizar(envelope(saida, 0.1, 0.25, taxa), 0.5)


def gerar_rato_guincho(taxa=22050):
    """Guinchos de rato: dois ou três chilreios agudos e curtos, com
    o tom subindo e descendo (2,8 a 4,5 kHz) e harmônicos fracos."""
    def chilreio(duracao, f_inicio, f_pico, f_fim):
        n = int(duracao * taxa)
        fase, saida = 0.0, []
        for i in range(n):
            x = i / n
            # sobe até o pico no primeiro terço e desce depois
            f = (f_inicio + (f_pico - f_inicio) * (x / 0.35) if x < 0.35
                 else f_pico + (f_fim - f_pico) * ((x - 0.35) / 0.65))
            f *= 1 + 0.015 * math.sin(2 * math.pi * 38 * i / taxa)  # tremor
            fase += 2 * math.pi * f / taxa
            saida.append(math.sin(fase) + 0.25 * math.sin(2 * fase)
                         + 0.08 * math.sin(3 * fase))
        return envelope(saida, 0.008, duracao * 0.45, taxa)

    saida = [0.0] * int(0.6 * taxa)
    colar(saida, normalizar(chilreio(0.10, 2900, 4300, 3400), 0.7), 0.02, taxa)
    colar(saida, normalizar(chilreio(0.075, 3100, 4500, 3600), 0.55), 0.17, taxa)
    colar(saida, normalizar(chilreio(0.12, 2800, 4100, 3000), 0.65), 0.30, taxa)
    return normalizar(saida, 0.75)


def gerar_rato_patas(taxa=22050):
    """Rato correndo num piso de madeira: unhas batendo em grupos de
    quatro (o galope), uns 10 grupos por segundo, com um baque surdo
    de leve a cada passada."""
    saida = [0.0] * int(0.9 * taxa)
    t = 0.02
    while t < 0.8:
        for k in range(4):
            colar(saida, estalo(taxa, 0.004, 2200, 8000, random.uniform(0.3, 0.55)),
                  t + k * random.uniform(0.012, 0.02), taxa)
        baque = [math.sin(2 * math.pi * 140 * i / taxa) * math.exp(-i / (0.012 * taxa))
                 for i in range(int(0.03 * taxa))]
        colar(saida, [b * 0.25 for b in baque], t, taxa)
        t += random.uniform(0.085, 0.11)
    return normalizar(envelope(saida, 0.01, 0.15, taxa), 0.6)


def gerar_barata_patas(taxa=22050):
    """Barata correndo no azulejo: um tique-tique finíssimo e rápido
    das patas (seis, e leves), quase um chiado, só nos agudos."""
    saida = [0.0] * int(0.6 * taxa)
    t = 0.0
    while t < 0.55:
        colar(saida, estalo(taxa, 0.002, 4500, 10000, random.uniform(0.2, 0.6)), t, taxa)
        t += random.uniform(0.012, 0.03)
    return normalizar(envelope(saida, 0.02, 0.2, taxa), 0.45)


def gerar_sapo_coaxar(taxa=22050):
    """Coaxar: duas notas curtas ("crô-crô"), cada uma um trem de
    pulsos da garganta (uns 80 por segundo) passando pelas
    ressonâncias do saco vocal, perto de 600 Hz e de 1,5 kHz."""
    def nota(duracao, pulsos_por_s):
        n = int(duracao * taxa)
        trem = [0.0] * n
        t = 0.0
        while t < duracao:
            p = int(t * taxa)
            if p < n:
                trem[p] = 1.0
            t += (1.0 / pulsos_por_s) * random.uniform(0.93, 1.07)
        corpo = somar(ressonador(trem, 620, 7, taxa),
                      [v * 0.6 for v in ressonador(trem, 1500, 6, taxa)],
                      [v * 0.4 for v in ressonador(trem, 310, 4, taxa)])
        return envelope(corpo, 0.015, duracao * 0.35, taxa)

    saida = [0.0] * int(1.1 * taxa)
    colar(saida, normalizar(nota(0.22, 78), 0.8), 0.02, taxa)
    colar(saida, normalizar(nota(0.28, 84), 0.85), 0.36, taxa)
    return normalizar(saida, 0.85)


def gerar_sapo_pouso(taxa=22050):
    """O sapo pousando na grama: um baque grave e curto."""
    n = int(0.12 * taxa)
    baque = [math.sin(2 * math.pi * (95 - 40 * i / n) * i / taxa) * math.exp(-i / (0.025 * taxa))
             for i in range(n)]
    capim = estalo(taxa, 0.03, 1500, 5000, 0.12)
    return normalizar(somar(baque, capim), 0.6)


def gerar_porta_armario(taxa=22050):
    """A porta do aparador abrindo: o rangido da dobradiça (atrito
    que prende e solta, cada vez mais rápido e depois mais lento,
    pela madeira que ressoa) e um toque leve no fim."""
    duracao = 0.85
    n = int(duracao * taxa)
    trem = [0.0] * n
    t = 0.0
    while t < duracao - 0.12:
        x = t / (duracao - 0.12)
        taxa_atrito = 28 + 45 * math.sin(math.pi * x)       # 28 → 73 → 28 por s
        p = int(t * taxa)
        trem[p] = random.uniform(0.6, 1.0)
        t += 1.0 / taxa_atrito * random.uniform(0.9, 1.1)
    madeira = somar(ressonador(trem, 850, 9, taxa),
                    [v * 0.7 for v in ressonador(trem, 1900, 10, taxa)],
                    [v * 0.35 for v in ressonador(trem, 3300, 12, taxa)])
    madeira = envelope(madeira, 0.03, 0.1, taxa)
    toque = estalo(taxa, 0.03, 300, 2500, 0.5)
    saida = normalizar(madeira, 0.75)
    colar(saida, toque, duracao - 0.08, taxa)
    return normalizar(saida, 0.75)

def gerar_barata_voo(taxa=22050):
    """Barata voando perto do rosto: o zumbido grosso e trepidante
    das asas. As asas batem algumas dezenas de vezes por segundo, e
    cada batida é um sopro de ruído grave; o conjunto é modulado
    nessa frequência, com o tom subindo e descendo um pouco, como
    quem passa e vai embora."""
    duracao = 1.3
    n = int(duracao * taxa)
    base = ruido(duracao, taxa)
    corpo = ressonador(base, 380, 2.2, taxa)
    brilho = ressonador(base, 1150, 3.0, taxa)
    saida = []
    fase = 0.0
    for i in range(n):
        t = i / taxa
        batida = 28 + 5 * math.sin(2 * math.pi * 0.7 * t)   # asas: 23 a 33 Hz
        fase += 2 * math.pi * batida / taxa
        asa = 0.5 + 0.5 * math.sin(fase)
        asa = asa ** 2.2
        saida.append((corpo[i] * 0.8 + brilho[i] * 0.35) * asa)
    saida = passa_alta(saida, 120, taxa)
    return normalizar(envelope(saida, 0.12, 0.45, taxa), 0.6)



# ---------------------------------------------------------------

if __name__ == '__main__':
    os.makedirs(PASTA, exist_ok=True)
    print('Gerando sons em assets/sounds/\n')

    salvar('ambiente.wav',        gerar_ambiente(),        11025)
    salvar('cobra-sibilo.wav',    gerar_cobra_sibilo(),    22050)
    salvar('cobra-rastejar.wav',  gerar_cobra_rastejar(),  22050)
    salvar('rato-guincho.wav',    gerar_rato_guincho(),    22050)
    salvar('rato-patas.wav',      gerar_rato_patas(),      22050)
    salvar('barata-patas.wav',    gerar_barata_patas(),    22050)
    salvar('sapo-coaxar.wav',     gerar_sapo_coaxar(),     22050)
    salvar('sapo-pouso.wav',      gerar_sapo_pouso(),      22050)
    salvar('porta-armario.wav',   gerar_porta_armario(),   22050)
    salvar('barata-voo.wav',      gerar_barata_voo(),      22050)

    print('\nPara usar gravações reais, troque o .wav mantendo o nome '
          'e registre a origem em assets/CREDITOS.md.')
