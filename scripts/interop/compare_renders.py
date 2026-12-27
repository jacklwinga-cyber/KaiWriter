# Compares KaiPresent PDFs (<dir>/*.kp.pdf) with LibreOffice renders (<dir>/lo/*.pdf): pages, size, % of pixels that differ.
# Needs poppler (pdfinfo, pdftoppm), Pillow and numpy.
import subprocess, json, glob, os, sys
from PIL import Image
import numpy as np
d = sys.argv[1]
rows = []
for kp in sorted(glob.glob(f'{d}/*.kp.pdf')):
    id = os.path.basename(kp)[:-7]
    lo = f'{d}/lo/{id}.pdf'
    def info(p):
        o = subprocess.run(['pdfinfo', p], capture_output=True, text=True).stdout
        pages = int([l for l in o.splitlines() if l.startswith('Pages:')][0].split()[1])
        size = [l for l in o.splitlines() if l.startswith('Page size:')][0].split(':',1)[1].strip()
        return pages, size
    a, b = info(kp), info(lo)
    os.makedirs(f'{d}/png', exist_ok=True)
    for p, tag in ((kp, 'kp'), (lo, 'lo')):
        subprocess.run(['pdftoppm', '-r', '30', '-png', p, f'{d}/png/{id}-{tag}'], check=True)
    diffs = []
    for i in range(1, a[0] + 1):
        fa = sorted(glob.glob(f'{d}/png/{id}-kp-*{i}.png'))
        fb = sorted(glob.glob(f'{d}/png/{id}-lo-*{i}.png'))
        A = np.asarray(Image.open(fa[-1]).convert('L'), dtype=float)
        B = Image.open(fb[-1]).convert('L').resize((A.shape[1], A.shape[0]))
        B = np.asarray(B, dtype=float)
        diffs.append(round(float(np.mean(np.abs(A - B) > 40) * 100), 1))
    rows.append((id, a, b, diffs))
    print(id, 'pages', a[0], b[0], 'size', a[1], '|', b[1], 'diff%', diffs)
