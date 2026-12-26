"""The deck Lite's PowerPoint writer fills (server/lib/drafts/deck.js) — python3 server/scripts/deckTemplate.py [out.pptx]
Three slides: a cover, a slide of lines, a slide with a two-column table. {{...}} marks what is filled in; the writer repeats a line, a row and a
slide as many times as there are. Needs python-pptx (only to make the template again; the server never runs this)."""
import sys, pathlib
from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR, MSO_AUTO_SIZE
from pptx.oxml.ns import qn

INK, SUB, ACCENT, LINE, PALE = (RGBColor.from_string(x) for x in ('1F2937', '5B6472', '1F5FBF', 'D7DCE3', 'F3F6FB'))
FONT = '맑은 고딕'
P = Presentation()
P.slide_width, P.slide_height = Inches(13.333), Inches(7.5)
P.core_properties.title, P.core_properties.author = '', ''
P.element.find(qn('p:sldSz')).attrib.pop('type', None)
blank = P.slide_layouts[6]
# (only the layout in use is kept)
layouts = P.slide_master.slide_layouts
for l in [x for x in layouts if x is not blank and x.name != blank.name]:
    layouts.remove(l)

def text(slide, words, x, y, w, h, size, color=INK, bold=False, align=PP_ALIGN.LEFT, anchor=MSO_ANCHOR.TOP, name=None):
    box = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    if name: box.name = name
    f = box.text_frame
    f.word_wrap, f.vertical_anchor, f.auto_size = True, anchor, MSO_AUTO_SIZE.NONE
    p = f.paragraphs[0]
    p.alignment = align
    run(p, words, size, color, bold)
    return box
def run(p, words, size, color, bold=False):
    r = p.add_run()
    r.text, r.font.size, r.font.bold, r.font.name = words, Pt(size), bold, FONT
    r.font.color.rgb = color
    pr = r._r.get_or_add_rPr()
    ea = pr.makeelement(qn('a:ea'), {'typeface': FONT})
    pr.append(ea)
def bar(slide, x, y, w, h, color):
    s = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(x), Inches(y), Inches(w), Inches(h))
    s.fill.solid(); s.fill.fore_color.rgb = color; s.line.fill.background(); s.shadow.inherit = False
    return s
def frame(slide):
    text(slide, '{{h}}', .8, .55, 11.7, .8, 28, INK, True, anchor=MSO_ANCHOR.MIDDLE, name='title')
    bar(slide, .9, 1.4, .9, .05, ACCENT)
    text(slide, '{{foot}}', .8, 6.95, 10, .35, 11, SUB, name='foot')
    text(slide, '{{page}}', 11.5, 6.95, 1, .35, 11, SUB, align=PP_ALIGN.RIGHT, name='page')

s = P.slides.add_slide(blank)
bar(s, 0, 0, .28, 7.5, ACCENT)
text(s, '{{title}}', 1.1, 2.3, 11, 1.5, 40, INK, True, anchor=MSO_ANCHOR.BOTTOM, name='title')
text(s, '{{subtitle}}', 1.1, 3.95, 11, .9, 20, SUB, name='subtitle')
text(s, '{{meta}}', 1.1, 6.4, 11, .5, 14, SUB, name='meta')

s = P.slides.add_slide(blank)
frame(s)
body = text(s, '{{line}}', .8, 1.75, 11.7, 4.95, 20, INK, name='body')
p = body.text_frame.paragraphs[0]
p.space_after, p.line_spacing = Pt(10), 1.15
ppr = p._p.get_or_add_pPr()
ppr.set('marL', '285750'); ppr.set('indent', '-285750')
bu = ppr.makeelement(qn('a:buFont'), {'typeface': 'Arial'}); ppr.append(bu)
bu = ppr.makeelement(qn('a:buChar'), {'char': '•'}); ppr.append(bu)

s = P.slides.add_slide(blank)
frame(s)
t = s.shapes.add_table(1, 2, Inches(.8), Inches(1.75), Inches(11.7), Inches(.5))
t.name = 'facts'
t.table.first_row = False; t.table.horz_banding = False
t.table.columns[0].width, t.table.columns[1].width = Inches(3.1), Inches(8.6)
for cell, words, color, bold, fill in ((t.table.cell(0, 0), '{{label}}', SUB, True, PALE), (t.table.cell(0, 1), '{{value}}', INK, False, RGBColor(255, 255, 255))):
    cell.fill.solid(); cell.fill.fore_color.rgb = fill
    cell.vertical_anchor = MSO_ANCHOR.MIDDLE
    run(cell.text_frame.paragraphs[0], words, 15, color, bold)
    pr = cell._tc.get_or_add_tcPr()
    for side in ('a:lnT', 'a:lnB'):
        ln = pr.makeelement(qn(side), {'w': '6350'})
        fill_ = ln.makeelement(qn('a:solidFill'), {}); c = fill_.makeelement(qn('a:srgbClr'), {'val': str(LINE)}); fill_.append(c); ln.append(fill_)
        pr.insert(0 if side == 'a:lnT' else 1, ln)
out = sys.argv[1] if len(sys.argv) > 1 else str(pathlib.Path(__file__).resolve().parent.parent / 'assets' / 'deck-template.pptx')
# (python-pptx's own thumbnail and printer settings are not the deck's)
for rels in (P.part.rels, P.part.package._rels):
    for k in [k for k, r in rels.items() if r.reltype.endswith(('/printerSettings', '/thumbnail'))]: rels.pop(k)
P.save(out)
print(out)
