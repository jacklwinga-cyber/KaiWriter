"""Reads KaiPresent's exported .pptx files with python-pptx (an independent reader) and prints
what it found as JSON: slide count, the text on each slide and the speaker notes."""
import json
import sys

from pptx import Presentation

out = {}
for path in sys.argv[1:]:
    try:
        prs = Presentation(path)
        slides = []
        for s in prs.slides:
            texts = []
            for shape in s.shapes:
                if shape.has_text_frame:
                    texts.append(shape.text_frame.text)
                if getattr(shape, "has_table", False) and shape.has_table:
                    for row in shape.table.rows:
                        texts.append("\t".join(c.text for c in row.cells))
            notes = s.notes_slide.notes_text_frame.text if s.has_notes_slide else ""
            slides.append({"text": "\n".join(texts), "notes": notes})
        out[path] = {"ok": True, "width": prs.slide_width, "height": prs.slide_height, "slides": slides}
    except Exception as e:  # report every failure, never hide one
        out[path] = {"ok": False, "error": f"{type(e).__name__}: {e}"}
print(json.dumps(out))
