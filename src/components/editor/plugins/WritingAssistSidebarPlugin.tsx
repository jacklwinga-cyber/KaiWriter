import { loadCorrectionMemory, rememberChoice, withRememberedFirst, forgetKept } from '../../../lib/correctionMemory';
import {rebaseWritingIssues} from '../../../lib/rebaseWritingIssues';
import {premiumConnected} from '../../../lib/languageToolPremium';
import {WritingTools} from './WritingTools';
import {RewritePanel} from './RewritePanel';
import {addPersonalWord} from '../../../lib/writingPreferences';
import { LOCAL_ONLY } from '../../../lib/deploymentMode';
import {TONE_GOALS,toneProfile,type ToneGoal,type ToneProfile} from '../../../lib/clarityTone';
import {loadAdvancedPreferences,saveAdvancedPreferences} from '../../../lib/advancedWriting';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import {
  CheckCircle2, Loader2, SpellCheck, Lightbulb, X, ChevronRight, RefreshCw,
} from 'lucide-react';
import styles from '../../layout/MainLayout.module.css';
import assistStyles from './WritingAssistSidebar.module.css';
import {useAuth} from '../../../contexts/useAuth';
import {useEditorPreferences} from '../../../contexts/useEditorPreferences';
import {
  analyzeWriting,
  countIssuesByKind,
  ISSUE_KIND_LABELS,
  type WritingIssue,
  type WritingIssueKind,
} from '../../../lib/writingAssist';
import {
  applyPlainTextEditInEditor,
  getPlainTextFromEditor,
  getSelectedPlainText,
  getSelectedPlainTextOffset,
  selectPlainTextRangeInEditor,
} from '../../../lib/plainTextMap';

type CheckScope = 'document' | 'selection';
type AssistTab = 'grammar' | 'suggestions' | 'rewrite';

interface WritingAssistSidebarPluginProps {
  onClose?: () => void;
  initialTab?: AssistTab;
  autoRun?: boolean;
}

export function WritingAssistSidebarPlugin({
  onClose,
  initialTab = 'grammar',
  autoRun = false,
}: WritingAssistSidebarPluginProps) {
  const [editor] = useLexicalComposerContext();
  const { accessToken } = useAuth();
  const { languageToolCode } = useEditorPreferences();
  const [tab, setTab] = useState<AssistTab>(initialTab);
  const [scope, setScope] = useState<CheckScope>('document');
  const [issues, setIssues] = useState<WritingIssue[]>([]);
  const [memory, setMemory] = useState(loadCorrectionMemory);
  useEffect(() => {
    const refresh = () => setMemory(loadCorrectionMemory());
    window.addEventListener('kaiwriter-correction-memory-changed', refresh);
    return () => window.removeEventListener('kaiwriter-correction-memory-changed', refresh);
  }, []);
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice,setNotice]=useState('');
  const [lastChecked, setLastChecked] = useState<number | null>(null);
  const [toneGoal, setToneGoal] = useState<ToneGoal>(() => loadAdvancedPreferences().tone);
  const [profile, setProfile] = useState<ToneProfile | null>(null);
  const autoRan = useRef(false);
  const checkedText = useRef('');
  const requestId = useRef(0);
  const running = useRef<AbortController | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  useEffect(() => () => running.current?.abort(), []);
  const [online, setOnline] = useState(false);
  const [premiumReady,setPremiumReady]=useState(premiumConnected);
  useEffect(()=>{const update=()=>{requestId.current++;running.current?.abort();setPremiumReady(premiumConnected());setOnline(false);setIssues([]);setLoading(false);};window.addEventListener('kaiwriter-premium-changed',update);return()=>window.removeEventListener('kaiwriter-premium-changed',update);},[]);

  useEffect(()=>{const changed=()=>{requestId.current++;running.current?.abort();setLoading(false);setIssues([]);setLastChecked(null);setProfile(null);setToneGoal(loadAdvancedPreferences().tone);};window.addEventListener('kaiwriter-writing-changed',changed);return()=>window.removeEventListener('kaiwriter-writing-changed',changed);},[]);

  const visibleIssues = useMemo(() => {
    const filtered = issues.filter((issue) => !dismissed.has(issue.id));
    if (tab === 'grammar') {
      return filtered.filter((issue) =>
        issue.kind === 'grammar' || issue.kind === 'spelling' || issue.kind === 'punctuation',
      );
    }
    return filtered.filter((issue) => issue.kind === 'style' || issue.kind === 'clarity' || issue.kind === 'tone' || issue.source === 'ai');
  }, [issues, dismissed, tab]);

  const counts = useMemo(() => countIssuesByKind(issues.filter((i) => !dismissed.has(i.id))), [issues, dismissed]);

  const runCheck = useCallback(async (nextScope: CheckScope = scope, nextTab: AssistTab = tab) => {
    const ticket = ++requestId.current;
    running.current?.abort();
    const controller = new AbortController();
    running.current = controller;
    setProgress(null);
    setLoading(true);
    setError(null);setNotice('');
    setScope(nextScope);

    try {
      const text =
        nextScope === 'selection'
          ? getSelectedPlainText(editor)
          : getPlainTextFromEditor(editor);

      if (!text.trim()) {
        setIssues([]);
        setError(nextScope === 'selection' ? 'Select some text to proofread.' : 'Document is empty.');
        return;
      }

      const entireText = getPlainTextFromEditor(editor);
      const baseOffset = nextScope === 'selection' ? getSelectedPlainTextOffset(editor) : 0;
      if (baseOffset === null) throw new Error('Select text inside a paragraph, or check the whole document.');
      const results = await analyzeWriting(text, {
        includeSuggestions: nextTab === 'suggestions' || nextTab === 'grammar',
        accessToken, online,
        languageCode: languageToolCode,
        disabled: false,
        signal: controller.signal,
        onProgress: (fraction) => { if (ticket === requestId.current) setProgress(fraction); },
      });
      if(ticket!==requestId.current)return;
      if (entireText !== getPlainTextFromEditor(editor)) throw new Error('The document changed. Run the check again.');
      checkedText.current = entireText;
      setProfile(languageToolCode.startsWith('en') ? toneProfile(text, loadAdvancedPreferences().tone) : null);
      setIssues(results.map(issue => ({...issue, offset: issue.offset + baseOffset})));
      setDismissed(new Set());
      setLastChecked(Date.now());
    } catch (err) {
      if(ticket===requestId.current&&!(err instanceof DOMException&&err.name==='AbortError'))setError(err instanceof Error ? err.message : 'Could not run proofread.');
    } finally {
      if(ticket===requestId.current){setLoading(false);setProgress(null);if(running.current===controller)running.current=null;}
    }
  }, [editor, scope, tab, accessToken, online, languageToolCode]);

  useEffect(() => {
    if (!autoRun || autoRan.current || initialTab === 'rewrite') return;
    autoRan.current = true;
    void runCheck('document', initialTab);
  }, [autoRun, initialTab, runCheck]);

  const handleApply = (issue: WritingIssue, suggestion: string) => {
    const replacement = suggestion;
    if(typeof replacement!=='string')return;

    const text = getPlainTextFromEditor(editor);
    if (text !== checkedText.current || text.slice(issue.offset, issue.offset + issue.length) !== issue.original) {
      setError('This suggestion is out of date. Run the check again.'); setIssues([]); return;
    }
    if (!applyPlainTextEditInEditor(editor, issue.offset, issue.length, replacement)) {
      setError('Could not safely apply this change. Edit it manually.'); return;
    }
    if (issue.kind === 'spelling') rememberChoice(issue.original, replacement);
    const latest=getPlainTextFromEditor(editor);checkedText.current=latest;
    setIssues(current=>rebaseWritingIssues(current,issue,replacement,latest));
    setError(null);setNotice('Change applied. Remaining suggestions are ready; Undo restores the change.');
  };

  const handleFocus = (issue: WritingIssue) => {
    if(getPlainTextFromEditor(editor)!==checkedText.current){setError('The document changed. Run the check again.');return;}
    selectPlainTextRangeInEditor(editor, issue.offset, issue.length);
  };

  const handleDismiss = (issueId: string) => {
    setDismissed((prev) => new Set(prev).add(issueId));
  };

  const grammarCount = counts.grammar + counts.spelling + counts.punctuation;
  const suggestionCount = counts.style + counts.clarity + counts.tone;
  const changeToneGoal = (goal: ToneGoal) => {
    try { saveAdvancedPreferences({ ...loadAdvancedPreferences(), tone: goal }); } catch { setError('Could not save the tone goal. Check available storage.'); return; }
    setToneGoal(goal);
    if (lastChecked) void runCheck(scope, 'suggestions');
  };

  return (
    <div className={styles.navigationPane} data-kw-target="proofread.pane">
      <div className={styles.paneHeader}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <SpellCheck size={16} />
          <span>Review &amp; Proofread</span>
        </div>
        {onClose && (
          <button type="button" className={styles.paneCloseBtn} onClick={onClose}>
            <X size={16} />
          </button>
        )}
      </div>

      <div className={assistStyles.tabs}>
        <button
          type="button"
          className={`${assistStyles.tab} ${tab === 'grammar' ? assistStyles.tabActive : ''}`}
          onClick={() => setTab('grammar')}
        >
          Grammar
          {grammarCount > 0 && <span className={assistStyles.tabBadge}>{grammarCount}</span>}
        </button>
        <button
          type="button"
          className={`${assistStyles.tab} ${tab === 'suggestions' ? assistStyles.tabActive : ''}`}
          onClick={() => setTab('suggestions')}
        >
          Suggestions
          {suggestionCount > 0 && <span className={assistStyles.tabBadge}>{suggestionCount}</span>}
        </button>
        <button
          type="button"
          className={`${assistStyles.tab} ${tab === 'rewrite' ? assistStyles.tabActive : ''}`}
          onClick={() => setTab('rewrite')}
        >
          Rewrite
        </button>
      </div>

      {tab === 'rewrite' ? <RewritePanel languageCode={languageToolCode} /> : <>

      <WritingTools/>
      <div className={assistStyles.controls}>
        {LOCAL_ONLY&&<label style={{fontSize:12,lineHeight:1.6}}><input type="checkbox" checked={online} disabled={!premiumReady} onChange={e=>{setOnline(e.target.checked);setIssues([]);}}/> Send the chosen document text or selection and my API account details to LanguageTool Premium when I press Check. {premiumReady?'API credentials ready for this session.':'Connect your API account in Proofreading settings & add-ons first.'}</label>}
        {!LOCAL_ONLY && <label style={{fontSize:12,lineHeight:1.6}}><input type="checkbox" checked={online} onChange={e=>{setOnline(e.target.checked);setIssues([]);}}/> Use online proofreading. Sends the chosen text to LanguageTool and, when signed in, AI assistance through Anthropic.</label>}
        {!online && <p style={{fontSize:12}}>Offline English spelling, grammar, punctuation, clarity and tone checks. Choose British or American English in the document language settings. No text leaves this device.</p>}
        <div className={assistStyles.scopeRow}>
          <button
            type="button"
            className={`${assistStyles.scopeBtn} ${scope === 'document' ? assistStyles.scopeBtnActive : ''}`}
            onClick={() => setScope('document')}
          >
            Whole document
          </button>
          <button
            type="button"
            className={`${assistStyles.scopeBtn} ${scope === 'selection' ? assistStyles.scopeBtnActive : ''}`}
            onClick={() => setScope('selection')}
          >
            Selection
          </button>
        </div>
        <button
          type="button"
          className={assistStyles.runBtn}
          disabled={loading}
          onClick={() => void runCheck(scope, tab)}
        >
          {loading ? <Loader2 size={14} className={assistStyles.spin} /> : <RefreshCw size={14} />}
          {online?'Check via LanguageTool Premium':tab === 'grammar' ? 'Check grammar & spelling' : 'Get writing suggestions'}
        </button>
      </div>

      {tab === 'suggestions' && (
        <div className={assistStyles.toneBox}>
          <label>
            Tone goal{' '}
            <select aria-label="Tone goal" value={toneGoal} onChange={(e) => changeToneGoal(e.target.value as ToneGoal)}>
              {TONE_GOALS.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
            </select>
          </label>
          <p className={assistStyles.toneHint}>{TONE_GOALS.find((g) => g.id === toneGoal)?.hint} Checked on this device.</p>
          {profile && !loading && (
            <section aria-label="Tone summary" className={assistStyles.toneCard}>
              <p className={assistStyles.toneLabels}>
                Sounds <strong>{profile.formality}</strong> · <strong>{profile.confidence}</strong> · <strong>{profile.sentiment}</strong>
              </p>
              <p className={assistStyles.toneHint}>Based on {profile.words} words: {profile.notes.join(', ')}.</p>
              {profile.advice && <p className={assistStyles.toneAdvice}>{profile.advice}</p>}
            </section>
          )}
        </div>
      )}

      {loading && progress !== null && progress < 1 && (
        <p role="status" aria-live="polite" style={{ padding: '4px 12px', fontSize: 12 }}>
          Checking the document… {Math.round(progress * 100)}%
          <progress value={progress} max={1} aria-label="Check progress" style={{ display: 'block', width: '100%', marginTop: 4 }} />
        </p>
      )}
      {error && <p className={assistStyles.error} role="alert">{error}</p>}
      {notice&&<p role="status" style={{padding:12,fontSize:13}}>{notice}</p>}

      {!loading && lastChecked && visibleIssues.length === 0 && !error && (
        <div className={assistStyles.emptyGood}>
          <CheckCircle2 size={20} />
          <p>{tab === 'grammar' ? 'No grammar or spelling issues found.' : 'No writing suggestions right now.'}</p>
        </div>
      )}

      <div className={assistStyles.issueList}>
        {visibleIssues.map((issue) => (
          <IssueCard
            key={issue.id}
            issue={issue.kind === 'spelling' && !issue.contextualFirst ? { ...issue, suggestions: withRememberedFirst(issue.original, issue.suggestions, memory) } : issue}
            onFocus={() => handleFocus(issue)}
            onApply={(suggestion) => handleApply(issue, suggestion)}
            onDismiss={() => handleDismiss(issue.id)}
            onAddWord={issue.kind==='spelling'?()=>{try{const added=addPersonalWord(issue.original);forgetKept(issue.original);handleDismiss(issue.id);setError(added?'Word added to your personal dictionary.':'Word is already in your personal dictionary.');}catch(error){setError(error instanceof Error?error.message:'Could not save your dictionary.');}}:undefined}
          />
        ))}
      </div>
      </>}
    </div>
  );
}

function IssueCard({
  issue,
  onFocus,
  onApply,
  onDismiss, onAddWord,
}: {
  issue: WritingIssue;
  onFocus: () => void;
  onApply: (suggestion: string) => void;
  onDismiss: () => void;
  onAddWord?: () => void;
}) {
  return (
    <article className={assistStyles.issueCard}>
      <div className={assistStyles.issueHeader}>
        <KindBadge kind={issue.kind} />
        <button type="button" className={assistStyles.dismissBtn} onClick={onDismiss} aria-label="Dismiss">
          <X size={12} />
        </button>
      </div>
      <p className={assistStyles.issueMessage}>{issue.message}</p>
      <button type="button" className={assistStyles.contextBtn} onClick={onFocus}>
        “{issue.original || issue.context}”
        <ChevronRight size={12} />
      </button>
      {onAddWord&&<button type="button" onClick={onAddWord}>Add to dictionary</button>}
      {issue.suggestions.length > 0 ? (
        <div className={assistStyles.suggestions}>
          {issue.suggestions.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              className={assistStyles.suggestionBtn}
              onClick={() => onApply(suggestion)}
            >
              {suggestion || 'Remove this text'}
            </button>
          ))}
        </div>
      ) : issue.kind === 'clarity' || issue.kind === 'tone' ? (
        <p className={assistStyles.manualHint}>
          <Lightbulb size={12} /> Revise manually — select the text to edit.
        </p>
      ) : null}
    </article>
  );
}

function KindBadge({ kind }: { kind: WritingIssueKind }) {
  return <span className={`${assistStyles.kindBadge} ${assistStyles[`kind_${kind}`]}`}>{ISSUE_KIND_LABELS[kind]}</span>;
}
