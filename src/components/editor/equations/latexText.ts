/**
 * An equation as plain, searchable text: LaTeX turned into the linear form people
 * type (E = mc², x = (−b ± √(b² − 4ac))/(2a)). Used for the PDF's invisible text so
 * equations can be found and copied. Anything it doesn't know is kept as written.
 */
const SYMBOLS: Record<string, string> = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ', vartheta: 'θ',
  iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', varpi: 'π', rho: 'ρ', sigma: 'σ', varsigma: 'ς', tau: 'τ',
  upsilon: 'υ', phi: 'φ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
  Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ', Upsilon: 'Υ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
  pm: '±', mp: '∓', times: '×', cdot: '·', div: '÷', leq: '≤', le: '≤', geq: '≥', ge: '≥', neq: '≠', ne: '≠', approx: '≈',
  equiv: '≡', infty: '∞', partial: '∂', nabla: '∇', sum: '∑', prod: '∏', int: '∫', to: '→', rightarrow: '→', leftarrow: '←',
  Rightarrow: '⇒', Leftrightarrow: '⇔', in: '∈', notin: '∉', subset: '⊂', cup: '∪', cap: '∩', forall: '∀', exists: '∃',
  degree: '°', circ: '∘', ldots: '…', cdots: '⋯', dots: '…', prime: '′', angle: '∠', perp: '⊥', propto: '∝',
  sin: 'sin', cos: 'cos', tan: 'tan', log: 'log', ln: 'ln', exp: 'exp', lim: 'lim', max: 'max', min: 'min',
  quad: ' ', qquad: ' ', ',': ' ', ';': ' ', ':': ' ', '!': '', ' ': ' ', '{': '{', '}': '}', '%': '%', '$': '$', '#': '#', '&': '&', '_': '_',
};
const SUPER: Record<string, string> = { '1': '¹', '2': '²', '3': '³' };
const IGNORED = new Set(['left', 'right', 'big', 'Big', 'bigg', 'Bigg', 'displaystyle', 'textstyle', 'limits', 'nolimits']);
const TEXT_MODE = new Set(['text', 'mbox', 'textbf', 'textit', 'textrm']);
const KEEP_CONTENT = new Set(['mathrm', 'mathbf', 'mathit', 'mathsf', 'mathtt', 'mathcal', 'mathbb', 'operatorname', 'boldsymbol', 'vec', 'hat', 'bar', 'overline', 'underline', 'tilde', 'dot']);

const MAX_INPUT = 2000;

export function latexToText(latex: string): string {
  const src = latex.slice(0, MAX_INPUT);
  let i = 0;
  // Wraps a part in brackets when it's more than one symbol, as people write a/(b+c).
  const wrap = (s: string) => (!s || [...s].length === 1 || /^[0-9.]+$/.test(s) || (/^\(.*\)$/.test(s) && balanced(s.slice(1, -1))) ? s : `(${s})`);
  const group = (): string => {
    while (src[i] === ' ') i += 1;
    if (src[i] === '{') {
      i += 1;
      const s = seq('}');
      i += 1;
      return s;
    }
    return atom();
  };
  // \text{...}: words, with their spaces, as written.
  const rawGroup = (): string => {
    while (src[i] === ' ') i += 1;
    if (src[i] !== '{') return atom();
    let depth = 0;
    let out = '';
    for (; i < src.length; i += 1) {
      const ch = src[i];
      if (ch === '{') { depth += 1; if (depth === 1) continue; }
      if (ch === '}') { depth -= 1; if (depth === 0) { i += 1; break; } }
      out += ch === '\\' ? '' : ch;
    }
    return ` ${out.trim()} `;
  };
  const atom = (): string => {
    const ch = src[i];
    if (ch === undefined) return '';
    if (ch === '\\') {
      i += 1;
      const m = /^[A-Za-z]+/.exec(src.slice(i));
      const name = m ? m[0] : src[i] ?? '';
      i += name.length || 1;
      if (name === 'frac' || name === 'dfrac' || name === 'tfrac') { const a = group(); const b = group(); return `${wrap(a)}/${wrap(b)}`; }
      if (name === 'sqrt') {
        let index = '';
        if (src[i] === '[') { const end = src.indexOf(']', i); index = src.slice(i + 1, end < 0 ? src.length : end); i = end < 0 ? src.length : end + 1; }
        const body = group();
        return `${index === '3' ? '∛' : index === '4' ? '∜' : index ? `${index}√` : '√'}${wrap(body)}`;
      }
      if (TEXT_MODE.has(name)) return rawGroup();
      if (KEEP_CONTENT.has(name)) return group();
      if (IGNORED.has(name)) return '';
      if (name === '\\') return ' ';
      return SYMBOLS[name] ?? name;
    }
    i += 1;
    if (ch === '{') { const s = seq('}'); i += 1; return s; }
    if (ch === '~') return ' ';
    if (ch === ' ' || ch === '\n' || ch === '\t') return ''; // spaces don't count in maths
    if (ch === '-') return '−';
    if (ch === '*') return '×';
    return ch;
  };
  function seq(close?: string): string {
    let out = '';
    while (i < src.length && src[i] !== close) {
      const ch = src[i];
      if (ch === '^' || ch === '_') {
        i += 1;
        const body = group().trim();
        // A ^ or _ written out is followed by a space, so x^n y doesn't read as x^(ny).
        // ² only straight after its base; after a subscript (∫_0^1) it's written out.
        const raised = !/\s$/.test(out) && body.length === 1 && SUPER[body];
        if (ch === '^') out += raised ? SUPER[body] : body === '′' ? '′' : `^${wrap(body)} `;
        else out += `_${wrap(body)} `;
        continue;
      }
      if (ch === '}' && !close) { i += 1; continue; }
      out += atom();
    }
    return out;
  }
  const text = seq();
  return text
    .replace(/\s*([=<>≤≥≠≈±×÷→+−])\s*/g, ' $1 ')
    .replace(/(^|[(,]|[=<>≤≥≠≈] )\s*([+−±]) /g, '$1$2')
    .replace(/\s+/g, ' ')
    .replace(/\( /g, '(').replace(/ \)/g, ')').replace(/ ([\^_])/g, '$1')
    .trim();
}

function balanced(s: string): boolean {
  let depth = 0;
  for (const ch of s) { if (ch === '(') depth += 1; else if (ch === ')' && --depth < 0) return false; }
  return depth === 0;
}
