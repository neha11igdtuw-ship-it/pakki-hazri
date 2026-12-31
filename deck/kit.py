"""Shared slide helpers for both decks."""
from pathlib import Path
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.util import Inches, Pt

HERE = Path(__file__).parent
INK, ACCENT, PAPER, WHITE, MUTED = (RGBColor.from_string(c) for c in ("14332B", "F2B33D", "F6F3EA", "FFFFFF", "5D716B"))

prs = Presentation()
prs.core_properties.author = prs.core_properties.last_modified_by = "Neha"
prs.core_properties.title = "Pakki Hazri"
prs.slide_width, prs.slide_height = Inches(13.333), Inches(7.5)


def text(slide, x, y, w, h, content, size=18, color=INK, bold=False):
    frame = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h)).text_frame
    frame.word_wrap = True
    for i, line in enumerate(content.split("\n")):
        p = frame.paragraphs[0] if i == 0 else frame.add_paragraph()
        p.text, p.space_after = line, Pt(8)
        p.font.size, p.font.bold, p.font.color.rgb = Pt(size), bold, color
    return frame


def box(slide, x, y, w, h, title, body, fill=WHITE, ink=INK):
    s = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(x), Inches(y), Inches(w), Inches(h))
    s.adjustments[0] = 0.08
    s.fill.solid()
    s.fill.fore_color.rgb = fill
    s.line.fill.background()
    text(slide, x + 0.2, y + 0.2, w - 0.4, 0.9, title, 20, ink, True)
    text(slide, x + 0.2, y + 1.05, w - 0.4, h - 1.2, body, 16, ink)


def page(title, dark=False, source=""):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    s.background.fill.solid()
    s.background.fill.fore_color.rgb = INK if dark else PAPER
    if title:
        text(s, 0.7, 0.45, 12, 0.9, title, 32, WHITE if dark else INK, True)
        bar = s.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(0.8), Inches(1.3), Inches(1.2), Inches(0.08))
        bar.fill.solid()
        bar.fill.fore_color.rgb = ACCENT
        bar.line.fill.background()
    if source:
        text(s, 0.7, 6.85, 12, 0.4, source, 11, MUTED)
    return s


def shot(slide, name, x, y, h, caption):
    pic = slide.shapes.add_picture(str(HERE / name), Inches(x), Inches(y), height=Inches(h))
    text(slide, x, y + h + 0.05, pic.width / 914400, 0.5, caption, 14, MUTED, True)
