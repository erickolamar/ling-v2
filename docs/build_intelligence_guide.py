from docx import Document
from docx.shared import Pt, Cm, RGBColor, Emu
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.section import WD_SECTION
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.enum.text import WD_LINE_SPACING
import os

OUT_DIR = r"C:\Users\arnau\OneDrive\Documents\deepseek-harness\default-workspace\ling-original-web\docs"
os.makedirs(OUT_DIR, exist_ok=True)
DOCX = os.path.join(OUT_DIR, "Ling_Intelligence_Guide_Developpeur_v1.docx")

NAVY = "0B1B2B"
NAVY_2 = "12283D"
GOLD = "C9A227"
GOLD_SOFT = "F4E7B8"
TEXT = "17212B"
MUTED = "5B6770"
LIGHT = "F5F7F9"
LINE = "D9DEE4"
GREEN = "0F7B4F"
RED = "B42318"
WHITE = "FFFFFF"

doc = Document()

# ---------- page setup ----------
section = doc.sections[0]
section.page_width = Cm(21)
section.page_height = Cm(29.7)
section.top_margin = Cm(1.8)
section.bottom_margin = Cm(1.8)
section.left_margin = Cm(2.0)
section.right_margin = Cm(2.0)

# ---------- base styles ----------
styles = doc.styles
normal = styles["Normal"]
normal.font.name = "Arial"
normal.font.size = Pt(10.5)
normal.font.color.rgb = RGBColor.from_string(TEXT)
normal.paragraph_format.space_after = Pt(5)
normal.paragraph_format.line_spacing = 1.18

for name, size, color, bold, before, after in [
    ("Heading 1", 19, NAVY, True, 16, 8),
    ("Heading 2", 13.5, NAVY_2, True, 14, 5),
    ("Heading 3", 11, GOLD, True, 10, 3),
]:
    st = styles[name]
    st.font.name = "Arial"
    st.font.size = Pt(size)
    st.font.bold = bold
    st.font.color.rgb = RGBColor.from_string(color)
    st.paragraph_format.space_before = Pt(before)
    st.paragraph_format.space_after = Pt(after)
    st.paragraph_format.keep_with_next = True

# ---------- helpers ----------
def add_page_number(paragraph):
    run = paragraph.add_run()
    fldChar = OxmlElement("w:fldChar")
    fldChar.set(qn("w:fldCharType"), "begin")
    instrText = OxmlElement("w:instrText")
    instrText.set(qn("xml:space"), "preserve")
    instrText.text = "PAGE"
    fldChar2 = OxmlElement("w:fldChar")
    fldChar2.set(qn("w:fldCharType"), "end")
    run._r.append(fldChar)
    run._r.append(instrText)
    run._r.append(fldChar2)
    run.font.size = Pt(8)
    run.font.color.rgb = RGBColor.from_string(MUTED)

def shade(cell, color):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:fill"), color)
    shd.set(qn("w:val"), "clear")
    tcPr.append(shd)

def cell_margins(cell, top=70, start=90, bottom=70, end=90):
    tc = cell._tc
    tcPr = tc.get_or_add_tcPr()
    tcMar = OxmlElement("w:tcMar")
    for tag, val in (("top", top), ("start", start), ("bottom", bottom), ("end", end)):
        node = OxmlElement(f"w:{tag}")
        node.set(qn("w:w"), str(val))
        node.set(qn("w:type"), "dxa")
        tcMar.append(node)
    tcPr.append(tcMar)

def set_cell_borders(cell, color=LINE, sz=4):
    tcPr = cell._tc.get_or_add_tcPr()
    borders = OxmlElement("w:tcBorders")
    for edge in ("top", "left", "bottom", "right"):
        el = OxmlElement(f"w:{edge}")
        el.set(qn("w:val"), "single")
        el.set(qn("w:sz"), str(sz))
        el.set(qn("w:space"), "0")
        el.set(qn("w:color"), color)
        borders.append(el)
    tcPr.append(borders)

def para(text="", bold=False, italic=False, size=10.5, color=TEXT, align=None, space_after=4, space_before=0, keep=False):
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(space_after)
    p.paragraph_format.space_before = Pt(space_before)
    if align is not None:
        p.alignment = align
    if keep:
        p.paragraph_format.keep_with_next = True
    r = p.add_run(text)
    r.bold = bold
    r.italic = italic
    r.font.size = Pt(size)
    r.font.color.rgb = RGBColor.from_string(color)
    return p

def rich(parts, size=10.5, space_after=4, keep=False):
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(space_after)
    if keep:
        p.paragraph_format.keep_with_next = True
    for text, bold, color in parts:
        r = p.add_run(text)
        r.bold = bold
        r.font.size = Pt(size)
        r.font.color.rgb = RGBColor.from_string(color or TEXT)
    return p

def bullet(text, level=0):
    p = doc.add_paragraph(style="List Bullet")
    p.paragraph_format.left_indent = Cm(0.6 + level * 0.55)
    p.paragraph_format.space_after = Pt(2)
    r = p.add_run(text)
    r.font.size = Pt(10.2)
    r.font.color.rgb = RGBColor.from_string(TEXT)

def numbered(text):
    p = doc.add_paragraph(style="List Number")
    p.paragraph_format.space_after = Pt(2)
    r = p.add_run(text)
    r.font.size = Pt(10.2)
    r.font.color.rgb = RGBColor.from_string(TEXT)

def code_block(lines, small=False):
    table = doc.add_table(rows=1, cols=1)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = True
    cell = table.cell(0, 0)
    shade(cell, "0F1A24")
    cell_margins(cell, 100, 120, 100, 120)
    p = cell.paragraphs[0]
    p.paragraph_format.space_after = Pt(0)
    for i, line in enumerate(lines):
        if i:
            p.add_run().add_break()
        r = p.add_run(line)
        r.font.name = "Consolas"
        r.font.size = Pt(8.4 if small else 9.0)
        r.font.color.rgb = RGBColor.from_string("E8EEF3")
    doc.add_paragraph().paragraph_format.space_after = Pt(2)

def callout(title, body, color=GOLD, icon="!"):
    table = doc.add_table(rows=1, cols=2)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    tblPr = table._tbl.tblPr
    layout = OxmlElement("w:tblLayout")
    layout.set(qn("w:type"), "fixed")
    tblPr.append(layout)
    table.columns[0].width = Cm(1.0)
    table.columns[1].width = Cm(16.0)
    c0, c1 = table.rows[0].cells
    c0.width = Cm(1.0)
    c1.width = Cm(16.0)
    shade(c0, color)
    cell_margins(c0, 90, 50, 90, 50)
    p0 = c0.paragraphs[0]
    p0.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r0 = p0.add_run(icon)
    r0.bold = True
    r0.font.size = Pt(12)
    r0.font.color.rgb = RGBColor.from_string(WHITE)
    shade(c1, "FFFBEF" if color == GOLD else "F3F7F5")
    cell_margins(c1, 90, 120, 90, 120)
    p1 = c1.paragraphs[0]
    p1.paragraph_format.space_after = Pt(1)
    r1 = p1.add_run(title)
    r1.bold = True
    r1.font.size = Pt(9.5)
    r1.font.color.rgb = RGBColor.from_string(color)
    p2 = c1.add_paragraph()
    p2.paragraph_format.space_after = Pt(0)
    r2 = p2.add_run(body)
    r2.font.size = Pt(9.2)
    r2.font.color.rgb = RGBColor.from_string(TEXT)

def table(headers, rows, widths=None, font_size=8.5, header_color=NAVY, zebra=True):
    t = doc.add_table(rows=1, cols=len(headers))
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    t.autofit = False
    if widths:
        for i, w in enumerate(widths):
            for cell in t.columns[i].cells:
                cell.width = Cm(w)
    hdr = t.rows[0].cells
    for i, h in enumerate(headers):
        shade(hdr[i], header_color)
        cell_margins(hdr[i], 65, 70, 65, 70)
        p = hdr[i].paragraphs[0]
        p.paragraph_format.space_after = Pt(0)
        r = p.add_run(h)
        r.bold = True
        r.font.size = Pt(font_size)
        r.font.color.rgb = RGBColor.from_string(WHITE)
    for ridx, row in enumerate(rows):
        cells = t.add_row().cells
        for i, val in enumerate(row):
            if zebra and ridx % 2 == 1:
                shade(cells[i], LIGHT)
            cell_margins(cells[i], 55, 70, 55, 70)
            p = cells[i].paragraphs[0]
            p.paragraph_format.space_after = Pt(0)
            r = p.add_run(str(val))
            r.font.size = Pt(font_size)
            r.font.color.rgb = RGBColor.from_string(TEXT)
    doc.add_paragraph().paragraph_format.space_after = Pt(1)

def rule(color=GOLD, sz=10):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(6)
    pPr = p._p.get_or_add_pPr()
    pBdr = OxmlElement("w:pBdr")
    bottom = OxmlElement("w:bottom")
    bottom.set(qn("w:val"), "single")
    bottom.set(qn("w:sz"), str(sz))
    bottom.set(qn("w:space"), "1")
    bottom.set(qn("w:color"), color)
    pBdr.append(bottom)
    pPr.append(pBdr)

def page_break():
    doc.add_page_break()

# ---------- header / footer ----------
header = section.header
hp = header.paragraphs[0]
hp.text = ""
r = hp.add_run("LING  ·  INTELLIGENCE NATURELLE  ·  GUIDE DÉVELOPPEUR")
r.font.name = "Arial"
r.font.size = Pt(7.5)
r.font.bold = True
r.font.color.rgb = RGBColor.from_string(MUTED)
hp.alignment = WD_ALIGN_PARAGRAPH.RIGHT

footer = section.footer
fp = footer.paragraphs[0]
fp.text = ""
fp.alignment = WD_ALIGN_PARAGRAPH.CENTER
r = fp.add_run("Ling Intelligence  ·  Spécification de passation  ·  v1.0     ")
r.font.size = Pt(7.5)
r.font.color.rgb = RGBColor.from_string(MUTED)
add_page_number(fp)

# =====================================================================
# COVER
# =====================================================================
cover = doc.add_table(rows=1, cols=1)
cover.alignment = WD_TABLE_ALIGNMENT.CENTER
c = cover.cell(0, 0)
shade(c, NAVY)
cell_margins(c, 420, 260, 420, 260)
p = c.paragraphs[0]
p.paragraph_format.space_after = Pt(18)
r = p.add_run("LING")
r.font.size = Pt(62)
r.font.bold = True
r.font.color.rgb = RGBColor.from_string(GOLD)
p2 = c.add_paragraph()
p2.paragraph_format.space_after = Pt(8)
r2 = p2.add_run("INTELLIGENCE")
r2.font.size = Pt(30)
r2.font.bold = True
r2.font.color.rgb = RGBColor.from_string(WHITE)
p3 = c.add_paragraph()
p3.paragraph_format.space_after = Pt(24)
r3 = p3.add_run("Comprendre le langage naturel.\nProposer la bonne Ling.\nGuider sans formulaire.")
r3.font.size = Pt(15)
r3.font.color.rgb = RGBColor.from_string("DDE5EC")
p4 = c.add_paragraph()
p4.paragraph_format.space_after = Pt(3)
r4 = p4.add_run("GUIDE DE SPÉCIFICATION POUR DÉVELOPPEUR")
r4.font.size = Pt(11)
r4.font.bold = True
r4.font.color.rgb = RGBColor.from_string(GOLD)
p5 = c.add_paragraph()
p5.paragraph_format.space_after = Pt(0)
r5 = p5.add_run("Passation technique  ·  version 1.0  ·  11 décembre 2026")
r5.font.size = Pt(9.5)
r5.font.color.rgb = RGBColor.from_string("B8C6D3")

doc.add_paragraph().paragraph_format.space_after = Pt(30)

meta = doc.add_table(rows=4, cols=2)
meta.alignment = WD_TABLE_ALIGNMENT.CENTER
meta.autofit = False
for row in meta.rows:
    row.cells[0].width = Cm(4.2)
    row.cells[1].width = Cm(12.6)
for i, (k, v) in enumerate([
    ("Objet", "Spécifier l’intelligence de compréhension, de proposition et de guidage de Ling."),
    ("Public", "Développeur reprenant le projet, product designer, responsable produit."),
    ("Périmètre", "Création, exécution, ambiguïtés, composition multi-Ling, tests."),
    ("Statut", "Document de référence — les décisions ouvertes sont signalées."),
]):
    c0, c1 = meta.rows[i].cells
    shade(c0, LIGHT)
    cell_margins(c0, 80, 100, 80, 100)
    cell_margins(c1, 80, 100, 80, 100)
    rr = c0.paragraphs[0].add_run(k.upper())
    rr.bold = True
    rr.font.size = Pt(7.5)
    rr.font.color.rgb = RGBColor.from_string(MUTED)
    rv = c1.paragraphs[0].add_run(v)
    rv.font.size = Pt(9)
    rv.font.color.rgb = RGBColor.from_string(TEXT)

page_break()

# =====================================================================
# SOMMAIRE
# =====================================================================
doc.add_heading("Sommaire", level=1)
rule()
toc = [
    ("1", "Résumé exécutif", "3"),
    ("2", "Expérience cible", "3"),
    ("3", "Architecture d’intelligence", "4"),
    ("4", "Taxonomie des intentions", "5"),
    ("5", "Compréhension du langage", "6"),
    ("6", "Classification des Ling", "8"),
    ("7", "Couche de composition", "10"),
    ("8", "Guide de complétion", "12"),
    ("9", "Ambiguïtés et choix", "14"),
    ("10", "Création et exécution", "16"),
    ("11", "Contrat de données", "18"),
    ("12", "Exemples de bout en bout", "20"),
    ("13", "Exécution naturelle", "25"),
    ("14", "Implémentation et tests", "27"),
    ("15", "Feuille de route et passation", "29"),
    ("16", "Annexes", "31"),
]
for num, title, page in toc:
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(6)
    p.paragraph_format.tab_stops.add_tab_stop(Cm(1.2))
    r = p.add_run(f"{num}.")
    r.bold = True
    r.font.size = Pt(9.5)
    r.font.color.rgb = RGBColor.from_string(GOLD)
    p.add_run("  ")
    r2 = p.add_run(title)
    r2.font.size = Pt(10)
    r2.font.color.rgb = RGBColor.from_string(TEXT)

callout("À lire en premier", "Les sections 4 à 10 définissent le comportement attendu. La section 12 contient les exemples de recette à utiliser tels quels. La section 15 indique ce qui est implémenté, ce qui reste à faire et dans quel ordre.", NAVY_2, "→")
page_break()

# =====================================================================
# 1. RÉSUMÉ
# =====================================================================
doc.add_heading("1. Résumé exécutif", level=1)
rule()
para("Ling doit comprendre une phrase naturelle, en déduire une intention, structurer une Ling complète, puis ne demander à l’utilisateur que les informations réellement manquantes ou ambiguës.")
para("Le principe directeur est simple :", bold=True)
callout("L’application comprend. L’utilisateur parle.", "L’utilisateur ne doit apprendre ni mot-clé, ni syntaxe, ni ordre de champs. Toute proposition reste modifiable.", GOLD, "“")

doc.add_heading("Ce que le système doit produire", level=2)
for text in [
    "Une intention : créer, exécuter, rapporter, consulter, modifier, organiser ou collaborer.",
    "Un type de Ling : valeur simple, comptage, chronomètre, chronocompta, pointage, liste calculée, etc.",
    "Un brouillon complet : titre, objectif, unité, fréquence, dates, paramètres spécifiques.",
    "Une liste de manques : uniquement ce qui n’a pas été dit.",
    "Une liste d’ambiguïtés : uniquement ce qui peut recevoir plusieurs interprétations.",
    "Un guide : une question à la fois, avec la raison de la question et des choix.",
    "Un aperçu modifiable avant création ou exécution.",
]:
    bullet(text)

doc.add_heading("Ce que le système ne doit pas faire", level=2)
for text in [
    "Imposer une phrase type ou un formulaire de départ.",
    "Inventer une fréquence, une durée, un objectif, un membre ou une date.",
    "Créer plusieurs Ling sans validation explicite.",
    "Choisir silencieusement entre deux interprétations plausibles.",
    "Demander une information déjà déductible de la phrase.",
    "Empêcher l’utilisateur de modifier une proposition claire.",
]:
    bullet(text)

doc.add_heading("Résultat attendu", level=2)
para("À partir de « marcher 5 minutes tous les jours », Ling doit proposer une Ling « Marcher 5 minutes », de type Valeur simple, avec 5 minutes par jour, puis demander uniquement la durée totale si elle n’est pas dite.")
para("À partir de « prier 12 h par 12 min en 7 jours », Ling doit proposer un Chronocompta avec 720 minutes cibles, des paliers de 12 minutes, 60 paliers et 7 jours — puis lever l’ambiguïté « 12 h au total ou par jour ».")

page_break()

# =====================================================================
# 2. EXPÉRIENCE CIBLE
# =====================================================================
doc.add_heading("2. Expérience cible", level=1)
rule()
para("Le parcours doit tenir en cinq gestes :")

steps = [
    ("1", "Parler", "L’utilisateur écrit ou dicte ce qu’il veut faire, sans structure imposée."),
    ("2", "Vérifier ce que Ling a compris", "Une carte affiche l’intention, le titre, le type, la valeur, l’unité et la fréquence."),
    ("3", "Compléter uniquement les manques", "Une question à la fois, avec une raison et des choix."),
    ("4", "Choisir une structure si ambiguïté", "Ling propose deux ou trois organisations, avec leurs conséquences."),
    ("5", "Créer ou exécuter", "L’utilisateur valide, modifie, ou exécute directement une Ling reconnue."),
]
for n, title, body in steps:
    t = doc.add_table(rows=1, cols=2)
    t.autofit = False
    t.columns[0].width = Cm(1.0)
    t.columns[1].width = Cm(16.0)
    c0, c1 = t.rows[0].cells
    shade(c0, GOLD)
    cell_margins(c0, 50, 40, 50, 40)
    p0 = c0.paragraphs[0]
    p0.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r0 = p0.add_run(n)
    r0.bold = True
    r0.font.size = Pt(11)
    r0.font.color.rgb = RGBColor.from_string(WHITE)
    cell_margins(c1, 50, 90, 50, 90)
    p1 = c1.paragraphs[0]
    p1.paragraph_format.space_after = Pt(0)
    r1 = p1.add_run(title)
    r1.bold = True
    r1.font.size = Pt(9.8)
    r1.font.color.rgb = RGBColor.from_string(NAVY)
    r2 = p1.add_run("  " + body)
    r2.font.size = Pt(9.2)
    r2.font.color.rgb = RGBColor.from_string(TEXT)
    doc.add_paragraph().paragraph_format.space_after = Pt(1)

doc.add_heading("Règles d’interface", level=2)
for text in [
    "Une question principale par écran.",
    "Deux informations maximum si elles sont indissociables.",
    "Le reste sous « Plus d’options » ou dans une étape suivante.",
    "Chaque question explique pourquoi elle est posée.",
    "Chaque proposition est modifiable.",
    "L’aperçu final montre la Ling telle qu’elle sera créée.",
]:
    bullet(text)

callout("Test d’acceptation UX", "Une personne qui n’a jamais utilisé Ling doit pouvoir créer une Ling complexe sans lire de tutoriel, uniquement en parlant et en répondant à des questions compréhensibles.", GREEN, "✓")
page_break()

# =====================================================================
# 3. ARCHITECTURE
# =====================================================================
doc.add_heading("3. Architecture d’intelligence", level=1)
rule()
para("Le moteur doit rester local, déterministe et explicable. Une brique d’IA distante peut être ajoutée plus tard, mais elle ne doit jamais être nécessaire au parcours de base.")

doc.add_heading("3.1 Pipeline", level=2)
pipe = [
    "1. Normalisation de la phrase",
    "2. Segmentation (phrases, virgules, « et », « puis »)",
    "3. Détection de l’intention",
    "4. Extraction des entités (valeurs, unités, dates, moments, personnes)",
    "5. Classification du type de Ling",
    "6. Remplissage des paramètres",
    "7. Détection des manques",
    "8. Détection des ambiguïtés",
    "9. Construction du guide",
    "10. Aperçu et validation",
    "11. Création ou exécution",
    "12. Apprentissage local",
]
for s in pipe:
    para(s, size=9.8, space_after=2)

doc.add_heading("3.2 Modules recommandés", level=2)
code_block([
    "utils/intelligence/",
    "  normalize.ts          texte, accents, nombres, unités",
    "  lexicons.ts           verbes, unités, moments, types",
    "  intent.ts             création / exécution / rapport / etc.",
    "  entities.ts           valeur, unité, fréquence, dates, cardinalité",
    "  lingTypeClassifier.ts scores et alternatives de type",
    "  slotSchemas.ts        paramètres requis par type",
    "  missingSlots.ts       manques + raison + options",
    "  ambiguity.ts          ambiguïtés et choix",
    "  guideBuilder.ts       questions, propositions, aperçu",
    "  executionMatcher.ts   rapprochement avec les Ling existantes",
    "  parse.ts              orchestration et sortie structurée",
])

doc.add_heading("3.3 Principe de conception", level=2)
for text in [
    "Chaque module est une fonction pure testable.",
    "Chaque valeur extraite porte une confiance et une source.",
    "Le guide ne dépend pas de l’interface : il produit une structure de questions.",
    "L’interface peut changer sans réécrire le moteur.",
    "Les règles sont extensibles par lexique et par test.",
]:
    bullet(text)

page_break()

# =====================================================================
# 4. INTENTIONS
# =====================================================================
doc.add_heading("4. Taxonomie des intentions", level=1)
rule()
table(
    ["Intention", "Marqueurs naturels", "Exemples"],
    [
        ("Créer", "verbe d’action, fréquence, durée, « je veux », « chaque », « pendant »", "marcher 5 minutes tous les jours"),
        ("Exécuter", "passé, hier, ce matin, quantité réalisée, nom de Ling", "j’ai lu 12 pages hier"),
        ("Rapporter", "ressenti, difficulté, commentaire, bilan", "la prière a été difficile ce matin"),
        ("Consulter", "où j’en suis, combien, progression", "où en est ma marche ?"),
        ("Modifier", "change, augmente, réduis, objectif", "passe mon objectif à 10 km"),
        ("Organiser", "combiner, regrouper, fusionner", "combine lecture et marche"),
        ("Collaborer", "groupe, membres, équipe, partager", "un groupe de 3 personnes pour lire"),
    ],
    widths=[2.3, 7.2, 7.2],
    font_size=8.2,
)

doc.add_heading("4.1 Priorités de détection", level=2)
para("L’ordre importe. Une phrase peut contenir plusieurs marqueurs.")
for text in [
    "1. Groupe / collaboration si « groupe », « membres », « équipe ».",
    "2. Organisation si « combiner », « regrouper ».",
    "3. Consultation si « où en est », « combien ».",
    "4. Modification si un verbe de changement vise un objectif.",
    "5. Création si projection, fréquence, durée ou verbe d’action.",
    "6. Exécution si passé, date passée et quantité réalisée.",
    "7. Rapport si commentaire subjectif.",
]:
    bullet(text)

callout("Règle critique", "« marcher 5 minutes tous les jours » est une création, pas une exécution. La fréquence « tous les jours » projette l’action dans le futur. À l’inverse, « j’ai marché 5 minutes » est une exécution.", RED, "!")
page_break()

# =====================================================================
# 5. LANGAGE
# =====================================================================
doc.add_heading("5. Compréhension du langage", level=1)
rule()
doc.add_heading("5.1 Entités à extraire", level=2)
table(
    ["Entité", "Exemples", "Traitement"],
    [
        ("Valeur", "5, 12, 10, 3", "nombre + unité suivante"),
        ("Unité", "minutes, km, pages, heures, FCFA", "lexique d’alias"),
        ("Fréquence", "tous les jours, chaque matin, 3 fois par semaine", "normalisation"),
        ("Durée", "pendant 7 jours, sur 4 semaines", "jours / semaines / mois"),
        ("Date de fin", "jusqu’au 2 janvier, avant mars", "date relative ou absolue"),
        ("Moments", "matin, midi, soir", "liste de créneaux"),
        ("Personnes", "3 personnes, mon équipe, mes amis", "cardinalité + rôle"),
        ("Produits / entités", "3 médicaments, 5 prospect", "liste ou cardinalité"),
    ],
    widths=[2.4, 7.0, 7.2],
    font_size=8.2,
)

doc.add_heading("5.2 Lexique par type de Ling", level=2)
table(
    ["Type", "But", "Formulations naturelles"],
    [
        ("Valeur simple", "saisir un nombre", "lire 10 pages, marcher 5 km, boire 2 litres"),
        ("Comptage", "cumuler un compteur", "30 pompes, compter mes verres, +1 à chaque fois"),
        ("Chronomètre", "mesurer une durée", "prier 15 minutes, chronométrer ma lecture"),
        ("Chronocompta", "durée fractionnée en paliers", "12 h par tranches de 12 min, 60 sessions de 12 min"),
        ("Pointage", "cocher des points", "checklist, contrôler, appeler 5 personnes"),
        ("Liste calculée", "lignes et montants", "dépenses, budget, courses avec prix"),
        ("Pointage calculé", "score pondéré", "critères, points, évaluation"),
        ("Évolution", "étapes", "workflow, paliers, progression par étapes"),
        ("Rechute", "arrêt dans le temps", "arrêter les réseaux, jours sans, sevrage"),
        ("Exécution", "fait / non fait", "faire, prise du matin, tâche faite"),
        ("Todo list", "liste de tâches", "missions, corvées, à faire"),
        ("Programme", "séances", "programme de 84 jours, planning d’entraînement"),
        ("Liste comptage", "personnes nommées", "prospects, contacts, participants"),
        ("Groupe", "plusieurs personnes", "groupe de 3, équipe, avec mes amis"),
        ("Combinaison", "suivre plusieurs Ling", "les deux, ensemble, combiner"),
    ],
    widths=[2.7, 4.6, 9.2],
    font_size=8.0,
)
page_break()

# =====================================================================
# 6. CLASSIFICATION
# =====================================================================
doc.add_heading("6. Classification des Ling", level=1)
rule()
para("Chaque type reçoit un score. Le meilleur score devient la proposition principale ; les suivants deviennent des alternatives explicites.")

doc.add_heading("6.1 Signaux de score", level=2)
for text in [
    "Verbe d’action : marcher, lire, prier, compter, cocher, chronométrer.",
    "Unité : minutes → chronomètre ou chronocompta ; pages → valeur simple ou pointage.",
    "Structure : « par tranches de » → chronocompta ; « cocher » → pointage.",
    "Cardinalité : « 3 personnes » → groupe ou liste comptage.",
    "Temporalité : « arrêter », « jours sans » → rechute.",
    "Montants : FCFA, prix, dépenses → liste calculée.",
]:
    bullet(text)

doc.add_heading("6.2 Seuils de confiance", level=2)
table(
    ["Confiance", "Comportement"],
    [
        ("≥ 0,80", "Proposition directe, entièrement modifiable."),
        ("0,50 – 0,79", "Proposition avec explication et alternative visible."),
        ("< 0,50", "Question de clarification avant toute création."),
    ],
    widths=[3.0, 13.8],
    font_size=8.5,
)

doc.add_heading("6.3 Arbre de décision simplifié", level=2)
code_block([
    "si groupe/membres/équipe",
    "  → collaboration",
    "sinon si arrêter / sans / sevrage",
    "  → rechute",
    "sinon si montants / dépenses / budget",
    "  → liste calculée",
    "sinon si « par tranches de » / « paliers » / « 12 min x 60 »",
    "  → chronocompta",
    "sinon si durée + verbe",
    "  → chronomètre",
    "sinon si quantité + verbe",
    "  → valeur simple ou comptage",
    "sinon si liste de points / cocher",
    "  → pointage",
    "sinon si passé + quantité",
    "  → exécution",
    "sinon",
    "  → créer une valeur simple par défaut, avec alternatives",
])

doc.add_heading("6.4 Types ambigus fréquents", level=2)
table(
    ["Phrase", "Candidats", "Question de clarification"],
    [
        ("marcher 5 minutes tous les jours", "Valeur simple / Chronomètre", "Saisie manuelle ou chronométrage ?"),
        ("lire 10 pages", "Valeur simple / Pointage", "Nombre de pages ou pages cochées ?"),
        ("faire 30 pompes", "Comptage / Pointage", "Compteur cumulé ou checklist ?"),
        ("appeler 5 personnes", "Pointage / Liste comptage", "5 points ou 5 personnes nommées ?"),
        ("arrêter les réseaux", "Rechute / Exécution", "Suivi dans le temps ou oui/non ?"),
        ("routine matinale", "Combinaison / Todo / plusieurs Ling", "Une routine globale ou des Ling séparées ?"),
        ("3 médicaments matin midi soir", "Pointage / Todo / 3 Ling / combinaison", "Tous les médicaments aux 3 moments ?"),
    ],
    widths=[5.0, 5.0, 7.0],
    font_size=7.9,
)
page_break()

# =====================================================================
# 7. COMPOSITION
# =====================================================================
doc.add_heading("7. Couche de composition", level=1)
rule()
para("La couche de composition est la différence entre un simple analyseur de texte et une intelligence de structuration. Elle intervient quand une phrase contient plusieurs entités, plusieurs moments ou plusieurs actions.")

doc.add_heading("7.1 Détecter la cardinalité", level=2)
para("« 3 médicaments matin, midi et soir » contient deux dimensions :")
for text in [
    "3 entités (médicaments)",
    "3 moments (matin, midi, soir)",
    "donc potentiellement 9 occurrences par jour",
]:
    bullet(text)

callout("Ne jamais supposer", "Ling ne doit pas créer 9 Ling. Elle doit d’abord demander si les 3 médicaments sont pris aux 3 moments, ou si un médicament différent est pris à chaque moment.", RED, "!")

doc.add_heading("7.2 Structures possibles", level=2)
table(
    ["Structure", "Quand la proposer", "Conséquence"],
    [
        ("1 Pointage unique", "un seul médicament par moment, ou une seule checklist quotidienne", "1 exécution / jour"),
        ("3 Pointage par moment", "les 3 médicaments sont pris à chaque moment", "3 exécutions / jour"),
        ("1 Todo list", "les heures doivent être visibles, peu de répétition", "3 ou 9 tâches / jour"),
        ("3 Ling d’exécution", "suivi séparé par médicament demandé", "3 Ling, exécutions multiples"),
        ("Combinaison", "vue globale de plusieurs Ling", "lecture agrégée, sources conservées"),
    ],
    widths=[3.5, 8.0, 5.5],
    font_size=8.1,
)

doc.add_heading("7.3 Exemple médicaments — décision", level=2)
code_block([
    "Phrase : Boire mes 3 médicaments matin, midi et soir",
    "",
    "Question 1 :",
    "Chaque médicament est-il pris aux trois moments ?",
    "  A. Oui, les 3 à chaque moment → 9 prises / jour",
    "  B. Non, un seul médicament par moment → 3 prises / jour",
    "",
    "Si A :",
    "  3 Pointage : Matin, Midi, Soir",
    "  + 1 Combinaison : Médicaments quotidiens",
    "",
    "Si B :",
    "  1 Pointage : Médicaments",
    "  3 points : matin, midi, soir",
], small=True)

doc.add_heading("7.4 Règles de composition", level=2)
for text in [
    "Détecter les entités et les moments séparément.",
    "Calculer la cardinalité avant de proposer.",
    "Proposer au maximum trois structures.",
    "Expliquer la conséquence de chaque structure.",
    "Ne jamais créer plusieurs Ling sans validation.",
    "Conserver les Ling sources d’une combinaison.",
]:
    bullet(text)
page_break()

# =====================================================================
# 8. GUIDE
# =====================================================================
doc.add_heading("8. Guide de complétion", level=1)
rule()
para("Le guide ne pose que les questions nécessaires. Chaque question contient quatre éléments.")

doc.add_heading("8.1 Structure d’une question", level=2)
table(
    ["Élément", "Rôle", "Exemple"],
    [
        ("Ce que j’ai compris", "Rassurer et rendre la proposition vérifiable", "Marcher 5 minutes, chaque jour."),
        ("La question", "Une seule décision", "Pendant combien de temps ?"),
        ("Pourquoi", "Expliquer l’utilité réelle", "Sans fin, je ne peux pas calculer le rythme."),
        ("Choix + proposition", "Réduire l’effort", "30 jours, 90 jours, date, sans fin."),
    ],
    widths=[4.0, 6.0, 7.0],
    font_size=8.2,
)

doc.add_heading("8.2 Exemple de manque", level=2)
para("Phrase : « marcher 5 minutes tous les jours »")
para("Compris : titre, valeur, unité, fréquence.")
para("Manque : durée totale.")
code_block([
    "J’ai compris :",
    "Marcher 5 minutes, chaque jour.",
    "",
    "Il me manque la durée totale.",
    "Pourquoi ? Sans date de fin, le rythme ne peut pas être calculé.",
    "",
    "Proposition : 30 jours",
    "Choix : 30 jours · 90 jours · Jusqu’à une date · Sans fin",
    "Modifier",
])

doc.add_heading("8.3 Règles de ton", level=2)
for text in [
    "Ne pas dire « remplissez le champ ».",
    "Dire « il me manque… » et expliquer l’usage.",
    "Ne jamais demander une information déjà déduite.",
    "Toujours proposer une réponse par défaut.",
    "Toujours laisser Modifier.",
]:
    bullet(text)

callout("Guide, pas formulaire", "Un écran ne doit jamais afficher quatre champs vides. Il affiche une décision, une raison, des choix, une proposition.", GREEN, "→")
page_break()

# =====================================================================
# 9. AMBIGUÏTÉS
# =====================================================================
doc.add_heading("9. Ambiguïtés et choix", level=1)
rule()
para("Une ambiguïté est une phrase qui peut produire deux structures différentes et défendables. Ling ne choisit pas silencieusement.")

doc.add_heading("9.1 Catalogue", level=2)
table(
    ["Phrase", "Interprétations", "Question"],
    [
        ("prier 12 h par 12 min en 7 jours", "12 h au total / 12 h par jour", "12 h au total ou chaque jour ?"),
        ("marcher 5 minutes", "valeur saisie / chronomètre", "Saisie ou chronométrage ?"),
        ("lire 10 pages", "valeur / pointage", "Nombre ou pages cochées ?"),
        ("faire 30 pompes", "comptage / pointage", "Compteur ou checklist ?"),
        ("appeler 5 personnes", "pointage / liste nommée", "Points ou personnes ?"),
        ("arrêter les réseaux", "rechute / exécution", "Arrêt suivi ou oui/non ?"),
        ("3 médicaments matin midi soir", "3 / 9 prises, pointage / todo / Ling", "Tous les médicaments aux 3 moments ?"),
        ("Fer 12 500", "12 × 500 / montant direct", "Quelle interprétation ?"),
    ],
    widths=[5.2, 6.2, 6.0],
    font_size=7.9,
)

doc.add_heading("9.2 Forme d’une question d’ambiguïté", level=2)
code_block([
    "Je peux comprendre cette phrase de deux façons :",
    "",
    "1. Valeur simple",
    "   Je saisis 5 minutes après chaque marche.",
    "",
    "2. Chronomètre",
    "   Je lance un chronomètre et Ling mesure la durée réelle.",
    "",
    "Laquelle correspond à votre pratique ?",
], small=True)

doc.add_heading("9.3 Règle des trois propositions", level=2)
for text in [
    "Toujours proposer la structure la plus probable en premier.",
    "Proposer au maximum deux alternatives.",
    "Expliquer la différence en une phrase concrète.",
    "Ne pas utiliser de jargon technique.",
    "Laisser « Aucune ne correspond » pour reformuler.",
]:
    bullet(text)
page_break()

# =====================================================================
# 10. CRÉATION / EXÉCUTION
# =====================================================================
doc.add_heading("10. Création et exécution", level=1)
rule()
para("Le même champ de parole doit servir à créer et à exécuter. La différence se joue sur le temps, la quantité et la correspondance avec une Ling existante.")

doc.add_heading("10.1 Règles de distinction", level=2)
table(
    ["Phrase", "Intention", "Raison"],
    [
        ("marcher 5 minutes tous les jours", "Créer", "fréquence, projection"),
        ("lire 10 pages par jour", "Créer", "fréquence"),
        ("j’ai lu 12 pages hier", "Exécuter", "passé + quantité"),
        ("marcher 3 km", "Exécuter si Ling existante", "quantité réalisée"),
        ("3 km hier", "Exécuter", "passé"),
        ("prière faite ce matin", "Exécuter", "fait"),
        ("je veux arrêter les réseaux", "Créer", "projection"),
    ],
    widths=[6.0, 5.0, 6.0],
    font_size=8.2,
)

doc.add_heading("10.2 Exécution avec début ou fin de nom", level=2)
para("L’utilisateur peut écrire le début ou la fin du nom d’une Ling dans sa phrase.")
code_block([
    "lire 12 pages",
    "→ Ling reconnue : Valeur simple — lire 12 pages",
    "",
    "Proposition :",
    "Exécuter cette Ling ?",
    "Valeur : 12 pages",
    "Date : aujourd’hui",
    "",
    "[ Exécuter ]  [ Continuer la saisie ]  [ Choisir une autre Ling ]",
])
para("Si l’utilisateur clique Exécuter, l’exécution est enregistrée et le rapport est généré. S’il continue, il ajoute commentaire, photo, date, puis valide.")

doc.add_heading("10.3 Aucune Ling correspondante", level=2)
for text in [
    "Ne pas échouer.",
    "Proposer de créer une Ling à partir de la phrase.",
    "Montrer la quantité et la date comprises.",
    "Laisser choisir une autre Ling existante.",
]:
    bullet(text)

callout("Cohérence", "Une phrase au futur crée. Une phrase au passé exécute. Une phrase sans temps mais avec une quantité cherche une Ling existante, puis propose une création si aucune ne correspond.", NAVY_2, "→")
page_break()

# =====================================================================
# 11. CONTRAT DE DONNÉES
# =====================================================================
doc.add_heading("11. Contrat de données", level=1)
rule()
para("Le moteur produit un objet unique, consommé par le guide et par l’interface. Aucune question n’est codée en dur dans l’écran.")

doc.add_heading("11.1 Sortie du parseur", level=2)
code_block([
    "{",
    "  \"raw\": \"marcher 5 minutes tous les jours\",",
    "  \"intent\": \"create\",",
    "  \"confidence\": 0.91,",
    "  \"draft\": {",
    "    \"title\": \"Marcher 5 minutes\",",
    "    \"type\": \"valeur_simple\",",
    "    \"targetValue\": 5,",
    "    \"unit\": \"minutes\",",
    "    \"frequency\": \"Chaque jour\"",
    "  },",
    "  \"slots\": {",
    "    \"targetValue\": { \"value\": 5, \"confidence\": 0.98, \"source\": \"5\" },",
    "    \"unit\": { \"value\": \"minutes\", \"confidence\": 0.98, \"source\": \"minutes\" },",
    "    \"frequency\": { \"value\": \"Chaque jour\", \"confidence\": 0.95, \"source\": \"tous les jours\" },",
    "    \"startDate\": { \"value\": null, \"confidence\": 0, \"source\": \"missing\" },",
    "    \"endDate\": { \"value\": null, \"confidence\": 0, \"source\": \"missing\" }",
    "  },",
    "  \"missing\": [",
    "    { \"slot\": \"durationDays\", \"why\": \"Sans fin, le rythme est incalculable.\",",
    "      \"options\": [30, 90, \"date\", \"sans fin\"], \"default\": 30 }",
    "  ],",
    "  \"ambiguities\": [],",
    "  \"needsConfirmation\": true",
    "}",
], small=True)

doc.add_heading("11.2 Interface TypeScript", level=2)
code_block([
    "type SmartIntent = 'create' | 'execute' | 'report' | 'consult' |",
    "  'modify' | 'organize' | 'collaborate';",
    "",
    "type Slot<T> = {",
    "  value: T | null;",
    "  confidence: number;",
    "  source: 'phrase' | 'usage' | 'default' | 'missing';",
    "  editable: boolean;",
    "};",
    "",
    "type MissingSlot = {",
    "  slot: string;",
    "  why: string;",
    "  question: string;",
    "  options: Array<{ label: string; value: unknown }>;",
    "  default?: unknown;",
    "};",
    "",
    "type Ambiguity = {",
    "  slot: string;",
    "  question: string;",
    "  candidates: Array<{ label: string; description: string; value: unknown }>;",
    "};",
], small=True)

doc.add_heading("11.3 Règles du contrat", level=2)
for text in [
    "Aucune valeur inventée sans source « default » explicite.",
    "Toute valeur est éditable.",
    "Le guide ne pose que les questions présentes dans missing ou ambiguities.",
    "Un changement manuel met à jour la valeur et retire le manque correspondant.",
    "L’aperçu final est généré à partir du même objet.",
]:
    bullet(text)
page_break()

# =====================================================================
# 12. EXEMPLES
# =====================================================================
doc.add_heading("12. Exemples de bout en bout", level=1)
rule()
para("Chaque exemple indique : la phrase, ce que Ling comprend, ce qui manque, ce qu’elle propose, et le résultat final. Ces exemples constituent la base des tests de recette.")

examples = [
    (
        "12.1 Marcher 5 minutes tous les jours",
        "marcher 5 minutes tous les jours",
        ["Intention : créer", "Titre : Marcher 5 minutes", "Type : Valeur simple", "Objectif : 5 minutes", "Fréquence : chaque jour"],
        ["Durée totale"],
        ["Question : pendant combien de temps ?", "Pourquoi : sans fin, le rythme est incalculable.", "Proposition : 30 jours", "Choix : 30 / 90 / date / sans fin"],
        "Ling : « Marcher 5 minutes », valeur simple, 5 minutes, chaque jour, 30 jours.",
    ),
    (
        "12.2 Prier 12 h par 12 min en 7 jours",
        "Prier 12h par 12min en 7 jours",
        ["Intention : créer", "Type : Chronocompta", "Total : 720 minutes", "Palier : 12 minutes", "Durée : 7 jours", "Paliers : 60"],
        ["12 h au total ou 12 h par jour", "Date de début", "Heures de rappel"],
        ["Question : 12 h au total ou chaque jour ?", "Si total : 60 paliers de 12 min", "Si par jour : 420 paliers sur 7 jours"],
        "Chronocompta « Prière 12 h », 720 min, paliers de 12 min, 7 jours, 60 paliers.",
    ),
    (
        "12.3 1 heure de sport jusqu’au 2 janvier",
        "1 heure de sport jusqu’au 2 janvier",
        ["Intention : créer", "Durée : 60 minutes", "Fin : 2 janvier", "Type : Chronomètre"],
        ["Fréquence", "Date de début"],
        ["Question : à quelle fréquence ?", "Choix : chaque jour / 3 fois par semaine / une fois", "Date de début proposée : aujourd’hui"],
        "Chronomètre « Sport », 60 minutes, fin 2 janvier, fréquence choisie.",
    ),
    (
        "12.4 Groupe de 3 personnes pour la Bible",
        "un groupe de 3 personnes pour la lecture de la bible",
        ["Intention : collaborer", "Structure : groupe", "Titre : Lecture de la bible", "Membres : 3"],
        ["Noms des membres", "Objectif", "Fréquence"],
        ["Continuer vers Groupes", "Ajouter les 3 membres", "Définir l’objectif et la fréquence"],
        "Groupe « Lecture de la bible », 3 membres, objectif et fréquence à compléter.",
    ),
    (
        "12.5 Trois médicaments matin midi soir",
        "Boire mes 3 médicaments matin, midi et soir",
        ["3 médicaments", "3 moments", "Cardinalité potentielle : 9 prises"],
        ["Tous les médicaments aux 3 moments ?", "Structure souhaitée"],
        ["A. 3 Pointage par moment + combinaison", "B. 1 Pointage unique", "C. Todo list"],
        "Si A : Matin / Midi / Soir, 3 points chacun, combinaison globale.",
    ),
    (
        "12.6 Lire 10 pages",
        "lire 10 pages",
        ["Intention : créer", "Valeur : 10", "Unité : pages", "Type probable : Valeur simple"],
        ["Fréquence", "Durée", "Type exact"],
        ["Valeur simple ou pointage ?", "Chaque jour ou une fois ?", "30 jours proposés"],
        "Valeur simple « Lire 10 pages », 10 pages, fréquence choisie.",
    ),
    (
        "12.7 J’ai lu 12 pages hier",
        "j’ai lu 12 pages hier",
        ["Intention : exécuter", "Valeur : 12 pages", "Date : hier", "Ling probable : Lire 12 pages"],
        ["Choix de la Ling si plusieurs"],
        ["Exécuter « Lire 12 pages » ?", "Continuer la saisie", "Choisir une autre Ling"],
        "Exécution de la Ling, valeur 12, date d’hier, rapport généré.",
    ),
    (
        "12.8 Trente pompes",
        "faire 30 pompes",
        ["Intention : créer", "Type : Comptage", "Valeur : 30", "Unité : pompes"],
        ["Fréquence", "Durée"],
        ["Type proposé : comptage", "Alternative : pointage", "Chaque jour ? 30 jours ?"],
        "Comptage « Pompes », 30 par jour, incrément de 1.",
    ),
    (
        "12.9 Suivre mes dépenses",
        "suivre mes dépenses",
        ["Intention : créer", "Type : Liste calculée", "Organisation : à confirmer"],
        ["Liste unique ou multiple", "Référence : aucune / objectif / budget", "Devise"],
        ["Liste unique par défaut", "Budget optionnel", "Devise FCFA"],
        "Liste calculée, saisie libre, référence facultative.",
    ),
    (
        "12.10 Arrêter les réseaux",
        "arrêter les réseaux sociaux",
        ["Intention : créer", "Type : Rechute", "Titre : Arrêt des réseaux"],
        ["Objectif en jours", "Date de début"],
        ["Proposition : 30 jours", "Choix : 30 / 90 / date"],
        "Rechute, 30 jours sans réseaux, point quotidien.",
    ),
    (
        "12.11 Appeler cinq personnes",
        "appeler 5 personnes",
        ["Intention : créer", "Type : Pointage", "5 points"],
        ["Noms ou points génériques", "Fréquence"],
        ["Pointage avec 5 points", "Alternative : Liste comptage nommée", "Chaque jour ?"],
        "Pointage « Appels », 5 points, check-list quotidienne.",
    ),
]

for title, phrase, understood, missing, proposal, result in examples:
    doc.add_heading(title, level=2)
    rich([("Phrase : ", True, NAVY), (phrase, False, TEXT)], size=9.5)
    rich([("Compris : ", True, GREEN), (" · ".join(understood), False, TEXT)], size=9.0)
    rich([("Manque : ", True, RED), (" · ".join(missing), False, TEXT)], size=9.0)
    rich([("Proposition : ", True, GOLD), (" · ".join(proposal), False, TEXT)], size=9.0)
    rich([("Résultat : ", True, NAVY), (result, False, TEXT)], size=9.0)
    doc.add_paragraph().paragraph_format.space_after = Pt(1)
    if title in ("12.5 Trois médicaments matin midi soir", "12.7 J’ai lu 12 pages hier"):
        page_break()

page_break()

# =====================================================================
# 13. EXÉCUTION
# =====================================================================
doc.add_heading("13. Exécution naturelle", level=1)
rule()
para("L’exécution doit être aussi naturelle que la création. L’utilisateur peut désigner une Ling par son nom, un début de nom ou une formulation proche.")

doc.add_heading("13.1 Flux", level=2)
for s in [
    "1. L’utilisateur saisit « lire 12 pages ».",
    "2. Le moteur reconnaît une quantité et cherche les Ling proches.",
    "3. Si une Ling correspond, il propose une carte d’exécution.",
    "4. L’utilisateur peut exécuter directement.",
    "5. Ou continuer : date, commentaire, photo.",
    "6. Il valide ; le rapport est généré.",
]:
    para(s, size=9.8, space_after=2)

doc.add_heading("13.2 Carte d’exécution", level=2)
code_block([
    "Lire 12 pages",
    "Valeur simple · objectif 120 pages",
    "",
    "Valeur proposée : 12 pages",
    "Date : aujourd’hui",
    "",
    "[ Exécuter ]  [ Continuer ]  [ Autre Ling ]",
])

doc.add_heading("13.3 Règles de matching", level=2)
for text in [
    "Correspondance exacte du titre : priorité haute.",
    "Début ou fin de titre : priorité moyenne.",
    "Même unité et même verbe : bonus.",
    "Plusieurs Ling proches : demander laquelle.",
    "Aucune Ling : proposer la création.",
]:
    bullet(text)

callout("Ne jamais exécuter par erreur", "Si deux Ling sont également plausibles, Ling demande confirmation. Une exécution ne doit jamais être enregistrée sur la mauvaise Ling.", RED, "!")
page_break()

# =====================================================================
# 14. IMPLÉMENTATION
# =====================================================================
doc.add_heading("14. Implémentation et tests", level=1)
rule()
doc.add_heading("14.1 Algorithme de classification", level=2)
code_block([
    "function classify(normalized, entities) {",
    "  const candidates = [];",
    "  for (const rule of TYPE_RULES) {",
    "    const score = rule.score(normalized, entities);",
    "    if (score > 0) candidates.push({ type: rule.type, score, evidence: rule.id });",
    "  }",
    "  candidates.sort((a, b) => b.score - a.score);",
    "  return {",
    "    primary: candidates[0] ?? null,",
    "    alternatives: candidates.slice(1, 3),",
    "    confidence: normalizeScore(candidates[0]?.score ?? 0),",
    "  };",
    "}",
], small=True)

doc.add_heading("14.2 Tests unitaires", level=2)
table(
    ["ID", "Phrase", "Attendu"],
    [
        ("NL-01", "marcher 5 minutes tous les jours", "création, valeur simple, 5 min, chaque jour"),
        ("NL-02", "prier 12h par 12min en 7 jours", "chronocompta, 720 min, 12 min, 7 jours, 60 paliers"),
        ("NL-03", "1 heure de sport jusqu’au 2 janvier", "chronomètre, 60 min, fin 2 janvier"),
        ("NL-04", "groupe de 3 personnes pour la lecture", "groupe, 3 membres, titre Lecture"),
        ("NL-05", "3 médicaments matin midi soir", "composition, 3 entités, 3 moments, question"),
        ("NL-06", "j’ai lu 12 pages hier", "exécution, 12 pages, hier"),
        ("NL-07", "lire 10 pages", "création, valeur simple ou pointage, ambiguïté"),
        ("NL-08", "faire 30 pompes", "comptage, 30"),
        ("NL-09", "arrêter les réseaux", "rechute"),
        ("NL-10", "appeler 5 personnes", "pointage ou liste comptage, ambiguïté"),
    ],
    widths=[1.6, 8.5, 7.0],
    font_size=7.8,
)

doc.add_heading("14.3 Tests d’interface", level=2)
for text in [
    "Le guide ne montre qu’une question à la fois.",
    "Chaque question affiche Pourquoi.",
    "Chaque proposition peut être modifiée.",
    "L’aperçu final reflète les modifications.",
    "Une ambiguïté ne peut pas être ignorée.",
    "Une exécution ne peut pas être enregistrée sans confirmation si plusieurs Ling matchent.",
]:
    bullet(text)

doc.add_heading("14.4 Journalisation et qualité", level=2)
for text in [
    "Journaliser la phrase, l’intention, le type, la confiance et les questions posées.",
    "Ne pas journaliser de données de santé ou de contenu sensible.",
    "Mesurer : taux de création complétée, nombre de questions, taux de modification.",
    "Conserver les tests de régression pour chaque nouvelle formulation.",
]:
    bullet(text)
page_break()

# =====================================================================
# 15. ROADMAP
# =====================================================================
doc.add_heading("15. Feuille de route et passation", level=1)
rule()

doc.add_heading("15.1 Phase 1 — socle", level=2)
for text in [
    "Lexiques et normalisation.",
    "Détection d’intention.",
    "Extraction valeur, unité, fréquence, durée.",
    "Classificateur de type.",
]:
    bullet(text)

doc.add_heading("15.2 Phase 2 — guide", level=2)
for text in [
    "Schémas de paramètres par type.",
    "Manques et raisons.",
    "Questions à choix.",
    "Aperçu modifiable.",
]:
    bullet(text)

doc.add_heading("15.3 Phase 3 — composition", level=2)
for text in [
    "Détection multi-entités.",
    "Détection des moments et de la cardinalité.",
    "Structures possibles (pointage, todo, plusieurs Ling, combinaison).",
    "Questions de structure.",
]:
    bullet(text)

doc.add_heading("15.4 Phase 4 — exécution", level=2)
for text in [
    "Matching des Ling existantes.",
    "Carte d’exécution directe.",
    "Continuer la saisie.",
    "Confirmation en cas de doute.",
]:
    bullet(text)

doc.add_heading("15.5 Mardi — objectif de travail", level=2)
table(
    ["Moment", "Livrable"],
    [
        ("Matin", "Lexiques + intention + extraction"),
        ("Midi", "Classificateur + manques"),
        ("Après-midi", "Guide + aperçu"),
        ("Fin de journée", "Tests NL-01 à NL-10"),
    ],
    widths=[3.5, 13.3],
    font_size=8.5,
)

doc.add_heading("15.6 Fichiers de départ", level=2)
code_block([
    "utils/smartInput.ts                  parseur actuel (à renforcer)",
    "components/intelligence/SmartInput.tsx  interface de saisie",
    "components/intelligence/SmartReviewSheets.tsx  aperçus",
    "utils/collectiveDraft.ts             brouillon groupe / combinaison",
    "utils/lingIcons.ts                   icônes et catégories",
    "docs/PROTOCOLE_INTELLIGENCE_LING.md  présent document",
], small=True)

doc.add_heading("15.7 Décisions ouvertes", level=2)
for text in [
    "Faut-il autoriser plusieurs occurrences d’une même Ling le même jour ?",
    "Quel score global pour le pointage à trois options ?",
    "Quelles règles de fusion pour les groupes et combinaisons ?",
    "Quelle politique pour les données de santé et les médicaments ?",
    "Faut-il une IA distante optionnelle ou uniquement local ?",
]:
    bullet(text)
page_break()

# =====================================================================
# 16. ANNEXES
# =====================================================================
doc.add_heading("16. Annexes", level=1)
rule()
doc.add_heading("16.1 Glossaire", level=2)
table(
    ["Terme", "Définition"],
    [
        ("Intention", "Ce que l’utilisateur veut faire : créer, exécuter, consulter…"),
        ("Slot", "Information nécessaire à la Ling : titre, objectif, unité…"),
        ("Manque", "Slot nécessaire mais absent de la phrase."),
        ("Ambiguïté", "Phrase pouvant produire plusieurs structures."),
        ("Cardinalité", "Nombre d’entités ou d’occurrences (3 médicaments × 3 moments)."),
        ("Structure", "Organisation retenue : Ling unique, plusieurs Ling, groupe, combinaison, todo."),
        ("Confiance", "Fiabilité d’une proposition, de 0 à 1."),
    ],
    widths=[3.2, 13.6],
    font_size=8.2,
)

doc.add_heading("16.2 Règles d’or", level=2)
rules = [
    "L’utilisateur parle ; l’application comprend.",
    "Ne demander que ce qui manque.",
    "Expliquer chaque question.",
    "Proposer des choix, pas des formulaires.",
    "Ne jamais inventer une donnée.",
    "Ne jamais créer plusieurs Ling sans validation.",
    "Laisser tout modifier.",
    "Tester chaque formulation.",
]
for i, text in enumerate(rules, 1):
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(4)
    r = p.add_run(f"{i:02d}  ")
    r.bold = True
    r.font.size = Pt(9)
    r.font.color.rgb = RGBColor.from_string(GOLD)
    r2 = p.add_run(text)
    r2.font.size = Pt(9.5)
    r2.font.color.rgb = RGBColor.from_string(TEXT)

doc.add_heading("16.3 Enseignements des tests récents", level=2)
para("Les tests effectués sur les phrases réelles ont déjà révélé plusieurs écarts entre la théorie et le comportement actuel. Ces points doivent guider la prochaine version du moteur et du guide.")
table(
    ["Phrase testée", "Comportement observé", "Décision"],
    [
        ("marcher 5 minutes tous les jours", "création détectée, titre « Marcher 5 minutes », valeur 5 minutes, fréquence chaque jour", "conserver ; ajouter la question de durée"),
        ("un groupe de 3 pers pour la lecture de la bible", "groupe détecté, titre « Lecture de la bible », 3 membres", "conserver ; demander noms, objectif, fréquence"),
        ("Prier 12 h par 12 min en 7 jours", "type chronocompta prévu, mais le wizard affichait « Objectif (paliers) » alors que la valeur était en heures", "libellé corrigé en « Objectif (heures) » + paliers calculés"),
        ("Boire mes 3 médicaments matin midi soir", "composition multi-entités non encore structurée", "priorité : proposer 3 Pointage par moment, 1 Pointage, ou Todo list"),
    ],
    widths=[5.0, 7.2, 4.6],
    font_size=7.9,
)

callout("Le guide doit changer sur un point", "Pour les phrases à plusieurs entités ou plusieurs moments, la première question ne doit pas être « quel champ manque ? » mais « quelle structure voulez-vous ? ». Le guide doit proposer une organisation avant de demander les détails.", RED, "!")

para("Conséquence pour la prochaine version :")
for text in [
    "Ajouter une étape « structure » avant les paramètres pour les phrases multi-entités.",
    "Afficher les conséquences de chaque structure (nombre d’exécutions, nombre de Ling).",
    "Ne jamais créer neuf Ling sans confirmation.",
    "Conserver la possibilité de modifier la structure après le choix.",
    "Ajouter un test de recette pour les médicaments et pour le Chronocompta.",
]:
    bullet(text)

doc.add_heading("16.4 Passage de relais", level=2)
para("Le développement doit commencer par les tests NL-01 à NL-10, puis par le guide. L’interface ne doit pas être développée avant que la sortie du parseur soit stable et testée.")
para("Toute nouvelle règle doit être ajoutée avec : une phrase d’exemple, un test attendu, et une explication visible pour l’utilisateur.")
callout("Critère de réussite", "Une personne peut créer une Ling complexe en parlant naturellement, sans tutoriel, en répondant à moins de trois questions, et en gardant la possibilité de modifier chaque proposition.", GREEN, "✓")

# ---------- save ----------
doc.save(DOCX)
print(DOCX)
