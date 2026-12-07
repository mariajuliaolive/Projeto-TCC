"""Converte o TCC (LaTeX) para Word (.docx).

Uso (na raiz do projeto, depois de compilar o PDF, que gera main.aux):
    cd latex && pdflatex main.tex && pdflatex main.tex && cd ..
    python3 ferramentas/tcc-para-word.py TCC.docx

Precisa de: pandoc e python-docx (pip install python-docx).


Corpo: pandoc (LaTeX -> JSON), depois de trocar \\ref pelos números
reais (lidos de main.aux, gerado pelo pdflatex) e de numerar seções e
tabelas como o PDF numera. Pré-textuais: montados à parte, sem número
de página. Estilos (Arial 12, 1,5, recuo 1,5 cm, margens do PDF) vêm de
um reference.docx preparado aqui.
"""
import json, os, re, subprocess, sys, copy, tempfile
import docx
from docx.shared import Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_LINE_SPACING
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

LATEX = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'latex')
SAIDA = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'TCC.docx')
AQUI = tempfile.mkdtemp()   # arquivos intermediários

# Título, autor e a lista de seções vêm do próprio main.tex, para que o
# Word nunca fique com um título ou uma seção diferente do PDF.
MESTRE = open(os.path.join(LATEX, 'main.tex'), encoding='utf-8').read()
def macro(nome):
    return re.search(r'\\newcommand\{\\%s\}\{(.*)\}' % nome, MESTRE).group(1)
AUTOR = macro('tccautor')
TITULO = macro('tcctitulo')
ORIENTADOR = macro('tccorientador').replace('\\ ', ' ').replace('~', ' ')
LOCAL, ANO = macro('tcclocal').upper(), macro('tccano')
TEXTUAIS = MESTRE[MESTRE.index('ELEMENTOS TEXTUAIS'):]
CORPO = re.findall(r'(?m)^\\input\{sections/([^}]+)\}', TEXTUAIS)

def pandoc(args, entrada=None):
    r = subprocess.run(['pandoc'] + args, input=entrada, capture_output=True, text=True, cwd=LATEX)
    if r.returncode != 0:
        raise SystemExit(r.stderr)
    return r.stdout

# ------------------------------------------------------------------
# 1. Rótulos: \ref{x} -> número, como no PDF
# ------------------------------------------------------------------
rotulos = {}
for linha in open(os.path.join(LATEX, 'main.aux'), encoding='utf-8', errors='ignore'):
    m = re.match(r'\\newlabel\{([^}]+)\}\{\{([^}]*)\}', linha)
    if m:
        rotulos[m.group(1)] = m.group(2)

# ------------------------------------------------------------------
# 2. Pré-processar o LaTeX do corpo
# ------------------------------------------------------------------
cont = [0, 0, 0]
tabela = [0]

def numerar(m):
    nivel = {'section': 0, 'subsection': 1, 'subsubsection': 2}[m.group(1)]
    estrela, titulo = m.group(2), m.group(3)
    if estrela:
        return '\\%s*{%s}' % (m.group(1), titulo.upper() if nivel == 0 else titulo)
    cont[nivel] += 1
    for i in range(nivel + 1, 3):
        cont[i] = 0
    num = '.'.join(str(c) for c in cont[:nivel + 1])
    if nivel == 0:
        titulo = titulo.upper()
    return '\\%s*{%s %s}' % (m.group(1), num, titulo)

figura = [0]

def legenda(m):
    if m.group(1).startswith('Figura '):   # já numerada (abaixo)
        return m.group(0)
    tabela[0] += 1
    return '\\caption{Tabela %d - %s}' % (tabela[0], m.group(1))

NOTA = r'\\par\\vspace\{2pt\}\s*\{\\footnotesize\s*((?:[^{}]|\{[^{}]*\})*)\}'

def legenda_de_figura(m):
    """Figuras têm numeração própria (Figura 1, 2...), como no PDF. O
    ambiente figure vira três blocos (legenda, imagem em largura real e
    fonte embaixo): como Figure, o pandoc põe a imagem numa tabela, com
    largura relativa e a fonte ao lado."""
    env = m.group(0)
    figura[0] += 1
    cap = re.search(r'\\caption\{((?:[^{}]|\{[^{}]*\})*)\}', env).group(1)
    img = re.search(r'\\includegraphics(?:\[([^\]]*)\])?\{([^}]*)\}', env)
    fator = re.search(r'width=([\d.]*)\\textwidth', img.group(1) or '')
    largura = TEXTO_FIG * (float(fator.group(1)) if fator and fator.group(1) else 1.0)
    nota = re.search(NOTA, env)
    saida = '\n\n\\begin{legendafig}Figura %d - %s\\end{legendafig}\n\n' % (figura[0], cap)
    saida += '\\begin{imagemfig}\\includegraphics[width=%.1fcm]{%s}\\end{imagemfig}\n\n' % (largura, img.group(2))
    if nota:
        saida += '\\begin{nota}%s\\end{nota}\n\n' % nota.group(1)
    return saida

TEXTO_FIG = 15.0    # cm: largura útil da página

def preparar(texto):
    texto = re.sub(r'(?m)^%.*\n?', '', texto)                         # comentários
    texto = re.sub(r'(?<!\\)%.*', '', texto)
    texto = texto.replace('\\tcctitulo', TITULO).replace('\\tccautor', AUTOR)
    texto = texto.replace('\\tccorientador', ORIENTADOR)
    texto = re.sub(r'\\ref\{([^}]+)\}', lambda m: rotulos.get(m.group(1), '?'), texto)
    texto = re.sub(r'\\(section|subsection|subsubsection)(\*?)\{((?:[^{}]|\{[^{}]*\})*)\}', numerar, texto)
    texto = re.sub(r'\\paragraph\{([^}]*)\}', r'\\textbf{\1} ', texto)
    # ">{\\raggedright\\arraybackslash}p{..}": o pandoc não entende o
    # prefixo e perde a largura da coluna; fica só o p{..}
    texto = re.sub(r'>\{\\raggedright\\arraybackslash\}', '', texto)
    texto = re.sub(r'\\begin\{figure\}(?:\[[^\]]*\])?.*?\\end\{figure\}', legenda_de_figura, texto, flags=re.S)
    # notas abaixo das tabelas (fonte, legenda de símbolos): estilo próprio
    texto = re.sub(NOTA, lambda m: '\n\n\\begin{nota}%s\\end{nota}\n\n' % m.group(1), texto)
    texto = re.sub(r'\\caption\{((?:[^{}]|\{[^{}]*\})*)\}', legenda, texto)
    texto = re.sub(r'\\rule\{[^}]*\}\{[^}]*\}', '\\\\_\\\\_\\\\_\\\\_\\\\_\\\\_\\\\_\\\\_\\\\_\\\\_', texto)
    # marcadores entre colchetes ([ler], [N], [COMPLETAR...]): o pandoc os
    # leria como argumento opcional e os apagaria
    texto = re.sub(r'\[((?:ler|N|COMPLETAR|ESCREVER|TO COMPLETE|CONFERIR|PREENCHER)[^\[\]]*)\]', r'{[}\1{]}', texto)
    texto = re.sub(r'\\addcontentsline\{[^}]*\}\{[^}]*\}\{[^}]*\}', '', texto)
    texto = texto.replace('\\newpage', '\n\n\\begin{quebra}\\end{quebra}\n\n')
    for c in ['\\begingroup', '\\endgroup', '\\singlespacing', '\\raggedright', '\\small', '\\footnotesize']:
        texto = texto.replace(c, '')
    texto = re.sub(r'\\setlength\{[^}]*\}\{[^}]*\}', '', texto)
    texto = texto.replace('\\shorthandoff{"}', '')
    texto = re.sub(r'\\addlinespace(\[[^\]]*\])?', '', texto)   # o pandoc o lê mal e come o número seguinte
    texto = re.sub(r'\\vspace\*?\{[^}]*\}', '', texto)
    return texto

corpo_tex = ''
for nome in CORPO:
    corpo_tex += preparar(open(os.path.join(LATEX, 'sections', nome + '.tex'), encoding='utf-8').read()) + '\n\n'
open(os.path.join(AQUI, 'corpo.tex'), 'w', encoding='utf-8').write(corpo_tex)

ast = json.loads(pandoc(['-f', 'latex', '-t', 'json'], corpo_tex))

# larguras das colunas de cada tabela, lidas do próprio LaTeX (o pandoc
# ignora p{2.5cm}): p{X} vale X cm; l, c e r ficam por conta do conteúdo
def especificacoes(tex):
    lista = []
    for m in re.finditer(r'\\begin\{tabular\}\{', tex):
        i, nivel = m.end(), 1
        while nivel:
            nivel += {'{': 1, '}': -1}.get(tex[i], 0); i += 1
        spec = tex[m.end():i - 1]
        cols, j = [], 0
        while j < len(spec):
            ch = spec[j]
            if ch in 'lcr':
                cols.append(None); j += 1
            elif ch == 'p':
                k = spec.index('}', j); cols.append(float(re.search(r'([\d.]+)', spec[j:k]).group(1))); j = k + 1
            elif ch in '@>':
                k, n = spec.index('{', j) + 1, 1
                while n:
                    n += {'{': 1, '}': -1}.get(spec[k], 0); k += 1
                j = k
            else:
                j += 1
        lista.append(cols)
    return lista
LARGURAS = especificacoes(corpo_tex)

# quebras de página: o ambiente "quebra" vira um Div; trocá-lo por OpenXML
QUEBRA = {'t': 'RawBlock', 'c': ['openxml', '<w:p><w:r><w:br w:type="page"/></w:r></w:p>']}
def trocar_quebras(blocos):
    saida = []
    for b in blocos:
        if b['t'] == 'Div' and 'quebra' in b['c'][0][1]:
            saida.append(QUEBRA)
        elif b['t'] == 'Div':
            b['c'][1] = trocar_quebras(b['c'][1])
            saida.append(b)
        else:
            saida.append(b)
    return saida
ast['blocks'] = trocar_quebras(ast['blocks'])

# os ambientes próprios (nota, legenda e imagem de figura) chegam como Div
# com a classe do nome; viram parágrafos com estilo do Word próprio
ESTILO_DO_DIV = {'nota': 'Nota', 'legendafig': 'Legenda de figura', 'imagemfig': 'Imagem'}
def estilizar(no):
    if isinstance(no, list):
        return [estilizar(x) for x in no]
    if isinstance(no, dict):
        if no.get('t') == 'Div':
            classes = no['c'][0][1]
            for classe, estilo in ESTILO_DO_DIV.items():
                if classe in classes:
                    no['c'][0] = ['', [], [['custom-style', estilo]]]
        return {k: estilizar(v) for k, v in no.items()}
    return no
ast['blocks'] = estilizar(ast['blocks'])

# "{[}" vira um Span vazio em volta do colchete, e o escritor de Word do
# pandoc o perde dentro de tabelas: desembrulhar Spans sem atributos
def desembrulhar(no):
    if isinstance(no, list):
        saida = []
        for item in no:
            if isinstance(item, dict) and item.get('t') == 'Span' and item['c'][0] == ['', [], []]:
                saida.extend(desembrulhar(item['c'][1]))
            else:
                saida.append(desembrulhar(item))
        return saida
    if isinstance(no, dict):
        return {k: desembrulhar(v) for k, v in no.items()}
    return no
ast['blocks'] = desembrulhar(ast['blocks'])

# ------------------------------------------------------------------
# 3. Pré-textuais (em Markdown, com estilos próprios)
# ------------------------------------------------------------------
def plano(arquivo, de, ate):
    """Parágrafos do resumo, como texto puro."""
    t = open(os.path.join(LATEX, 'sections', arquivo), encoding='utf-8').read()
    t = t[t.index(de) + len(de): t.index(ate)]
    return preparar(t)

resumo = plano('resumo.tex', '\\begin{center}{\\bfseries RESUMO}\\end{center}', '\\noindent\\textbf{Palavras-chave:}')
chaves = plano('resumo.tex', '\\noindent\\textbf{Palavras-chave:}', '\\begin{center}{\\bfseries ABSTRACT}')
abstract = plano('resumo.tex', '\\begin{center}{\\bfseries ABSTRACT}\\end{center}', '\\noindent\\textbf{Keywords:}')
keywords = plano('resumo.tex', '\\noindent\\textbf{Keywords:}', '\\endgroup')
md = lambda tex: pandoc(['-f', 'latex', '-t', 'markdown', '--wrap=none'], tex).strip()

PAG = '```{=openxml}\n<w:p><w:r><w:br w:type="page"/></w:r></w:p>\n```'
def estilo(nome, texto):
    return '::: {custom-style="%s"}\n%s\n:::' % (nome, texto)
def vazio(n):
    return '\n\n'.join(estilo('Espaco', '\u00a0') for _ in range(n))

natureza = ('Trabalho de Conclusão de Curso apresentado como requisito para aprovação na '
            'disciplina de Trabalho de Conclusão de Curso II do curso de Ciência da '
            'Computação da Faculdade Nova Roma (Caruaru/Recife).')
linha = '\\_' * 40
frente = '\n\n'.join([
    estilo('Capa', '**FACULDADE NOVA ROMA**\\\n**CURSO DE CIÊNCIA DA COMPUTAÇÃO**'),
    vazio(7), estilo('Capa', '**' + AUTOR + '**'), vazio(6),
    estilo('Capa', '**' + TITULO + '**'), vazio(10),
    estilo('Capa', '**%s**\\\n**%s**' % (LOCAL, ANO)), PAG,
    # folha de rosto
    estilo('Capa', '**' + AUTOR + '**'), vazio(6), estilo('Capa', '**' + TITULO + '**'), vazio(3),
    estilo('Natureza', natureza + '\\\n\\\nOrientador: ' + ORIENTADOR), vazio(8),
    estilo('Capa', '**%s**\\\n**%s**' % (LOCAL, ANO)), PAG,
    # folha de aprovação
    estilo('Capa', '**' + AUTOR + '**'), vazio(3), estilo('Capa', '**' + TITULO + '**'), vazio(2),
    estilo('Natureza', natureza), vazio(1),
    estilo('SemRecuo', 'Aprovado em \\_\\_\\_\\_\\_\\_ / \\_\\_\\_\\_\\_\\_ / \\_\\_\\_\\_\\_\\_\\_\\_\\_.'), vazio(1),
    estilo('Capa', '**BANCA EXAMINADORA**'), vazio(2),
    estilo('Capa', linha + '\\\n' + ORIENTADOR + ' (Orientador)\\\nFaculdade Nova Roma'), vazio(2),
    estilo('Capa', linha + '\\\nProf. \\_\\_\\_\\_\\_\\_\\_\\_\\_\\_\\_\\_\\_\\_ (Examinador(a))\\\nFaculdade Nova Roma'), vazio(2),
    estilo('Capa', linha + '\\\nProf. \\_\\_\\_\\_\\_\\_\\_\\_\\_\\_\\_\\_\\_\\_ (Examinador(a))\\\nFaculdade Nova Roma'), PAG,
    # resumo e abstract
    estilo('Capa', '**RESUMO**'), vazio(1), estilo('SemRecuo', md(resumo)), vazio(1),
    estilo('SemRecuo', '**Palavras-chave:** ' + md(chaves)), PAG,
    estilo('Capa', '**ABSTRACT**'), vazio(1), estilo('SemRecuo', md(abstract)), vazio(1),
    estilo('SemRecuo', '**Keywords:** ' + md(keywords)), PAG,
    # sumário (campo do Word, atualizado ao abrir)
    estilo('Capa', '**SUMÁRIO**'),
    '```{=openxml}\n<w:p><w:r><w:fldChar w:fldCharType="begin" w:dirty="true"/></w:r>'
    '<w:r><w:instrText xml:space="preserve"> TOC \\o "1-3" \\h \\z \\u </w:instrText></w:r>'
    '<w:r><w:fldChar w:fldCharType="separate"/></w:r>'
    '<w:r><w:t>Clique com o botão direito aqui e escolha "Atualizar campo" para montar o sumário.</w:t></w:r>'
    '<w:r><w:fldChar w:fldCharType="end"/></w:r></w:p>\n```',
    # fim da seção pré-textual: sem número de página
    '```{=openxml}\n<w:p><w:pPr><w:sectPr><w:pgSz w:w="11906" w:h="16838"/>'
    '<w:pgMar w:top="1417" w:right="1701" w:bottom="1417" w:left="1701" w:header="709" w:footer="709" w:gutter="0"/>'
    '</w:sectPr></w:pPr></w:p>\n```',
])
ast_frente = json.loads(pandoc(['-f', 'markdown', '-t', 'json'], frente))
ast['blocks'] = ast_frente['blocks'] + ast['blocks']
json.dump(ast, open(os.path.join(AQUI, 'tcc.json'), 'w', encoding='utf-8'))

# ------------------------------------------------------------------
# 4. reference.docx: estilos e página
# ------------------------------------------------------------------
ref = os.path.join(AQUI, 'reference.docx')
subprocess.run(['pandoc', '-o', ref, '--print-default-data-file', 'reference.docx'], check=True)
d = docx.Document(ref)

def fonte(st, tamanho=12, negrito=None, italico=None):
    st.font.name = 'Arial'
    st.font.size = Pt(tamanho)
    st.font.color.rgb = RGBColor(0, 0, 0)
    if negrito is not None:
        st.font.bold = negrito
    if italico is not None:
        st.font.italic = italico
    rpr = st.element.get_or_add_rPr()
    rf = rpr.find(qn('w:rFonts'))
    if rf is None:
        rf = OxmlElement('w:rFonts'); rpr.append(rf)
    for a in ['w:ascii', 'w:hAnsi', 'w:cs', 'w:eastAsia']:
        rf.set(qn(a), 'Arial')
    for a in ['w:asciiTheme', 'w:hAnsiTheme', 'w:cstheme', 'w:eastAsiaTheme']:
        if rf.get(qn(a)) is not None:
            del rf.attrib[qn(a)]

def paragrafo(st, recuo=None, alinhar=None, antes=0, depois=6, linha=1.5):
    pf = st.paragraph_format
    pf.line_spacing = linha
    pf.space_before = Pt(antes)
    pf.space_after = Pt(depois)
    if recuo is not None:
        pf.first_line_indent = recuo
    if alinhar is not None:
        pf.alignment = alinhar

class Estilos:
    """Procura o estilo pelo nome exato (o modelo do pandoc usa
    "Heading 1" com maiúscula, que o python-docx não acha)."""
    def __init__(self, st):
        self.st = st
    def __getitem__(self, nome):
        for s in self.st:
            if s.name == nome:
                return s
        return self.st[nome]
    def __iter__(self):
        return iter(self.st)
    def add_style(self, *a):
        return self.st.add_style(*a)
estilos = Estilos(d.styles)
for nome in ['Normal', 'Body Text', 'First Paragraph', 'Compact', 'Block Text']:
    if nome in [s.name for s in estilos]:
        fonte(estilos[nome])
paragrafo(estilos['Normal'])
for nome in ['Body Text', 'First Paragraph']:
    paragrafo(estilos[nome], recuo=Cm(1.5), alinhar=WD_ALIGN_PARAGRAPH.JUSTIFY)
paragrafo(estilos['Compact'], recuo=Cm(0), depois=2)
paragrafo(estilos['Block Text'], recuo=Cm(0), alinhar=WD_ALIGN_PARAGRAPH.JUSTIFY, linha=1.0)
estilos['Block Text'].paragraph_format.left_indent = Cm(4)
for i, (tam, it) in enumerate([(12, False), (12, False), (12, True), (12, False)], start=1):
    st = estilos['Heading %d' % i]
    fonte(st, tam, negrito=True, italico=it)
    paragrafo(st, recuo=Cm(0), antes=18 if i == 1 else 12, depois=8, alinhar=WD_ALIGN_PARAGRAPH.LEFT)
    st.paragraph_format.keep_with_next = True
for nome in ['Table Caption', 'Image Caption', 'Caption']:
    if nome in [s.name for s in estilos]:
        fonte(estilos[nome], 10, negrito=False, italico=False)
        paragrafo(estilos[nome], recuo=Cm(0), alinhar=WD_ALIGN_PARAGRAPH.CENTER, antes=6, depois=4, linha=1.0)

from docx.enum.style import WD_STYLE_TYPE
def novo(nome, alinhar, recuo=Cm(0), esquerda=None, linha=1.5, tam=12):
    st = estilos.add_style(nome, WD_STYLE_TYPE.PARAGRAPH)
    st.base_style = estilos['Normal']
    fonte(st, tam)
    paragrafo(st, recuo=recuo, alinhar=alinhar, depois=0, linha=linha)
    if esquerda is not None:
        st.paragraph_format.left_indent = esquerda
    return st
novo('Capa', WD_ALIGN_PARAGRAPH.CENTER, linha=1.15)
novo('Espaco', WD_ALIGN_PARAGRAPH.LEFT, linha=1.15)
novo('Natureza', WD_ALIGN_PARAGRAPH.JUSTIFY, esquerda=Cm(7.5), linha=1.0, tam=10)
novo('SemRecuo', WD_ALIGN_PARAGRAPH.JUSTIFY)
novo('Nota', WD_ALIGN_PARAGRAPH.CENTER, linha=1.0, tam=10).paragraph_format.space_after = Pt(8)
st = novo('Legenda de figura', WD_ALIGN_PARAGRAPH.CENTER, linha=1.0, tam=10)
st.paragraph_format.space_before = Pt(6); st.paragraph_format.space_after = Pt(4)
st.paragraph_format.keep_with_next = True
novo('Imagem', WD_ALIGN_PARAGRAPH.CENTER, linha=1.0).paragraph_format.keep_with_next = True

# página do corpo: A4, margens do PDF, número de página no rodapé, logo no cabeçalho
sec = d.sections[0]
sec.page_width, sec.page_height = Cm(21), Cm(29.7)
sec.top_margin = sec.bottom_margin = Cm(2.5)
sec.left_margin = sec.right_margin = Cm(3)
pg = sec._sectPr.find(qn('w:pgNumType'))
if pg is None:
    pg = OxmlElement('w:pgNumType'); sec._sectPr.append(pg)
pg.set(qn('w:start'), '1')
cab = sec.header
cab.is_linked_to_previous = False
cp = cab.paragraphs[0]
cp.alignment = WD_ALIGN_PARAGRAPH.RIGHT
cp.add_run().add_picture(os.path.join(LATEX, 'timbre', 'logo-nr.png'), height=Cm(1.4))
rod = sec.footer
rod.is_linked_to_previous = False
rp = rod.paragraphs[0]
rp.alignment = WD_ALIGN_PARAGRAPH.CENTER
r = rp.add_run()
for tipo, texto in [('begin', None), (None, ' PAGE '), ('end', None)]:
    if tipo:
        e = OxmlElement('w:fldChar'); e.set(qn('w:fldCharType'), tipo); r._r.append(e)
    else:
        e = OxmlElement('w:instrText'); e.set(qn('xml:space'), 'preserve'); e.text = texto; r._r.append(e)
r.font.name = 'Arial'; r.font.size = Pt(10)
d.save(ref)

# ------------------------------------------------------------------
# 5. Gerar e acabar o .docx
# ------------------------------------------------------------------
subprocess.run(['pandoc', '-f', 'json', os.path.join(AQUI, 'tcc.json'), '--reference-doc', ref,
                '-o', SAIDA], check=True, cwd=LATEX)

doc = docx.Document(SAIDA)

# tabelas: fonte 10, bordas no estilo booktabs, largura total
def borda(el, lados, esp='8'):
    bd = el.find(qn('w:tblBorders')) if el.tag == qn('w:tblPr') else el.find(qn('w:tcBorders'))
    if bd is None:
        bd = OxmlElement('w:tblBorders' if el.tag == qn('w:tblPr') else 'w:tcBorders'); el.append(bd)
    for lado in lados:
        b = OxmlElement('w:' + lado)
        b.set(qn('w:val'), 'single'); b.set(qn('w:sz'), esp); b.set(qn('w:space'), '0'); b.set(qn('w:color'), '000000')
        bd.append(b)

TEXTO_CM = 15.0     # largura útil: 21 cm − 3 cm − 3 cm
# o pandoc põe cada figura numa tabela de uma célula: essas ficam de fora
TABELAS = [t for t in doc.tables if not t._tbl.xpath('.//w:drawing')]
print('tabelas no LaTeX:', len(LARGURAS), '| no Word:', len(TABELAS), '| figuras:', len(doc.tables) - len(TABELAS))
for n, t in enumerate(TABELAS):
    tblPr = t._tbl.tblPr
    cols = LARGURAS[n] if n < len(LARGURAS) else []
    ncol = len(t.columns)
    if len(cols) == ncol:
        # coluna sem largura: proporcional ao texto mais longo dela
        estim = []
        for c, w in enumerate(cols):
            if w is not None:
                # no Word a margem interna da célula come largura: uma
                # coluna de 0,6 cm partiria "28" em duas linhas
                estim.append(max(w, 1.1))
            else:
                maior = max(len(r.cells[c].text) for r in t.rows)
                estim.append(min(max(maior * 0.22, 1.2), 6.0))
        total = sum(estim)
        escala = TEXTO_CM / total if total > TEXTO_CM or all(w is not None for w in cols) else 1.0
        dxa = [int(w * escala * 567) for w in estim]
        grade = t._tbl.tblGrid
        for g, w in zip(grade.findall(qn('w:gridCol')), dxa):
            g.set(qn('w:w'), str(w))
        for linha_t in t.rows:
            for c, celula in enumerate(linha_t.cells):
                tcPr = celula._tc.get_or_add_tcPr()
                tcW = tcPr.find(qn('w:tcW'))
                if tcW is None:
                    tcW = OxmlElement('w:tcW'); tcPr.insert(0, tcW)
                tcW.set(qn('w:w'), str(dxa[c])); tcW.set(qn('w:type'), 'dxa')
        lay = OxmlElement('w:tblLayout'); lay.set(qn('w:type'), 'fixed'); tblPr.append(lay)
    borda(tblPr, ['top', 'bottom'], '12')
    # tabelas largas (7 colunas ou mais): fonte 9 e margem interna menor,
    # para os cabeçalhos não partirem palavras ao meio
    larga = ncol >= 7
    if larga:
        mar = OxmlElement('w:tblCellMar')
        for lado in ['left', 'right']:
            m = OxmlElement('w:' + lado); m.set(qn('w:w'), '57'); m.set(qn('w:type'), 'dxa'); mar.append(m)
        tblPr.append(mar)
    w = tblPr.find(qn('w:tblW'))
    if w is not None and len(cols) == ncol:
        w.set(qn('w:type'), 'dxa'); w.set(qn('w:w'), str(sum(dxa)))
    elif w is not None:
        w.set(qn('w:type'), 'pct'); w.set(qn('w:w'), '5000')
    for i, linha_t in enumerate(t.rows):
        for celula in linha_t.cells:
            if i == 0:
                borda(celula._tc.get_or_add_tcPr(), ['bottom'], '6')
            for p in celula.paragraphs:
                p.paragraph_format.first_line_indent = Cm(0)
                p.paragraph_format.line_spacing = 1.0
                p.paragraph_format.space_after = Pt(2)
                p.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.LEFT
                for run in p.runs:
                    run.font.size = Pt(9 if larga else 10)
                    if i == 0:
                        run.font.bold = True

# referências (ABNT): alinhadas à esquerda, sem recuo, espaço simples
dentro = False
for par in doc.paragraphs:
    nome = par.style.name if par.style is not None else ''
    if nome.startswith('Heading 1') or nome == 'Heading 1':
        dentro = par.text.strip().upper().startswith('REFERÊNCIAS')
        continue
    if dentro and par.text.strip():
        pf = par.paragraph_format
        pf.first_line_indent = Cm(0)
        pf.alignment = WD_ALIGN_PARAGRAPH.LEFT
        pf.line_spacing = 1.0
        pf.space_after = Pt(12)

# o Word monta o sumário (e confere os campos) ao abrir
st = doc.settings.element
u = OxmlElement('w:updateFields'); u.set(qn('w:val'), 'true'); st.append(u)
doc.core_properties.title = TITULO
doc.core_properties.author = AUTOR
doc.save(SAIDA)
print('tabelas:', len(TABELAS), '| seções numeradas até:', cont, '| legendas:', tabela[0])
