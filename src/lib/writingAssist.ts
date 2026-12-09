import {checkPremium} from './languageToolPremium';
import {advancedGrammarIssues} from './advancedGrammar';
import {loadAdvancedPreferences,addonWords} from './advancedWriting';
import {TYPO_CORRECTIONS,loadWritingPreferences} from './writingPreferences';
import {offlineSpelling} from './offlineSpelling';
import { LOCAL_ONLY } from './deploymentMode';
export type WritingIssueKind = 'grammar' | 'spelling' | 'punctuation' | 'style' | 'clarity';

export interface WritingIssue {
  id: string;
  kind: WritingIssueKind;
  message: string;
  /** Short snippet around the issue */
  context: string;
  offset: number;
  length: number;
  original: string;
  suggestions: string[];
  source: 'languagetool' | 'local' | 'ai';
}

const LANGUAGE_TOOL_URL = 'https://api.languagetool.org/v2/check';

interface LanguageToolMatch {
  offset: number;
  length: number;
  message: string;
  context?: { text?: string; offset?: number };
  replacements?: Array<{ value?: string }>;
  rule?: {
    issueType?: string;
    category?: { id?: string; name?: string };
  };
}

interface LanguageToolResponse {
  matches?: LanguageToolMatch[];
}

const WORDY_PHRASES: Array<{ pattern: RegExp; suggestion: string; message: string }> = [
  {pattern:/\bI am writing to inform you that\b/gi,suggestion:'Please note that',message:'A more direct opening. Check that the tone fits your audience.'},
  {pattern:/\bplease do not hesitate to contact me\b/gi,suggestion:'Please contact me if you have questions',message:'A warmer, more direct invitation.'},
  {pattern:/\bI would like to take this opportunity to thank you\b/gi,suggestion:'Thank you',message:'A shorter way to express your thanks.'},

  { pattern: /\bin order to\b/gi, suggestion: 'to', message: 'Consider shortening “in order to” to “to”.' },
  { pattern: /\bdue to the fact that\b/gi, suggestion: 'because', message: '“Because” is clearer than “due to the fact that”.' },
  { pattern: /\bat this point in time\b/gi, suggestion: 'now', message: '“Now” is more concise.' },
  { pattern: /\bin the event that\b/gi, suggestion: 'if', message: '“If” reads more directly.' },
  { pattern: /\bwith regard to\b/gi, suggestion: 'about', message: '“About” is simpler than “with regard to”.' },
  { pattern: /\bfor the purpose of\b/gi, suggestion: 'to', message: 'Consider using “to” instead of “for the purpose of”.' },
  { pattern: /\butilize\b/gi, suggestion: 'use', message: '“Use” is usually clearer than “utilize”.' },
  { pattern: /\bcommence\b/gi, suggestion: 'begin', message: '“Begin” or “start” may read more naturally.' },
];

function kindFromLanguageTool(match: LanguageToolMatch): WritingIssueKind {
  const issueType = match.rule?.issueType?.toLowerCase() ?? '';
  const category = match.rule?.category?.id?.toLowerCase() ?? '';

  if (issueType.includes('misspelling') || category.includes('typo')) return 'spelling';
  if (issueType.includes('punctuation') || category.includes('punctuation')) return 'punctuation';
  if (category.includes('style') || issueType.includes('style')) return 'style';
  if (issueType.includes('grammar') || category.includes('grammar')) return 'grammar';
  return 'grammar';
}

function snippet(text: string, offset: number, length: number): string {
  const pad = 28;
  const start = Math.max(0, offset - pad);
  const end = Math.min(text.length, offset + length + pad);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < text.length ? '…' : '';
  return `${prefix}${text.slice(start, end)}${suffix}`;
}

function localClarityIssues(text: string): WritingIssue[] {
  const issues: WritingIssue[] = [];
  let idCounter = 0;

  const duplicateWord = /\b([A-Za-z]{3,})\s+\1\b/gi;
  for (const match of text.matchAll(duplicateWord)) {
    const word = match[1];
    const offset = match.index ?? 0;
    issues.push({
      id: `local-dup-${idCounter++}`,
      kind: 'clarity',
      message: `Repeated word “${word}”.`,
      context: snippet(text, offset, match[0].length),
      offset,
      length: match[0].length,
      original: match[0],
      suggestions: [word],
      source: 'local',
    });
  }

  const sentences = [...text.matchAll(/[^.!?]+[.!?]+|[^.!?]+$/g)];
  for (const sentenceMatch of sentences) {
    const sentence = sentenceMatch[0].trim();
    const wordCount = sentence.split(/\s+/).filter(Boolean).length;
    if (wordCount < 35) continue;
    const offset = (sentenceMatch.index ?? 0)+(sentenceMatch[0].length-sentenceMatch[0].trimStart().length);
    issues.push({
      id: `local-long-${idCounter++}`,
      kind: 'clarity',
      message: `Long sentence (${wordCount} words). Consider splitting it for readability.`,
      context: snippet(text, offset, sentence.length),
      offset,
      length: sentence.length,
      original: sentence,
      suggestions: [],
      source: 'local',
    });
  }

  for (const rule of WORDY_PHRASES) {
    const regex = new RegExp(rule.pattern.source, rule.pattern.flags);
    for (const match of text.matchAll(regex)) {
      const offset = match.index ?? 0;
      issues.push({
        id: `local-wordy-${idCounter++}`,
        kind: 'style',
        message: rule.message,
        context: snippet(text, offset, match[0].length),
        offset,
        length: match[0].length,
        original: match[0],
        suggestions: [rule.suggestion],
        source: 'local',
      });
    }
  }

  const passiveVoice = /\b(am|is|are|was|were|been|being)\s+\w+(ed|en)\b/gi;
  let passiveCount = 0;
  for (const match of text.matchAll(passiveVoice)) {
    if (passiveCount >= 3) break;
    passiveCount += 1;
    const offset = match.index ?? 0;
    issues.push({
      id: `local-passive-${idCounter++}`,
      kind: 'style',
      message: 'Possible passive voice. Active voice is often clearer in business writing.',
      context: snippet(text, offset, match[0].length),
      offset,
      length: match[0].length,
      original: match[0],
      suggestions: [],
      source: 'local',
    });
  }

  return issues;
}

async function checkWithLanguageTool(text: string, languageCode = 'en-GB'): Promise<WritingIssue[]> {
  const body = new URLSearchParams({
    text,
    language: languageCode,
    enabledCategories: 'TYPOS,GRAMMAR,PUNCTUATION,STYLE,REDUNDANCY,PLAIN_ENGLISH',
  });

  const response = await fetch(LANGUAGE_TOOL_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
    signal: AbortSignal.timeout(20_000),
  });

  if (!response.ok) {
    if (response.status === 429) {
      throw new Error('Grammar check rate limit reached. Wait a minute and try again.');
    }
    throw new Error('Grammar check is temporarily unavailable.');
  }

  const payload = (await response.json()) as LanguageToolResponse;
  return (payload.matches ?? []).map((match, index) => {
    const suggestions = (match.replacements ?? [])
      .map((r) => r.value?.trim())
      .filter((v): v is string => Boolean(v))
      .slice(0, 5);

    return {
      id: `lt-${match.offset}-${match.length}-${index}`,
      kind: kindFromLanguageTool(match),
      message: match.message,
      context: match.context?.text?.trim() || snippet(text, match.offset, match.length),
      offset: match.offset,
      length: match.length,
      original: text.slice(match.offset, match.offset + match.length),
      suggestions,
      source: 'languagetool' as const,
    };
  });
}

async function checkWithAiAssist(
  text: string,
  accessToken: string | null | undefined,
): Promise<WritingIssue[]> {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  if (!supabaseUrl || !accessToken) return [];

  const response = await fetch(`${supabaseUrl}/functions/v1/writing-assist`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      apikey: import.meta.env.VITE_SUPABASE_ANON_KEY as string,
    },
    body: JSON.stringify({ text, mode: 'suggestions' }),
    signal: AbortSignal.timeout(25_000),
  });

  if (!response.ok) return [];

  const payload = (await response.json()) as { issues?: WritingIssue[] };
  return (payload.issues ?? []).map((issue, index) => ({
    ...issue,
    id: issue.id || `ai-${index}`,
    source: 'ai' as const,
  }));
}

function dedupeIssues(issues: WritingIssue[]): WritingIssue[] {
  const seen = new Set<string>();
  const result: WritingIssue[] = [];
  for (const issue of issues.sort((a, b) => a.offset - b.offset || b.suggestions.length - a.suggestions.length)) {
    const key = `${issue.offset}:${issue.length}:${issue.message.slice(0, 40)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(issue);
  }
  return result;
}

export function localGrammarIssues(text:string,language='en-GB'):WritingIssue[] {
 const issues:WritingIssue[]=[];
 const add=(offset:number,original:string,suggestion:string,message:string,kind:WritingIssueKind='spelling')=>issues.push({id:`offline-${offset}-${issues.length}`,offset,length:original.length,original,suggestions:[suggestion],message,kind,context:snippet(text,offset,original.length),source:'local'});
 const corrections=TYPO_CORRECTIONS;const accepted=new Set([...loadWritingPreferences().words,...addonWords(language)].map(word=>word.toLowerCase()));
 for(const match of text.matchAll(/\b[A-Za-z]+\b/g)){const word=match[0].toLowerCase();const fixed=Object.hasOwn(corrections,word)&&!accepted.has(word)?corrections[word]:null;if(fixed)add(match.index!,match[0],/^[A-Z]/.test(match[0])?fixed[0].toUpperCase()+fixed.slice(1):fixed,'Possible spelling error.');}
 for(const match of text.matchAll(/\b([A-Za-z]{2,})([ \t]+)\1\b/gi))add(match.index!,match[0],match[1],'Repeated word.','grammar');
 for(const match of text.matchAll(/([,;:!?])\1+/g))add(match.index!,match[0],match[1],'Repeated punctuation.','punctuation');
 return issues;
}
export async function analyzeWriting(
  text: string,
  options: {
    includeSuggestions?: boolean;
    accessToken?: string | null;
    languageCode?: string;
    disabled?: boolean;
    online?: boolean;
  } = {},
): Promise<WritingIssue[]> {
  const trimmed = text;
  if (!trimmed.trim() || options.disabled) return [];

  const includeSuggestions = options.includeSuggestions ?? true;
  const prefs=loadAdvancedPreferences();
  const acceptedWords=new Set([...loadWritingPreferences().words,...addonWords(options.languageCode??'en-GB')].map(word=>word.toLowerCase()));
  const filterIssues=(issues:WritingIssue[])=>dedupeIssues(issues).filter(issue=>!(issue.kind==='spelling'&&acceptedWords.has(issue.original.toLowerCase()))).filter(issue=>issue.kind==='spelling'||issue.kind==='grammar'&&prefs.grammar||issue.kind==='punctuation'&&prefs.punctuation||['style','clarity'].includes(issue.kind)&&prefs.clarity);
  if(options.online&&LOCAL_ONLY)return filterIssues([...(await checkPremium(text,options.languageCode??'en-GB',true)),...advancedGrammarIssues(text,options.languageCode??'en-GB')]);
  if (LOCAL_ONLY || !options.online) {
    const spelling=await offlineSpelling(text,options.languageCode??'en-GB');
    const basic=localGrammarIssues(text,options.languageCode??'en-GB');
    const rules=[...basic,...advancedGrammarIssues(text,options.languageCode??'en-GB').filter(i=>!basic.some(b=>i.offset<b.offset+b.length&&i.offset+i.length>b.offset))];
    return filterIssues([...rules,...spelling.filter(match=>!rules.some(rule=>rule.offset===match.offset&&rule.kind==='spelling')).map(match=>({id:`dictionary-${match.offset}`,offset:match.offset,length:match.original.length,original:match.original,suggestions:match.suggestions,message:'Possible spelling error. Choose a replacement or add this word to your dictionary.',kind:'spelling' as const,context:snippet(text,match.offset,match.original.length),source:'local' as const})),...(includeSuggestions?localClarityIssues(text):[]),...advancedGrammarIssues(text,options.languageCode??'en-GB')]);
  }
  const grammarIssues = await checkWithLanguageTool(trimmed, options.languageCode ?? 'en-GB');
  const localIssues = includeSuggestions ? localClarityIssues(trimmed) : [];

  let aiIssues: WritingIssue[] = [];
  if (includeSuggestions) {
    try {
      aiIssues = await checkWithAiAssist(trimmed, options.accessToken);
    } catch {
      // AI assist is optional
    }
  }

  return dedupeIssues([...grammarIssues, ...localIssues, ...aiIssues]);
}

export function countIssuesByKind(issues: WritingIssue[]): Record<WritingIssueKind, number> {
  return issues.reduce(
    (acc, issue) => {
      acc[issue.kind] += 1;
      return acc;
    },
    { grammar: 0, spelling: 0, punctuation: 0, style: 0, clarity: 0 },
  );
}

export const ISSUE_KIND_LABELS: Record<WritingIssueKind, string> = {
  grammar: 'Grammar',
  spelling: 'Spelling',
  punctuation: 'Punctuation',
  style: 'Style',
  clarity: 'Clarity',
};
