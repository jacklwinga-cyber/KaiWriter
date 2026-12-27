"""Writes a .pptx with python-pptx (not KaiPresent) using PowerPoint's own built-in layouts:
a title slide, bullets with two levels, a table, a picture, speaker notes and a hidden slide."""
import io
import sys
import zlib
import struct

from pptx import Presentation
from pptx.util import Inches, Pt


def png(w, h, rgb):
    raw = b"".join(b"\x00" + bytes(rgb) * w for _ in range(h))
    def chunk(t, d):
        return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b"")


prs = Presentation()
prs.slide_width, prs.slide_height = Inches(13.333), Inches(7.5)

s = prs.slides.add_slide(prs.slide_layouts[0])
s.shapes.title.text = "Quarterly review"
s.placeholders[1].text = "Prepared by the operations team"
s.notes_slide.notes_text_frame.text = "Welcome everyone and thank them for coming."

s = prs.slides.add_slide(prs.slide_layouts[1])
s.shapes.title.text = "What went well"
tf = s.placeholders[1].text_frame
tf.text = "Orders up 12% on last quarter"
p = tf.add_paragraph(); p.text = "Repeat customers: 41"; p.level = 1
p = tf.add_paragraph(); p.text = "Two new suppliers signed"

s = prs.slides.add_slide(prs.slide_layouts[5])
s.shapes.title.text = "Costs by month"
rows = [["Month", "Labour", "Materials"], ["October", "£4,200", "£1,900"], ["November", "£4,650", "£2,050"]]
table = s.shapes.add_table(3, 3, Inches(1), Inches(1.8), Inches(8), Inches(2)).table
for r, row in enumerate(rows):
    for c, v in enumerate(row):
        table.cell(r, c).text = v

s = prs.slides.add_slide(prs.slide_layouts[5])
s.shapes.title.text = "The new workshop"
s.shapes.add_picture(io.BytesIO(png(64, 48, (40, 110, 200))), Inches(1), Inches(1.8), Inches(4), Inches(3))
box = s.shapes.add_textbox(Inches(6), Inches(2), Inches(5), Inches(1)).text_frame
box.text = "Opened in November"
box.paragraphs[0].runs[0].font.size = Pt(28)

s = prs.slides.add_slide(prs.slide_layouts[1])
s.shapes.title.text = "Backup slide"
s.placeholders[1].text = "Only if asked"
s._element.set("show", "0")

prs.save(sys.argv[1])
