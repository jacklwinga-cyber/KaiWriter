/** Insert ▸ Equation: Word's built-in equations, and pieces for the equation editor. */
export const BUILT_IN_EQUATIONS: Array<{ name: string; latex: string }> = [
  { name: 'Area of Circle', latex: 'A = \\pi r^2' },
  { name: 'Binomial Theorem', latex: '(x + a)^n = \\sum_{k=0}^{n} \\binom{n}{k} x^k a^{n-k}' },
  { name: 'Expansion of a Sum', latex: '(1 + x)^n = 1 + \\frac{nx}{1!} + \\frac{n(n-1)x^2}{2!} + \\cdots' },
  { name: 'Fourier Series', latex: 'f(x) = a_0 + \\sum_{n=1}^{\\infty} \\left( a_n \\cos\\frac{n\\pi x}{L} + b_n \\sin\\frac{n\\pi x}{L} \\right)' },
  { name: 'Pythagorean Theorem', latex: 'a^2 + b^2 = c^2' },
  { name: 'Quadratic Formula', latex: 'x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}' },
  { name: 'Taylor Expansion', latex: 'e^x = 1 + \\frac{x}{1!} + \\frac{x^2}{2!} + \\frac{x^3}{3!} + \\cdots, \\quad -\\infty < x < \\infty' },
  { name: 'Trig Identity', latex: '\\sin^2 \\alpha + \\cos^2 \\alpha = 1' },
];

/** Structures for the equation editor; "□" marks where the caret goes. */
export const EQUATION_PIECES: Array<{ label: string; title: string; latex: string }> = [
  { label: 'a/b', title: 'Fraction', latex: '\\frac{□}{}' },
  { label: 'xⁿ', title: 'Superscript', latex: '^{□}' },
  { label: 'xₙ', title: 'Subscript', latex: '_{□}' },
  { label: '√x', title: 'Square root', latex: '\\sqrt{□}' },
  { label: 'ⁿ√x', title: 'Root', latex: '\\sqrt[□]{}' },
  { label: '∑', title: 'Summation', latex: '\\sum_{□}^{}' },
  { label: '∫', title: 'Integral', latex: '\\int_{□}^{}' },
  { label: 'lim', title: 'Limit', latex: '\\lim_{□ \\to }' },
  { label: '( )', title: 'Brackets that grow', latex: '\\left( □ \\right)' },
  { label: 'x̂', title: 'Accent (hat)', latex: '\\hat{□}' },
  { label: 'x̄', title: 'Bar', latex: '\\overline{□}' },
  { label: '[ ]', title: 'Matrix 2×2', latex: '\\begin{pmatrix} □ & \\\\ & \\end{pmatrix}' },
  { label: 'α', title: 'alpha', latex: '\\alpha' },
  { label: 'β', title: 'beta', latex: '\\beta' },
  { label: 'π', title: 'pi', latex: '\\pi' },
  { label: 'θ', title: 'theta', latex: '\\theta' },
  { label: '∞', title: 'infinity', latex: '\\infty' },
  { label: '±', title: 'plus or minus', latex: '\\pm' },
  { label: '×', title: 'times', latex: '\\times' },
  { label: '≤', title: 'less than or equal', latex: '\\le' },
  { label: '≥', title: 'greater than or equal', latex: '\\ge' },
  { label: '≠', title: 'not equal', latex: '\\ne' },
  { label: '→', title: 'arrow', latex: '\\to' },
];

/** Puts a piece into LaTeX at the caret; returns the new text and where the caret goes. */
export function insertPiece(text: string, start: number, end: number, piece: string): { text: string; caret: number } {
  const selected = text.slice(start, end);
  const marker = piece.indexOf('□');
  const filled = marker >= 0 ? piece.replace('□', selected) : piece;
  const next = text.slice(0, start) + filled + text.slice(end);
  const caret = start + (marker >= 0 ? marker + selected.length : filled.length);
  return { text: next, caret };
}

export interface EquationItem { label: string; title: string; latex: string }

/** Mathematics ▸ Structures, as in Word's Equation tab ("□" marks where the caret goes). */
export const EQUATION_STRUCTURES: Array<{ name: string; title: string; items: EquationItem[] }> = [
  { name: 'Fraction', title: 'Fractions', items: [
    { label: 'Stacked', title: 'Stacked fraction', latex: '\\frac{□}{}' },
    { label: 'Skewed', title: 'Skewed fraction', latex: '{}^{□}\\!/\\!{}_{}' },
    { label: 'Linear', title: 'Linear fraction', latex: '□/' },
    { label: 'Small', title: 'Small fraction', latex: '\\tfrac{□}{}' },
    { label: 'dy/dx', title: 'Differential', latex: '\\frac{dy}{dx}' },
    { label: '∂y/∂x', title: 'Partial differential', latex: '\\frac{\\partial □}{\\partial x}' },
    { label: 'π/2', title: 'Pi over 2', latex: '\\frac{\\pi}{2}' },
  ] },
  { name: 'Script', title: 'Superscripts and subscripts', items: [
    { label: 'Superscript', title: 'Superscript', latex: '^{□}' },
    { label: 'Subscript', title: 'Subscript', latex: '_{□}' },
    { label: 'Sub-superscript', title: 'Subscript and superscript', latex: '_{□}^{}' },
    { label: 'Left sub-superscript', title: 'Left subscript and superscript', latex: '{}_{□}^{}' },
    { label: 'x²', title: 'x squared', latex: 'x^{2}' },
    { label: 'e^(−iωt)', title: 'Exponential', latex: 'e^{-i\\omega t}' },
  ] },
  { name: 'Radical', title: 'Roots', items: [
    { label: 'Square root', title: 'Square root', latex: '\\sqrt{□}' },
    { label: 'Root with degree', title: 'Root with degree', latex: '\\sqrt[□]{}' },
    { label: 'Cube root', title: 'Cube root', latex: '\\sqrt[3]{□}' },
    { label: '√(b²−4ac)', title: 'Discriminant', latex: '\\sqrt{b^2-4ac}' },
    { label: '√(a²+b²)', title: 'Hypotenuse', latex: '\\sqrt{a^2+b^2}' },
  ] },
  { name: 'Integral', title: 'Integrals', items: [
    { label: '∫', title: 'Integral', latex: '\\int □ \\, dx' },
    { label: '∫ₐᵇ', title: 'Integral with limits', latex: '\\int_{□}^{} \\, dx' },
    { label: '∬', title: 'Double integral', latex: '\\iint □ \\, dA' },
    { label: '∭', title: 'Triple integral', latex: '\\iiint □ \\, dV' },
    { label: '∮', title: 'Contour integral', latex: '\\oint □' },
    { label: 'dx', title: 'Differential x', latex: '\\, dx' },
  ] },
  { name: 'Large Operator', title: 'Sums, products, unions and intersections', items: [
    { label: '∑', title: 'Summation with limits', latex: '\\sum_{□}^{}' },
    { label: '∑ᵢ₌₁ⁿ', title: 'Sum from i = 1 to n', latex: '\\sum_{i=1}^{n} □' },
    { label: '∏', title: 'Product with limits', latex: '\\prod_{□}^{}' },
    { label: '∐', title: 'Co-product', latex: '\\coprod_{□}^{}' },
    { label: '⋃', title: 'Union', latex: '\\bigcup_{□}^{}' },
    { label: '⋂', title: 'Intersection', latex: '\\bigcap_{□}^{}' },
  ] },
  { name: 'Bracket', title: 'Brackets that grow with their contents', items: [
    { label: '( )', title: 'Parentheses', latex: '\\left( □ \\right)' },
    { label: '[ ]', title: 'Square brackets', latex: '\\left[ □ \\right]' },
    { label: '{ }', title: 'Braces', latex: '\\left\\{ □ \\right\\}' },
    { label: '⟨ ⟩', title: 'Angle brackets', latex: '\\left\\langle □ \\right\\rangle' },
    { label: '| |', title: 'Absolute value', latex: '\\left| □ \\right|' },
    { label: '‖ ‖', title: 'Norm', latex: '\\left\\| □ \\right\\|' },
    { label: '⌊ ⌋', title: 'Floor', latex: '\\left\\lfloor □ \\right\\rfloor' },
    { label: '⌈ ⌉', title: 'Ceiling', latex: '\\left\\lceil □ \\right\\rceil' },
    { label: 'Cases', title: 'Cases (piecewise)', latex: 'f(x) = \\begin{cases} □ & x \\ge 0 \\\\ & x < 0 \\end{cases}' },
    { label: 'Binomial', title: 'Binomial coefficient', latex: '\\binom{□}{}' },
  ] },
  { name: 'Function', title: 'Trigonometric and other functions', items: [
    ...['sin', 'cos', 'tan', 'csc', 'sec', 'cot'].map((f) => ({ label: f, title: f, latex: `\\${f} □` })),
    ...['sin', 'cos', 'tan'].map((f) => ({ label: `${f}⁻¹`, title: `Inverse ${f}`, latex: `\\${f}^{-1} □` })),
    ...['sinh', 'cosh', 'tanh'].map((f) => ({ label: f, title: f, latex: `\\${f} □` })),
  ] },
  { name: 'Accent', title: 'Accents and bars', items: [
    { label: 'ȧ', title: 'Dot', latex: '\\dot{□}' },
    { label: 'ä', title: 'Double dot', latex: '\\ddot{□}' },
    { label: 'â', title: 'Hat', latex: '\\hat{□}' },
    { label: 'ǎ', title: 'Check', latex: '\\check{□}' },
    { label: 'ã', title: 'Tilde', latex: '\\tilde{□}' },
    { label: 'ā', title: 'Bar', latex: '\\bar{□}' },
    { label: 'a⃗', title: 'Vector arrow', latex: '\\vec{□}' },
    { label: 'Overline', title: 'Overline', latex: '\\overline{□}' },
    { label: 'Underline', title: 'Underline', latex: '\\underline{□}' },
    { label: 'Overbrace', title: 'Brace above', latex: '\\overbrace{□}^{}' },
    { label: 'Underbrace', title: 'Brace below', latex: '\\underbrace{□}_{}' },
    { label: 'Box', title: 'Boxed formula', latex: '\\boxed{□}' },
  ] },
  { name: 'Limit and Log', title: 'Limits, logarithms, maximum and minimum', items: [
    { label: 'lim', title: 'Limit', latex: '\\lim_{□ \\to }' },
    { label: 'lim n→∞', title: 'Limit as n tends to infinity', latex: '\\lim_{n \\to \\infty} □' },
    { label: 'log', title: 'Logarithm', latex: '\\log □' },
    { label: 'logₐ', title: 'Logarithm to a base', latex: '\\log_{□}' },
    { label: 'ln', title: 'Natural logarithm', latex: '\\ln □' },
    { label: 'max', title: 'Maximum', latex: '\\max_{□}' },
    { label: 'min', title: 'Minimum', latex: '\\min_{□}' },
  ] },
  { name: 'Operator', title: 'Operators with something above or below', items: [
    { label: ':=', title: 'Defined as', latex: ':=' },
    { label: '≝', title: 'Equal by definition', latex: '\\stackrel{\\text{def}}{=}' },
    { label: '≜', title: 'Delta equal to', latex: '\\triangleq' },
    { label: '→ above', title: 'Arrow with text above', latex: '\\xrightarrow{□}' },
    { label: '← above', title: 'Left arrow with text above', latex: '\\xleftarrow{□}' },
    { label: 'Over', title: 'Something above', latex: '\\overset{□}{}' },
    { label: 'Under', title: 'Something below', latex: '\\underset{□}{}' },
  ] },
  { name: 'Matrix', title: 'Matrices', items: [
    { label: '2×2 ( )', title: '2 × 2 matrix in parentheses', latex: '\\begin{pmatrix} □ & \\\\ & \\end{pmatrix}' },
    { label: '2×2 [ ]', title: '2 × 2 matrix in brackets', latex: '\\begin{bmatrix} □ & \\\\ & \\end{bmatrix}' },
    { label: '2×2 | |', title: '2 × 2 determinant', latex: '\\begin{vmatrix} □ & \\\\ & \\end{vmatrix}' },
    { label: '3×3 ( )', title: '3 × 3 matrix', latex: '\\begin{pmatrix} □ & & \\\\ & & \\\\ & & \\end{pmatrix}' },
    { label: '1×2', title: 'Row vector', latex: '\\begin{pmatrix} □ & \\end{pmatrix}' },
    { label: '2×1', title: 'Column vector', latex: '\\begin{pmatrix} □ \\\\ \\end{pmatrix}' },
    { label: 'Identity', title: '3 × 3 identity matrix', latex: '\\begin{pmatrix} 1 & 0 & 0 \\\\ 0 & 1 & 0 \\\\ 0 & 0 & 1 \\end{pmatrix}' },
    { label: 'n×n', title: 'Matrix with dots', latex: '\\begin{pmatrix} a_{11} & \\cdots & a_{1n} \\\\ \\vdots & \\ddots & \\vdots \\\\ a_{m1} & \\cdots & a_{mn} \\end{pmatrix}' },
  ] },
];

const sym = (pairs: string): EquationItem[] => pairs.trim().split(/\s+/).map((pair) => {
  const [label, latex, ...title] = pair.split('|');
  return { label, latex, title: title.join(' ').replace(/_/g, ' ') || latex.replace(/^\\/, '') };
});

/** Mathematics ▸ Symbols, by category as in Word. */
export const SYMBOL_GROUPS: Array<{ name: string; items: EquationItem[] }> = [
  { name: 'Basic Math', items: sym('±|\\pm|plus_or_minus ∓|\\mp|minus_or_plus ×|\\times|times ÷|\\div|divided_by ·|\\cdot|dot ∞|\\infty|infinity =|= ≠|\\ne|not_equal ≈|\\approx|almost_equal ≡|\\equiv|identical_to <|< >|> ≤|\\le|less_or_equal ≥|\\ge|greater_or_equal ≪|\\ll|much_less ≫|\\gg|much_greater ∝|\\propto|proportional_to √|\\surd|root ∂|\\partial|partial ∇|\\nabla|nabla ∆|\\Delta|delta ∑|\\sum|sum ∫|\\int|integral °|^{\\circ}|degree ′|\\prime|prime ∠|\\angle|angle ⊥|\\perp|perpendicular ∥|\\parallel|parallel ∴|\\therefore|therefore ∵|\\because|because …|\\ldots|ellipsis ⋯|\\cdots|centred_ellipsis') },
  { name: 'Greek Letters', items: sym('α|\\alpha β|\\beta γ|\\gamma δ|\\delta ε|\\epsilon ζ|\\zeta η|\\eta θ|\\theta ι|\\iota κ|\\kappa λ|\\lambda μ|\\mu ν|\\nu ξ|\\xi π|\\pi ρ|\\rho σ|\\sigma τ|\\tau υ|\\upsilon φ|\\phi χ|\\chi ψ|\\psi ω|\\omega Γ|\\Gamma Δ|\\Delta Θ|\\Theta Λ|\\Lambda Ξ|\\Xi Π|\\Pi Σ|\\Sigma Φ|\\Phi Ψ|\\Psi Ω|\\Omega') },
  { name: 'Letter-Like', items: sym('ℕ|\\mathbb{N}|natural_numbers ℤ|\\mathbb{Z}|integers ℚ|\\mathbb{Q}|rational_numbers ℝ|\\mathbb{R}|real_numbers ℂ|\\mathbb{C}|complex_numbers ℏ|\\hbar|h-bar ℓ|\\ell|script_l ℜ|\\Re|real_part ℑ|\\Im|imaginary_part ℵ|\\aleph|aleph ℘|\\wp|Weierstrass_p') },
  { name: 'Sets and Logic', items: sym('∈|\\in|element_of ∉|\\notin|not_an_element_of ∋|\\ni|contains ⊂|\\subset|subset ⊃|\\supset|superset ⊆|\\subseteq|subset_or_equal ⊇|\\supseteq|superset_or_equal ∪|\\cup|union ∩|\\cap|intersection ∖|\\setminus|set_minus ∅|\\emptyset|empty_set ∀|\\forall|for_all ∃|\\exists|there_exists ∄|\\nexists|there_does_not_exist ¬|\\neg|not ∧|\\land|and ∨|\\lor|or ⊕|\\oplus|direct_sum ⊗|\\otimes|tensor_product') },
  { name: 'Arrows', items: sym('→|\\to|right_arrow ←|\\leftarrow|left_arrow ↔|\\leftrightarrow|left-right_arrow ⇒|\\Rightarrow|implies ⇐|\\Leftarrow|implied_by ⇔|\\Leftrightarrow|if_and_only_if ↑|\\uparrow|up_arrow ↓|\\downarrow|down_arrow ↦|\\mapsto|maps_to ⟶|\\longrightarrow|long_right_arrow ⇌|\\rightleftharpoons|equilibrium') },
  { name: 'Relations', items: sym('∼|\\sim|similar ≃|\\simeq|similar_or_equal ≅|\\cong|congruent ≍|\\asymp|asymptotic ≺|\\prec|precedes ≻|\\succ|succeeds ∣|\\mid|divides ∤|\\nmid|does_not_divide ⊢|\\vdash|proves ⊨|\\models|models') },
];
