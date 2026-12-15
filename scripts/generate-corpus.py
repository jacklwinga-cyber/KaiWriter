"""
Realistic document corpus for KaiWriter's fidelity tests (src/lib/__tests__/fixtures/corpus).
Each file is a genuine OOXML .docx written with python-docx, so it uses Word's own structures
(styles, numbering, tables, sections, pictures). Run:  python3 scripts/generate-corpus.py
The output is committed; rerunning should only be needed when adding a document.
"""
import io, os
from docx import Document
from docx.enum.section import WD_ORIENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor, Cm

OUT = os.path.join(os.path.dirname(__file__), '..', 'src', 'lib', '__tests__', 'fixtures', 'corpus')
os.makedirs(OUT, exist_ok=True)

def save(doc, name):
    doc.core_properties.author = 'KaiWriter corpus'
    doc.save(os.path.join(OUT, name))

def png(w=480, h=240, colour=(31, 78, 121)):
    from PIL import Image, ImageDraw
    im = Image.new('RGB', (w, h), colour); d = ImageDraw.Draw(im)
    d.rectangle([w // 8, h // 4, w * 7 // 8, h * 3 // 4], outline=(255, 255, 255), width=6)
    b = io.BytesIO(); im.save(b, 'PNG'); b.seek(0); return b

def columns(section, n):
    cols = section._sectPr.find(qn('w:cols'))
    if cols is None:
        cols = OxmlElement('w:cols'); section._sectPr.append(cols)
    cols.set(qn('w:num'), str(n)); cols.set(qn('w:space'), '708')

# 1. Business letter
d = Document()
p = d.add_paragraph(); r = p.add_run('Harbour & Vale Consulting Ltd'); r.bold = True; r.font.size = Pt(16); r.font.color.rgb = RGBColor(0x1F, 0x4E, 0x79)
d.add_paragraph('12 Quay Street, Bristol BS1 4DJ · +44 117 496 0123 · hello@harbourvale.co.uk')
d.add_paragraph('15 December 2026')
d.add_paragraph('Ms Priya Natarajan\nHead of Operations\nNorthgate Logistics plc\n4 Canal Road, Leeds LS12 2DT')
d.add_paragraph('Dear Ms Natarajan,')
d.add_paragraph('Re: Warehouse process review — proposal reference HV-2026-118').runs[0].bold = True
d.add_paragraph('Thank you for meeting us on 9 December. As agreed, this letter sets out the scope, timetable and fees for a twelve-week review of your Leeds and Wakefield sites.')
d.add_paragraph('We propose three phases: discovery, analysis and recommendations. Each phase ends with a short written report and a meeting with your leadership team.')
d.add_paragraph('Our fixed fee is £38,500 excluding VAT, payable in three equal instalments at the end of each phase.')
d.add_paragraph('Yours sincerely,')
d.add_paragraph('\n\nTom Ashworth\nDirector')
save(d, '01-business-letter.docx')

# 2. Invoice with a totals table
d = Document()
d.add_heading('INVOICE', 0)
d.add_paragraph('Invoice no. INV-2026-0417 · Date 15/12/2026 · Due 14/01/2027')
d.add_paragraph('Bill to: Northgate Logistics plc, 4 Canal Road, Leeds LS12 2DT')
t = d.add_table(rows=1, cols=4); t.style = 'Table Grid'
for i, h in enumerate(['Description', 'Qty', 'Unit price', 'Amount']):
    t.rows[0].cells[i].text = h
for row in [('Discovery workshops', '3', '£2,400.00', '£7,200.00'), ('Site process mapping', '2', '£3,150.00', '£6,300.00'), ('Analysis report', '1', '£4,500.00', '£4,500.00')]:
    c = t.add_row().cells
    for i, v in enumerate(row): c[i].text = v
for label, value in [('Subtotal', '£18,000.00'), ('VAT 20%', '£3,600.00'), ('Total due', '£21,600.00')]:
    c = t.add_row().cells; c[2].text = label; c[3].text = value
d.add_paragraph('Payment by bank transfer to Harbour & Vale Consulting Ltd, sort code 20-45-77, account 43871209.')
save(d, '02-invoice.docx')

# 3. CV with bullet lists
d = Document()
d.add_heading('Amira Okafor', 0)
d.add_paragraph('Product designer · Manchester · amira.okafor@example.com')
d.add_heading('Profile', 1)
d.add_paragraph('Product designer with eight years’ experience building accessible web and mobile products for public-sector and retail clients.')
d.add_heading('Experience', 1)
d.add_heading('Lead Designer, Brightline Digital (2022–present)', 2)
for b in ['Led the redesign of a benefits service used by 1.2 million people a year.', 'Introduced a shared design system that cut build time for new pages by 40%.', 'Mentored four junior designers.']:
    d.add_paragraph(b, style='List Bullet')
d.add_heading('Senior Designer, Corner Shop Co. (2018–2022)', 2)
for b in ['Designed the click-and-collect journey across 300 stores.', 'Ran fortnightly usability testing with customers.']:
    d.add_paragraph(b, style='List Bullet')
d.add_heading('Education', 1)
d.add_paragraph('BA (Hons) Graphic Design, University of Salford, 2016 — First Class')
d.add_heading('Skills', 1)
for b in ['Interaction design', 'WCAG 2.2 accessibility', 'Prototyping', 'User research']:
    d.add_paragraph(b, style='List Bullet')
save(d, '03-cv.docx')

# 4. Meeting minutes: numbered actions and an attendance table
d = Document()
d.add_heading('Board meeting minutes', 0)
d.add_paragraph('Thursday 10 December 2026, 14:00–15:30, Room 3 and online')
t = d.add_table(rows=1, cols=2); t.style = 'Table Grid'
t.rows[0].cells[0].text = 'Present'; t.rows[0].cells[1].text = 'Apologies'
c = t.add_row().cells; c[0].text = 'J. Patel (Chair), L. Moreau, S. Chen, R. Ogunleye'; c[1].text = 'D. Kowalski'
d.add_heading('1. Minutes of the last meeting', 1)
d.add_paragraph('Approved without amendment.')
d.add_heading('2. Finance report', 1)
d.add_paragraph('Revenue for Q3 was £1.42m, 6% above forecast. Cash reserves stand at 4.1 months of operating costs.')
d.add_heading('Actions', 1)
for a in ['S. Chen to circulate the revised budget by 18 December.', 'L. Moreau to brief the auditors on the new revenue policy.', 'Chair to confirm the date of the January meeting.']:
    d.add_paragraph(a, style='List Number')
save(d, '04-meeting-minutes.docx')

# 5. Academic essay: block quote, italics, references
d = Document()
d.add_heading('Urban heat islands and street trees', 0)
d.add_paragraph('Abstract').runs[0].bold = True
d.add_paragraph('This essay reviews evidence that street trees reduce local air temperatures in temperate cities, and considers the costs of maintaining them.')
d.add_heading('Introduction', 1)
p = d.add_paragraph('Cities are commonly warmer than their surroundings, a pattern first described as the '); r = p.add_run('urban heat island'); r.italic = True; p.add_run(' effect.')
d.add_paragraph('“Shade from a mature canopy can lower surface temperatures by more than ten degrees on a summer afternoon.”', style='Quote')
d.add_heading('Discussion', 1)
d.add_paragraph('Benefits vary with species, spacing and irrigation. Maintenance costs rise sharply in dry summers.')
d.add_heading('References', 1)
for ref in ['Oke, T. R. (1982) The energetic basis of the urban heat island. Quarterly Journal of the Royal Meteorological Society, 108, 1–24.', 'Bowler, D. E. et al. (2010) Urban greening to cool towns and cities. Landscape and Urban Planning, 97, 147–155.']:
    d.add_paragraph(ref)
save(d, '05-academic-essay.docx')

# 6. Policy with multi-level numbered lists
d = Document()
d.add_heading('Remote working policy', 0)
d.add_heading('Scope', 1)
d.add_paragraph('This policy applies to all employees and contractors.')
d.add_heading('Rules', 1)
d.add_paragraph('Eligibility', style='List Number')
d.add_paragraph('Employees who have completed probation may apply.', style='List Number 2')
d.add_paragraph('Managers decide within ten working days.', style='List Number 2')
d.add_paragraph('Equipment', style='List Number')
d.add_paragraph('The company provides a laptop and headset.', style='List Number 2')
d.add_paragraph('Security', style='List Number')
d.add_paragraph('Confidential papers must not be printed at home.', style='List Number 2')
d.add_paragraph('Approved by the People Committee on 1 November 2026.')
save(d, '06-policy-numbered.docx')

# 7. Newsletter: two-column section after a full-width masthead
d = Document()
d.add_heading('Riverside Community News', 0)
d.add_paragraph('Winter 2026 · Issue 42')
sec = d.add_section(0)  # continuous
columns(sec, 2)
d.add_heading('New library hours', 1)
d.add_paragraph('From January the library opens until 8pm on Tuesdays and Thursdays. ' * 4)
d.add_heading('Allotment waiting list', 1)
d.add_paragraph('Twelve new plots will be available in March. Applications close on 31 January. ' * 4)
d.add_heading('Volunteer of the season', 1)
d.add_paragraph('Congratulations to Margaret Ellis, who has run the Saturday repair café for six years. ' * 3)
save(d, '07-newsletter-columns.docx')

# 8. Report: picture, caption, table, landscape appendix
d = Document()
d.add_heading('Quarterly operations report', 0)
d.add_heading('Summary', 1)
d.add_paragraph('Throughput rose 9% while overtime fell by a quarter.')
d.add_picture(png(), width=Inches(4))
d.add_paragraph('Figure 1: Daily parcels handled, October–December', style='Caption')
t = d.add_table(rows=1, cols=3); t.style = 'Light Grid Accent 1'
for i, h in enumerate(['Site', 'Parcels per hour', 'Change']):
    t.rows[0].cells[i].text = h
for row in [('Leeds', '1,240', '+11%'), ('Wakefield', '980', '+6%')]:
    c = t.add_row().cells
    for i, v in enumerate(row): c[i].text = v
sec = d.add_section()
sec.orientation = WD_ORIENT.LANDSCAPE; sec.page_width, sec.page_height = sec.page_height, sec.page_width
d.add_heading('Appendix A: weekly figures', 1)
d.add_paragraph('Weekly figures are shown in landscape so the full table fits.')
save(d, '08-report-picture-landscape.docx')

# 9. Contract: numbered clauses, page break, signature block
d = Document()
d.add_heading('Services Agreement', 0)
d.add_paragraph('This Agreement is made on 15 December 2026 between Harbour & Vale Consulting Ltd ("the Consultant") and Northgate Logistics plc ("the Client").')
for clause in ['Services. The Consultant will provide the services described in Schedule 1.', 'Fees. The Client will pay the fees in Schedule 2 within 30 days of invoice.', 'Confidentiality. Each party will keep the other\'s confidential information secret.', 'Termination. Either party may end this Agreement on 30 days\' written notice.']:
    d.add_paragraph(clause, style='List Number')
d.add_paragraph().add_run().add_break(WD_BREAK.PAGE)
d.add_heading('Signatures', 1)
t = d.add_table(rows=3, cols=2)
for i, (a, b) in enumerate([('For the Consultant', 'For the Client'), ('Signature: ____________', 'Signature: ____________'), ('Date: ____________', 'Date: ____________')]):
    t.rows[i].cells[0].text = a; t.rows[i].cells[1].text = b
save(d, '09-contract-clauses.docx')

# 10. Multilingual text
d = Document()
d.add_heading('Multilingual sample', 0)
for line in ['English: The quick brown fox jumps over the lazy dog.', 'Français : Où est la bibliothèque ? À côté du café.', 'Deutsch: Größe, Straße, Übung — „Anführungszeichen“.', 'Polski: Zażółć gęślą jaźń.', 'Čeština: Příliš žluťoučký kůň úpěl ďábelské ódy.', 'Ελληνικά: Καλημέρα κόσμε.', 'Русский: Съешь же ещё этих мягких французских булок.', '日本語: こんにちは、世界。', 'العربية: مرحبا بالعالم', 'Symbols: £ € ¥ © ® ™ ± × ÷ ≤ ≥ ≠ → ✓']:
    d.add_paragraph(line)
save(d, '10-multilingual.docx')

# 11. Long handbook (about 20 pages) with many headings
d = Document()
d.add_heading('Staff handbook', 0)
para = ('Every member of staff is expected to read this section and to ask their manager about anything that is unclear. '
        'The handbook is reviewed each year and changes are announced at the all-staff meeting. ')
for ch in range(1, 13):
    d.add_heading(f'Chapter {ch}: Topic {ch}', 1)
    for sub in range(1, 4):
        d.add_heading(f'{ch}.{sub} Detail', 2)
        for _ in range(3):
            d.add_paragraph(para * 2)
save(d, '11-long-handbook.docx')
print('wrote', len(os.listdir(OUT)), 'files to', os.path.abspath(OUT))
