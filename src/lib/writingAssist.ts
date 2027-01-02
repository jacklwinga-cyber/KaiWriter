import {checkPremium} from './languageToolPremium';
import {advancedGrammarIssues} from './advancedGrammar';
import {offlineDocumentIssues} from './offlineDocument';
import {snippet,dedupeIssues,styleIssues,localGrammarIssues,filterIssues,loadProofContext} from './offlineProofreading';
export {styleIssues,localGrammarIssues};
import { LOCAL_ONLY } from './deploymentMode';
import type { WritingIssueKind } from '../../packages/kaiproofread/src/types';
export type { WritingIssueKind };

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
  /** The KaiProofread rule that found it, when the engine gives one (for Help ▸ Why?). */
  rule?: string;
  contextualFirst?: true;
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


function kindFromLanguageTool(match: LanguageToolMatch): WritingIssueKind {
  const issueType = match.rule?.issueType?.toLowerCase() ?? '';
  const category = match.rule?.category?.id?.toLowerCase() ?? '';

  if (issueType.includes('misspelling') || category.includes('typo')) return 'spelling';
  if (issueType.includes('punctuation') || category.includes('punctuation')) return 'punctuation';
  if (category.includes('style') || issueType.includes('style')) return 'style';
  if (issueType.includes('grammar') || category.includes('grammar')) return 'grammar';
  return 'grammar';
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

export async function analyzeWriting(
  text: string,
  options: {
    includeSuggestions?: boolean;
    accessToken?: string | null;
    languageCode?: string;
    disabled?: boolean;
    online?: boolean;
    /** Progress of a long local check, from 0 to 1. */
    onProgress?: (fraction: number) => void;
    /** Stops a local check that is no longer wanted. */
    signal?: AbortSignal;
  } = {},
): Promise<WritingIssue[]> {
  const trimmed = text;
  if (!trimmed.trim() || options.disabled) return [];

  const includeSuggestions = options.includeSuggestions ?? true;
  const ctx=loadProofContext(options.languageCode??'en-GB',includeSuggestions);
  if(options.online&&LOCAL_ONLY)return filterIssues([...(await checkPremium(text,options.languageCode??'en-GB',true)),...advancedGrammarIssues(text,options.languageCode??'en-GB',ctx),...(includeSuggestions?styleIssues(text,options.languageCode??'en-GB',ctx.prefs):[])],ctx);
  if (LOCAL_ONLY || !options.online) {
    return offlineDocumentIssues(text, options.languageCode ?? 'en-GB', { includeSuggestions, onProgress: options.onProgress, signal: options.signal });
  }
  const grammarIssues = await checkWithLanguageTool(trimmed, options.languageCode ?? 'en-GB');
  const localIssues = includeSuggestions ? styleIssues(trimmed, options.languageCode ?? 'en-GB') : [];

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
    { grammar: 0, spelling: 0, punctuation: 0, style: 0, clarity: 0, tone: 0 },
  );
}

export const ISSUE_KIND_LABELS: Record<WritingIssueKind, string> = {
  grammar: 'Grammar',
  spelling: 'Spelling',
  punctuation: 'Punctuation',
  style: 'Style',
  clarity: 'Clarity',
  tone: 'Tone',
};
