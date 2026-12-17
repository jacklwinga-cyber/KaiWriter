/**
 * Outlook stores most formatted emails as HTML wrapped in Rich Text (\fromhtml1, MS-OXRTFEX).
 * This recovers that HTML: text inside {\*\htmltag …} groups, plus ordinary text that is not
 * marked \htmlrtf (RTF-only). The result still goes through the email sanitizer before display.
 */
const SKIP_DESTINATIONS = new Set(['colortbl', 'stylesheet', 'info', 'pict', 'object', 'header', 'footer', 'listtable', 'listoverridetable', 'generator', 'xmlnstbl', 'mmathPr']);

/** RTF font charsets (\fcharsetN) and the text encoding each one uses. */
const CHARSETS: Record<number, string> = { 0: 'windows-1252', 128: 'shift_jis', 129: 'euc-kr', 134: 'gbk', 136: 'big5', 161: 'windows-1253', 162: 'windows-1254', 163: 'windows-1258', 177: 'windows-1255', 178: 'windows-1256', 186: 'windows-1257', 204: 'windows-1251', 222: 'windows-874', 238: 'windows-1250' };
const decoders = new Map<string, TextDecoder>();
function decoderFor(label: string): TextDecoder {
  let d = decoders.get(label);
  if (!d) { try { d = new TextDecoder(label); } catch { d = new TextDecoder('windows-1252'); } decoders.set(label, d); }
  return d;
}

export function isEncapsulatedHtml(rtf: string): boolean {
  return /\\fromhtml1/.test(rtf.slice(0, 2000));
}

export function rtfEncapsulatedHtml(rtf: string, fallbackCodepage = 'windows-1252'): string {
  if (rtf.length > 10_000_000) throw new Error('The email body exceeds the reading limit.');
  const cpMatch = /\\ansicpg(\d+)/.exec(rtf.slice(0, 2000));
  const documentDecoder = decoderFor(cpMatch ? (cpMatch[1] === '932' ? 'shift_jis' : cpMatch[1] === '65001' ? 'utf-8' : `windows-${cpMatch[1]}`) : fallbackCodepage);
  let decoder = documentDecoder;
  const fontCharsets = new Map<number, string>();
  let tableFont: number | undefined;

  const out: string[] = [];
  let bytes: number[] = [];
  const flush = () => { if (bytes.length) { out.push(decoder.decode(new Uint8Array(bytes))); bytes = []; } };
  const emit = (text: string) => { flush(); out.push(text); };

  interface State { skip: boolean; htmltag: boolean; htmlrtf: boolean; uc: number; fonts: boolean; decoder: TextDecoder }
  let state: State = { skip: false, htmltag: false, htmlrtf: false, uc: 1, fonts: false, decoder: documentDecoder };
  const stack: State[] = [];
  let groupStart = false; // just after "{": the first control word may name a destination
  let starred = false;    // "{\*"
  let skipChars = 0;      // characters to drop after \uN
  const writing = () => !state.skip && (state.htmltag || !state.htmlrtf);

  for (let i = 0; i < rtf.length; i++) {
    const c = rtf[i];
    if (c === '{') { stack.push(state); state = { ...state, htmltag: false }; groupStart = true; starred = false; continue; }
    if (c === '}') { flush(); state = stack.pop() ?? state; decoder = state.decoder; groupStart = false; starred = false; continue; }
    if (c === '\\') {
      const next = rtf[i + 1];
      if (next === '\\' || next === '{' || next === '}') { i++; if (skipChars) { skipChars--; continue; } if (writing()) emit(next); groupStart = false; continue; }
      if (next === '*') { i++; starred = true; continue; }
      if (next === "'") {
        const hex = rtf.slice(i + 2, i + 4); i += 3;
        if (skipChars) { skipChars--; continue; }
        if (writing() && /^[0-9a-f]{2}$/i.test(hex)) bytes.push(parseInt(hex, 16));
        groupStart = false; continue;
      }
      const m = /^([a-zA-Z]+)(-?\d+)? ?/.exec(rtf.slice(i + 1, i + 40));
      if (!m) { i++; continue; }
      i += m[0].length;
      const word = m[1]; const param = m[2] === undefined ? undefined : Number(m[2]);
      if (groupStart) {
        groupStart = false;
        if (starred && word === 'htmltag') { state.htmltag = true; starred = false; continue; }
        if (word === 'fonttbl') { state.fonts = true; state.skip = true; continue; }
        if (starred || SKIP_DESTINATIONS.has(word)) { state.skip = true; starred = false; continue; }
      }
      if (state.fonts) {
        // Font table: remember which encoding each font uses.
        if (word === 'f' && param !== undefined) tableFont = param;
        else if (word === 'fcharset' && param !== undefined && tableFont !== undefined && CHARSETS[param]) fontCharsets.set(tableFont, CHARSETS[param]);
        continue;
      }
      if (word === 'f' && param !== undefined) { flush(); const label = fontCharsets.get(param); decoder = label ? decoderFor(label) : documentDecoder; state.decoder = decoder; continue; }
      if (word === 'htmlrtf') { state.htmlrtf = param !== 0; continue; }
      if (word === 'uc') { state.uc = param ?? 1; continue; }
      if (word === 'u' && param !== undefined) { if (writing()) emit(String.fromCharCode(param < 0 ? param + 65536 : param)); skipChars = state.uc; continue; }
      if (!writing()) continue;
      if (word === 'par' || word === 'line') emit('\n');
      else if (word === 'tab') emit('\t');
      continue;
    }
    if (c === '\r' || c === '\n') continue;
    groupStart = false;
    if (skipChars) { skipChars--; continue; }
    if (writing()) { flush(); out.push(c); }
  }
  flush();
  return out.join('');
}
