/**
 * Equations: LaTeX in KaiWriter; Word's own equations (OMML) in .docx files.
 *
 * Export: LaTeX → MathML (KaTeX) → OMML. Import: OMML → LaTeX.
 * Both directions cover what the equation editor makes and what Word's
 * equation tools commonly produce: fractions, scripts, roots, big operators
 * (∑ ∫ ∏ with limits), brackets, accents, functions (sin, lim …) and matrices.
 */

const M_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/math';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// ── MathML → OMML ────────────────────────────────────────────────────────

const NARY = new Set(['∑', '∏', '∐', '∫', '∬', '∭', '∮', '⋃', '⋂', '⋁', '⋀', '⨁', '⨂']);
const ACCENTS: Record<string, string> = { '^': '̂', 'ˆ': '̂', '~': '̃', '˜': '̃', '¯': '̅', '‾': '̅', 'ˉ': '̅', '→': '⃗', '˙': '̇', '¨': '̈', '´': '́', '`': '̀', 'ˇ': '̌', '˘': '̆' };

function run(text: string, plain = false): string {
  if (!text) return '';
  return `<m:r>${plain ? '<m:rPr><m:sty m:val="p"/></m:rPr>' : ''}<w:rPr><w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/></w:rPr><m:t xml:space="preserve">${esc(text)}</m:t></m:r>`;
}

const kids = (el: Element) => Array.from(el.children).filter((c) => c.localName !== 'annotation' && c.localName !== 'annotation-xml');
const e = (inner: string) => `<m:e>${inner}</m:e>`;

function isNaryBase(el: Element | undefined): boolean {
  return Boolean(el && el.localName === 'mo' && NARY.has((el.textContent ?? '').trim()));
}

/** A row of MathML elements; a big operator takes the element after it as its operand. */
function row(elements: Element[]): string {
  let out = '';
  for (let i = 0; i < elements.length; i += 1) {
    const el = elements[i];
    const name = el.localName;
    const scripted = ['msub', 'msup', 'msubsup', 'munder', 'mover', 'munderover'].includes(name) && isNaryBase(kids(el)[0]);
    if (isNaryBase(el) || scripted) {
      const operand = elements[i + 1];
      if (operand) i += 1;
      out += nary(el, operand);
      continue;
    }
    out += node(el);
  }
  return out;
}

function nary(el: Element, operand: Element | undefined): string {
  const parts = kids(el);
  const base = el.localName === 'mo' ? el : parts[0];
  const chr = (base.textContent ?? '').trim();
  let sub = '';
  let sup = '';
  if (el.localName === 'msub' || el.localName === 'munder') sub = node(parts[1]);
  else if (el.localName === 'msup' || el.localName === 'mover') sup = node(parts[1]);
  else if (el.localName === 'msubsup' || el.localName === 'munderover') { sub = node(parts[1]); sup = node(parts[2]); }
  const under = el.localName.startsWith('mu');
  return `<m:nary><m:naryPr><m:chr m:val="${esc(chr)}"/><m:limLoc m:val="${under ? 'undOvr' : 'subSup'}"/>${sub ? '' : '<m:subHide m:val="1"/>'}${sup ? '' : '<m:supHide m:val="1"/>'}</m:naryPr><m:sub>${sub}</m:sub><m:sup>${sup}</m:sup>${e(operand ? node(operand) : '')}</m:nary>`;
}

function node(el: Element | undefined): string {
  if (!el) return '';
  const c = kids(el);
  switch (el.localName) {
    case 'math': case 'semantics': case 'mstyle': case 'mpadded': case 'menclose': case 'mphantom': case 'merror':
      return row(c);
    case 'mrow': {
      // \left( … \right): a bracket that grows with its content.
      const first = c[0];
      const last = c[c.length - 1];
      if (c.length >= 2 && first.localName === 'mo' && last.localName === 'mo' && first.getAttribute('fence') === 'true' && last.getAttribute('fence') === 'true') {
        const beg = (first.textContent ?? '').trim();
        const end = (last.textContent ?? '').trim();
        return `<m:d><m:dPr><m:begChr m:val="${esc(beg)}"/><m:endChr m:val="${esc(end)}"/></m:dPr>${e(row(c.slice(1, -1)))}</m:d>`;
      }
      return row(c);
    }
    case 'mi': {
      const t = el.textContent ?? '';
      return run(t, t.length > 1 || el.getAttribute('mathvariant') === 'normal');
    }
    case 'mn': case 'mo':
      return run(el.textContent ?? '');
    case 'mtext': case 'ms':
      return run(el.textContent ?? '', true);
    case 'mspace':
      return run(' ', true);
    case 'mfrac': {
      const noBar = el.getAttribute('linethickness') === '0' || el.getAttribute('linethickness') === '0px';
      return `<m:f>${noBar ? '<m:fPr><m:type m:val="noBar"/></m:fPr>' : ''}<m:num>${node(c[0])}</m:num><m:den>${node(c[1])}</m:den></m:f>`;
    }
    case 'msup':
      return `<m:sSup>${e(node(c[0]))}<m:sup>${node(c[1])}</m:sup></m:sSup>`;
    case 'msub':
      return `<m:sSub>${e(node(c[0]))}<m:sub>${node(c[1])}</m:sub></m:sSub>`;
    case 'msubsup':
      return `<m:sSubSup>${e(node(c[0]))}<m:sub>${node(c[1])}</m:sub><m:sup>${node(c[2])}</m:sup></m:sSubSup>`;
    case 'msqrt':
      return `<m:rad><m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/>${e(row(c))}</m:rad>`;
    case 'mroot':
      return `<m:rad><m:deg>${node(c[1])}</m:deg>${e(node(c[0]))}</m:rad>`;
    case 'mover': case 'munder': {
      const mark = (c[1]?.textContent ?? '').trim();
      if (el.localName === 'mover' && ACCENTS[mark]) return `<m:acc><m:accPr><m:chr m:val="${ACCENTS[mark]}"/></m:accPr>${e(node(c[0]))}</m:acc>`;
      if (mark === '‾' || mark === '_' || mark === '¯') return `<m:bar><m:barPr><m:pos m:val="${el.localName === 'mover' ? 'top' : 'bot'}"/></m:barPr>${e(node(c[0]))}</m:bar>`;
      const tag = el.localName === 'mover' ? 'limUpp' : 'limLow';
      return `<m:${tag}>${e(node(c[0]))}<m:lim>${node(c[1])}</m:lim></m:${tag}>`;
    }
    case 'munderover':
      return `<m:limUpp>${e(`<m:limLow>${e(node(c[0]))}<m:lim>${node(c[1])}</m:lim></m:limLow>`)}<m:lim>${node(c[2])}</m:lim></m:limUpp>`;
    case 'mtable':
      return `<m:m>${c.filter((r) => r.localName === 'mtr' || r.localName === 'mlabeledtr').map((r) => `<m:mr>${kids(r).map((cell) => e(row(kids(cell)))).join('')}</m:mr>`).join('')}</m:m>`;
    default:
      return c.length ? row(c) : run(el.textContent ?? '');
  }
}

/** MathML (as KaTeX writes it) as a Word equation; `display` puts it on its own line. */
export function mathmlToOmml(mathml: string, display = false): string {
  const doc = new DOMParser().parseFromString(mathml.replace(/^[\s\S]*?(<math[\s>])/, '$1').replace(/(<\/math>)[\s\S]*$/, '$1'), 'application/xml');
  const math = doc.documentElement;
  const body = math && math.localName === 'math' ? node(math) : '';
  const omath = `<m:oMath>${body}</m:oMath>`;
  return display ? `<m:oMathPara>${omath}</m:oMathPara>` : omath;
}

// ── OMML → LaTeX ─────────────────────────────────────────────────────────

const TO_LATEX: Record<string, string> = {
  'α': '\\alpha', 'β': '\\beta', 'γ': '\\gamma', 'δ': '\\delta', 'ε': '\\epsilon', 'ϵ': '\\epsilon', 'ζ': '\\zeta', 'η': '\\eta', 'θ': '\\theta', 'ι': '\\iota',
  'κ': '\\kappa', 'λ': '\\lambda', 'μ': '\\mu', 'ν': '\\nu', 'ξ': '\\xi', 'π': '\\pi', 'ρ': '\\rho', 'σ': '\\sigma', 'τ': '\\tau', 'υ': '\\upsilon',
  'φ': '\\phi', 'ϕ': '\\phi', 'χ': '\\chi', 'ψ': '\\psi', 'ω': '\\omega', 'Γ': '\\Gamma', 'Δ': '\\Delta', 'Θ': '\\Theta', 'Λ': '\\Lambda', 'Ξ': '\\Xi',
  'Π': '\\Pi', 'Σ': '\\Sigma', 'Φ': '\\Phi', 'Ψ': '\\Psi', 'Ω': '\\Omega', '∞': '\\infty', '±': '\\pm', '∓': '\\mp', '×': '\\times', '÷': '\\div',
  '·': '\\cdot', '⋅': '\\cdot', '≤': '\\le', '≥': '\\ge', '≠': '\\ne', '≈': '\\approx', '≡': '\\equiv', '∝': '\\propto', '→': '\\to', '←': '\\leftarrow',
  '⇒': '\\Rightarrow', '⇔': '\\Leftrightarrow', '∈': '\\in', '∉': '\\notin', '⊂': '\\subset', '⊆': '\\subseteq', '∪': '\\cup', '∩': '\\cap', '∅': '\\emptyset',
  '∀': '\\forall', '∃': '\\exists', '∂': '\\partial', '∇': '\\nabla', '…': '\\ldots', '⋯': '\\cdots', '°': '^\\circ', '′': "'", '−': '-', '∠': '\\angle',
  '{': '\\{', '}': '\\}', '%': '\\%', '#': '\\#', '&': '\\&', '$': '\\$', '_': '\\_',
};
const NARY_LATEX: Record<string, string> = { '∑': '\\sum', '∏': '\\prod', '∐': '\\coprod', '∫': '\\int', '∬': '\\iint', '∭': '\\iiint', '∮': '\\oint', '⋃': '\\bigcup', '⋂': '\\bigcap', '⋁': '\\bigvee', '⋀': '\\bigwedge' };
const ACCENT_LATEX: Record<string, string> = { '̂': '\\hat', '̃': '\\tilde', '̅': '\\bar', '̄': '\\bar', '⃗': '\\vec', '̇': '\\dot', '̈': '\\ddot', '́': '\\acute', '̀': '\\grave', '̌': '\\check', '̆': '\\breve' };
const FUNCTIONS = new Set(['sin', 'cos', 'tan', 'cot', 'sec', 'csc', 'sinh', 'cosh', 'tanh', 'arcsin', 'arccos', 'arctan', 'log', 'ln', 'lg', 'exp', 'lim', 'max', 'min', 'sup', 'inf', 'det', 'gcd', 'deg', 'dim', 'ker', 'arg', 'Pr']);
const BRACKETS: Record<string, string> = { '(': '(', ')': ')', '[': '[', ']': ']', '{': '\\{', '}': '\\}', '|': '|', '‖': '\\|', '⟨': '\\langle', '⟩': '\\rangle', '〈': '\\langle', '〉': '\\rangle', '⌊': '\\lfloor', '⌋': '\\rfloor', '⌈': '\\lceil', '⌉': '\\rceil', '': '.' };

const mChild = (el: Element, name: string) => Array.from(el.children).find((c) => c.localName === name) ?? null;
const mVal = (el: Element | null, prop: string, def = '') => {
  const p = el ? mChild(el, prop) : null;
  return p ? (p.getAttributeNS(M_NS, 'val') ?? p.getAttribute('m:val') ?? def) : def;
};
const group = (s: string) => (s.length === 1 || /^\\[A-Za-z]+$/.test(s) ? s : `{${s}}`);

function textToLatex(text: string, plain: boolean): string {
  if (plain && /^[A-Za-z]{2,}$/.test(text)) return FUNCTIONS.has(text) ? `\\${text}` : `\\mathrm{${text}}`;
  if (plain && /[A-Za-z]/.test(text) && /\s/.test(text)) return `\\text{${text}}`;
  let out = '';
  for (const ch of text) {
    const cmd = TO_LATEX[ch];
    out += cmd ? (/^\\[A-Za-z]+$/.test(cmd) ? `${cmd} ` : cmd) : ch;
  }
  return out.replace(/ $/, '');
}

function ommlNode(el: Element): string {
  const part = (name: string) => { const c = mChild(el, name); return c ? ommlChildren(c) : ''; };
  const props = (name: string) => mChild(el, name);
  switch (el.localName) {
    case 'r': {
      const t = Array.from(el.children).filter((c) => c.localName === 't').map((c) => c.textContent ?? '').join('');
      const rPr = mChild(el, 'rPr');
      return textToLatex(t, mVal(rPr, 'sty') === 'p' || Boolean(rPr && mChild(rPr, 'nor')));
    }
    case 'f': {
      const type = mVal(props('fPr'), 'type');
      const num = part('num');
      const den = part('den');
      return type === 'noBar' ? `\\genfrac{}{}{0pt}{}{${num}}{${den}}` : type === 'lin' || type === 'skw' ? `${group(num)}/${group(den)}` : `\\frac{${num}}{${den}}`;
    }
    case 'sSup': return `${group(part('e'))}^{${part('sup')}}`;
    case 'sSub': return `${group(part('e'))}_{${part('sub')}}`;
    case 'sSubSup': return `${group(part('e'))}_{${part('sub')}}^{${part('sup')}}`;
    case 'sPre': return `{}_{${part('sub')}}^{${part('sup')}}${group(part('e'))}`;
    case 'rad': {
      const deg = part('deg');
      return mVal(props('radPr'), 'degHide') === '1' || mVal(props('radPr'), 'degHide') === 'on' || !deg ? `\\sqrt{${part('e')}}` : `\\sqrt[${deg}]{${part('e')}}`;
    }
    case 'nary': {
      const pr = props('naryPr');
      const chr = mVal(pr, 'chr', '∫');
      const op = NARY_LATEX[chr] ?? '\\int';
      const sub = mVal(pr, 'subHide') === '1' ? '' : part('sub');
      const sup = mVal(pr, 'supHide') === '1' ? '' : part('sup');
      const limits = mVal(pr, 'limLoc') === 'undOvr' && op === '\\int' ? '\\limits' : '';
      return `${op}${limits}${sub ? `_{${sub}}` : ''}${sup ? `^{${sup}}` : ''} ${part('e')}`.trim();
    }
    case 'd': {
      const pr = props('dPr');
      const beg = BRACKETS[mVal(pr, 'begChr', '(')] ?? mVal(pr, 'begChr', '(');
      const end = BRACKETS[mVal(pr, 'endChr', ')')] ?? mVal(pr, 'endChr', ')');
      const sep = mVal(pr, 'sepChr', '|');
      const inner = Array.from(el.children).filter((c) => c.localName === 'e').map(ommlChildren).join(sep === '|' ? ' \\mid ' : sep);
      return `\\left${beg}${inner}\\right${end}`;
    }
    case 'acc': {
      const chr = mVal(props('accPr'), 'chr', '̂');
      return `${ACCENT_LATEX[chr] ?? '\\hat'}{${part('e')}}`;
    }
    case 'bar': return mVal(props('barPr'), 'pos', 'bot') === 'top' ? `\\overline{${part('e')}}` : `\\underline{${part('e')}}`;
    case 'func': {
      const name = part('fName');
      return `${name}${/^\\[A-Za-z]+$/.test(name) ? ' ' : ''}${group(part('e'))}`;
    }
    case 'limLow': {
      const base = part('e');
      return FUNCTIONS.has(base.replace(/^\\/, '')) ? `${base}_{${part('lim')}}` : `\\underset{${part('lim')}}{${base}}`;
    }
    case 'limUpp': return `\\overset{${part('lim')}}{${part('e')}}`;
    case 'groupChr': return mVal(props('groupChrPr'), 'pos', 'bot') === 'top' ? `\\overbrace{${part('e')}}` : `\\underbrace{${part('e')}}`;
    case 'm': {
      const rows = Array.from(el.children).filter((c) => c.localName === 'mr').map((r) => Array.from(r.children).filter((c) => c.localName === 'e').map(ommlChildren).join(' & '));
      return `\\begin{matrix}${rows.join(' \\\\ ')}\\end{matrix}`;
    }
    case 'eqArr': return `\\begin{aligned}${Array.from(el.children).filter((c) => c.localName === 'e').map(ommlChildren).join(' \\\\ ')}\\end{aligned}`;
    case 'rPr': case 'ctrlPr': case 'oMathParaPr':
      return '';
    default:
      return el.localName.endsWith('Pr') ? '' : ommlChildren(el);
  }
}

function ommlChildren(el: Element): string {
  return Array.from(el.children).map(ommlNode).join('').replace(/\s+/g, ' ').trim();
}

/** A Word equation (an m:oMath or m:oMathPara element, as XML) as LaTeX. */
export function ommlToLatex(omml: string): string {
  const wrapped = `<x xmlns:m="${M_NS}" xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">${omml}</x>`;
  const doc = new DOMParser().parseFromString(wrapped, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) return '';
  const maths = Array.from(doc.getElementsByTagNameNS(M_NS, 'oMath'));
  return maths.map(ommlChildren).join(' \\\\ ');
}

// ── Plain text (for PDF inline equations) ───────────────────────────────

const SUP: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '+': '⁺', '-': '⁻', '−': '⁻', '=': '⁼', '(': '⁽', ')': '⁾', n: 'ⁿ', i: 'ⁱ' };
const SUB: Record<string, string> = { '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉', '+': '₊', '-': '₋', '−': '₋', '=': '₌', '(': '₍', ')': '₎', a: 'ₐ', e: 'ₑ', i: 'ᵢ', j: 'ⱼ', n: 'ₙ', o: 'ₒ', x: 'ₓ' };

/** An equation written on one line with Unicode (x² + y², (a)/(b), √(x)), from its MathML. */
export function mathmlToText(mathml: string): string {
  const doc = new DOMParser().parseFromString(mathml.replace(/^[\s\S]*?(<math[\s>])/, '$1').replace(/(<\/math>)[\s\S]*$/, '$1'), 'application/xml');
  const script = (s: string, table: Record<string, string>, mark: string) => ([...s].every((ch) => table[ch]) ? [...s].map((ch) => table[ch]).join('') : `${mark}(${s})`);
  const wrap = (s: string) => (s.length > 1 ? `(${s})` : s);
  const text = (el: Element | undefined): string => {
    if (!el) return '';
    const c = kids(el);
    switch (el.localName) {
      case 'mfrac': return `${wrap(text(c[0]))}/${wrap(text(c[1]))}`;
      case 'msup': return text(c[0]) + script(text(c[1]), SUP, '^');
      case 'msub': return text(c[0]) + script(text(c[1]), SUB, '_');
      case 'msubsup': return text(c[0]) + script(text(c[1]), SUB, '_') + script(text(c[2]), SUP, '^');
      case 'msqrt': return `√${wrap(c.map(text).join(''))}`;
      case 'mroot': return `${script(text(c[1]), SUP, '^')}√${wrap(text(c[0]))}`;
      case 'mover': case 'munder': case 'munderover': return text(c[0]) + c.slice(1).map((x) => script(text(x), el.localName === 'mover' ? SUP : SUB, el.localName === 'mover' ? '^' : '_')).join('');
      case 'mo': { const t = el.textContent ?? ''; return /^[=+<>≤≥≠≈±×÷→⇒]$/.test(t.trim()) ? ` ${t.trim()} ` : t; }
      case 'mspace': return ' ';
      case 'mi': case 'mn': case 'mtext': return el.textContent ?? '';
      case 'mtable': return c.map((r) => kids(r).map(text).join(' ')).join('; ');
      default: return c.length ? c.map(text).join('') : (el.textContent ?? '');
    }
  };
  return text(doc.documentElement).replace(/\s+/g, ' ').trim();
}
