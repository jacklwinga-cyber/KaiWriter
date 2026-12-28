import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { englishGrammarFindings } from '../grammarRules';
import { FEATURES } from '../academy/featureRegistry';
import { lessonById } from '../academy/courses';
import { HELP_ANSWERS, HELP_EXTRAS, RULE_FAMILIES, TARGET_HELP, explainFinding, helpForElement, helpTopic, tabFeatures } from '../academy/help';
import { searchAcademy } from '../academy/academySearch';
import { advancedGrammarIssues } from '../advancedGrammar';
import { localGrammarIssues } from '../offlineProofreading';

const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => { const p = join(dir, f); return statSync(p).isDirectory() ? (f === '__tests__' ? [] : files(p)) : /\.tsx?$/.test(f) ? [p] : []; });
const source = files('src').map((f) => readFileSync(f, 'utf8')).join('\n');
const engine = ['context', 'sentence', 'grammar', 'vocabulary'].map((f) => readFileSync(`packages/kaiproofread/src/${f}.ts`, 'utf8')).join('\n');
const isFeature = (id: string) => FEATURES.some((f) => f.id === id);

describe('KaiHelp', () => {
  it('points only at real features and guides', () => {
    for (const id of Object.keys(HELP_EXTRAS)) expect(isFeature(id), id).toBe(true);
    for (const id of Object.values(TARGET_HELP)) expect(isFeature(id), id).toBe(true);
    const tagged = [...source.matchAll(/data-kw-help="([a-z0-9-]+)"/g)].map((m) => m[1]);
    expect(tagged.length).toBeGreaterThan(8);
    for (const id of tagged) expect(isFeature(id), id).toBe(true);
    for (const a of HELP_ANSWERS) for (const id of a.features) expect(isFeature(id), `${a.id} → ${id}`).toBe(true);
    for (const r of RULE_FAMILIES) expect(lessonById(explainFinding({ kind: r.necessity === 'style' ? 'style' : 'grammar' }).lesson)).toBeTruthy();
  });

  it('has help for every workspace in the brief, built from checked guides', () => {
    for (const id of ['text-formatting', 'insert-table', 'table-layout', 'delete-table', 'picture-format', 'spelling-grammar', 'pdf-studio', 'kaipresent', 'kaistudio-style', 'logo-studio', 'brand-profiles', 'document-templates', 'convert', 'backups']) {
      const t = helpTopic(id)!;
      expect(t, id).toBeTruthy();
      expect(t.feature.summary.length).toBeGreaterThan(10);
      expect(t.how.length + t.when.length, id).toBeGreaterThan(0);
      expect(t.lessons.length, id).toBeGreaterThan(0);
    }
    // Shortcuts listed for a tool are about that tool.
    expect(helpTopic('insert-table')!.shortcuts.join(' ')).not.toMatch(/Heading/);
    expect(helpTopic('spelling-grammar')!.shortcuts.join(' ')).toMatch(/F7/);
    // The table help offers the real table tutorial.
    expect(helpTopic('insert-table')!.tutorials.map((t) => t.id)).toContain('tut-table');
  });

  it('explains the KaiStudio gradient controls that exist, with the brief’s examples', () => {
    const g = helpTopic('kaistudio-style')!;
    const text = g.settings.join(' ');
    for (const w of ['Linear', 'Radial', 'Conic', 'Angle', 'Centre X', 'stop', 'Stop opacity', 'Reverse', 'Blend mode']) expect(text).toContain(w);
    const ex = g.examples.join(' ');
    for (const w of ['sunset', 'lettering', 'metallic', 'Atmospheric', 'soft shadow']) expect(ex.toLowerCase()).toContain(w.toLowerCase());
    // Every control named is in KaiStudio's real panel.
    const panel = readFileSync('src/components/design/StylePanels.tsx', 'utf8') + readFileSync('src/components/design/PathOpsPanel.tsx', 'utf8');
    for (const label of ['Linear', 'Radial', 'Conic', 'Angle', 'Scale', 'Centre X', 'Centre Y', 'Stop position', 'Stop opacity', 'Delete stop', 'Reverse', 'Blend mode']) expect(panel, label).toContain(label);
    // Milestone 4: a written guide and a guided tutorial now teach gradients, and Help offers both.
    expect(g.lessons.map((l) => l.id)).toContain('ks-gradients');
    expect(g.tutorials.map((t) => t.id)).toContain('tut-gradient');
  });

  it('works out the help for the control that was picked', () => {
    document.body.innerHTML = `
      <button data-kw-help="convert" id="a"><span id="a1">Convert</span></button>
      <button data-kw-target="editor.table.deleteTable" id="b">Delete Table</button>
      <button data-kw-tab="Review" id="c">Review</button>
      <button aria-label="Bold (Ctrl+B)" id="d"><svg id="d1"></svg></button>
      <div id="e">plain text</div>`;
    expect(helpForElement(document.getElementById('a1'))).toEqual({ feature: 'convert' });
    expect(helpForElement(document.getElementById('b'))).toMatchObject({ feature: 'delete-table', control: 'Delete Table' });
    expect(helpForElement(document.getElementById('c'))).toEqual({ tab: 'Review', control: 'Review tab' });
    expect(helpForElement(document.getElementById('d1'))).toEqual({ query: 'Bold', control: 'Bold' });
    expect(helpForElement(document.getElementById('e'))).toBeNull();
    expect(tabFeatures('Review').map((f) => f.id)).toContain('spelling-grammar');
  });

  it('explains every rule the proofreading engine can report, and says whether it is a correction or style', () => {
    const ids = new Set([...engine.matchAll(/'([a-z]+(?:-[a-z0-9]+)+|agreement|article|alot|am|everyday|fragment|consistency|peoples|spelling)'(?=\)|,\s*'(?:grammar|punctuation|spelling|style)'\)|;)/g)].map((m) => m[1]));
    for (const m of engine.matchAll(/rule: '([a-z0-9-]+)'/g)) ids.add(m[1]);
    ids.delete('giu'); // a regular expression flag, not a rule
    expect(ids.size).toBeGreaterThan(60);
    for (const id of ids) {
      const byRule = explainFinding({ rule: id, kind: '__none__' });
      expect(byRule.rule, id).not.toBe('KaiWriter’s grammar rules found a possible mistake here.');
    }
    expect(explainFinding({ rule: 'their-there', kind: 'grammar' }).necessity).toBe('correction');
    expect(explainFinding({ kind: 'tone' }).necessity).toBe('style');
    expect(explainFinding({ kind: 'clarity' }).lesson).toBe('pr-suggestions');
  });

  it('gives each finding the rule that found it, so Why? uses the engine’s reason', () => {
    const issues = advancedGrammarIssues('He are late. We could of finished.');
    expect(issues.map((i) => i.rule)).toEqual(expect.arrayContaining(['agreement', 'modal-of']));
    for (const i of issues) expect(explainFinding(i).name, i.message).not.toBe('Grammar');
    for (const f of englishGrammarFindings('Their is a problem with there van.')) expect(typeof f.rule).toBe('string');
    const basic = localGrammarIssues('the the job,, was done');
    expect(basic.map((i) => i.rule).sort()).toEqual(['doubled-punctuation', 'repeated-word']);
  });

  it('answers the brief’s everyday questions offline', () => {
    const top = (q: string) => searchAcademy(q, 3).map((r) => `${r.kind}:${r.id}`);
    expect(top('How do I delete a table?')).toContain('answer:ans-delete-table');
    expect(top('How do I attach my document to an email?')).toContain('answer:ans-email-document');
    expect(top('How do I create a transparent logo?')).toContain('answer:ans-transparent-logo');
    expect(top('How do I export my presentation?')).toContain('answer:ans-export-presentation');
    expect(top('How do I restore my documents?')).toContain('answer:ans-restore-documents');
    expect(top('Why is sweetener not appearing in my vocabulary suggestions?')[0]).toBe('answer:ans-word-not-suggested');
    expect(searchAcademy('guided tutorial table').some((r) => r.kind === 'tutorial')).toBe(true);
    expect(searchAcademy('why is this flagged').some((r) => r.kind === 'rule')).toBe(true);
  });
});
