import {extractBracketTokens} from '../../../lib/mergeFields';
import { openWordCount } from '../review/wordCountEvents';
import { useEffect, useRef, useState } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $getRoot } from 'lexical';
import {
  CheckCircle, BookOpen, LayoutTemplate, Maximize2, Minus, Plus, Globe, FileText,
} from 'lucide-react';
import styles from '../../layout/MainLayout.module.css';
import { LanguageModal } from '../../ui/LanguageModal';
import {useEditorPreferences} from '../../../contexts/useEditorPreferences';
import { PAGE_INFO_EVENT, type PageInfo } from './PaginationPlugin';

/** How long typing must pause before the word and page counts are refreshed. */
const STATS_DELAY_MS = 250;

interface StatusBarPluginProps {
  isFocusMode?: boolean;
  onToggleFocus?: () => void;
}

function estimatePageCount(rootHeightPx: number, pageHeightPx: number): number {
  if (!pageHeightPx) return 1;
  return Math.max(1, Math.ceil(rootHeightPx / pageHeightPx));
}

export function StatusBarPlugin({ isFocusMode = false, onToggleFocus }: StatusBarPluginProps) {
  const [editor] = useLexicalComposerContext();
  const {
    localeLabel,
    zoom,
    setZoom,
    zoomIn,
    zoomOut,
    viewMode,
    setViewMode,
    disableSpellCheck,
  } = useEditorPreferences();

  const [wordCount, setWordCount] = useState(0);
  const [pageCount, setPageCount] = useState(1);
  // Print Layout's pages (exact, with the caret's page); null in the other views.
  const [pageInfo, setPageInfo] = useState<PageInfo | null>(null);
  useEffect(() => {
    const on = (e: Event) => setPageInfo((e as CustomEvent<PageInfo | null>).detail);
    window.addEventListener(PAGE_INFO_EVENT, on);
    return () => window.removeEventListener(PAGE_INFO_EVENT, on);
  }, []);
  const [languageOpen, setLanguageOpen] = useState(false);
  const [accessibility, setAccessibility] = useState<'good' | 'review'>('good');
  const sliderRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const updateStats = () => {
      editor.getEditorState().read(() => {
        const textContent = $getRoot().getTextContent();
        const words = textContent.trim().split(/\s+/).filter((word) => word.length > 0);
        setWordCount(words.length);

        const rootEl = editor.getRootElement();
        if (rootEl) {
          const pageEl = rootEl.closest('[data-page-stack]') as HTMLElement | null;
          const computed=getComputedStyle(rootEl);
          const pageHeight=parseFloat(computed.getPropertyValue('--page-min-height'))||1122;
          const margin=parseFloat(computed.getPropertyValue('--page-padding'))||96;
          const last=rootEl.lastElementChild as HTMLElement|null;
          const scale=(pageEl?.getBoundingClientRect().width??1)/(pageEl?.offsetWidth||1);
          const contentHeight=last?Math.max(0,(last.getBoundingClientRect().bottom-rootEl.getBoundingClientRect().top)/(scale||1)):0;
          setPageCount(estimatePageCount(contentHeight,Math.max(1,pageHeight-2*margin))+rootEl.querySelectorAll('.kw-page-break').length);
        }

        const hasPlaceholder = extractBracketTokens(textContent).length>0||/\{\{[^{}]+\}\}/.test(textContent);
        const hasHeading = rootEl?.querySelector('h1,h2,h3');
        setAccessibility(hasHeading && !hasPlaceholder ? 'good' : hasPlaceholder ? 'review' : 'good');
      });
    };

    updateStats();
    // Counting every word and measuring the page is slow in long documents, so it
    // waits for a short pause in typing instead of running on every keystroke.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unregister = editor.registerUpdateListener(({dirtyElements,dirtyLeaves}) => {
      if(!dirtyElements.size&&!dirtyLeaves.size)return;
      clearTimeout(timer);
      timer=setTimeout(updateStats,STATS_DELAY_MS);
    });
    return () => { clearTimeout(timer); unregister(); };
  }, [editor]);

  return (
    <>
      <div className={styles.statusBar}>
        <div className={styles.statusLeft}>
          {pageInfo ? <span aria-live="polite">Page {pageInfo.current} of {pageInfo.total}</span> : <span>Approx. {pageCount} {pageCount===1?'page':'pages'}</span>}
          <button type="button" className={styles.statusBtn} title="Word count and readability (Ctrl+Shift+G)" onClick={openWordCount}>{wordCount} words</button>
          <button type="button" className={styles.statusBtn} title="Proofing language" data-kw-target="editor.language" onClick={() => setLanguageOpen(true)}>
            {localeLabel}
          </button>
          <div className={styles.statusMeta}>
            <CheckCircle size={14} />
            <span>
              Document check: {accessibility === 'good' ? 'No placeholders' : 'Review placeholders'}
            </span>
          </div>
          {disableSpellCheck && <span className={styles.statusMuted}>Proofing off</span>}
        </div>

        <div className={styles.statusRight}>
          <button
            type="button"
            className={`${styles.statusIconBtn} ${isFocusMode ? styles.statusIconBtnActive : ''}`}
            title={isFocusMode ? 'Exit Focus' : 'Focus'}
            onClick={onToggleFocus}
          >
            <Maximize2 size={14} />
            <span>Focus</span>
          </button>

          <div className={styles.viewModeGroup}>
            <button
              type="button"
              className={`${styles.statusIconBtn} ${viewMode === 'print' ? styles.statusIconBtnActive : ''}`}
              title="Print Layout"
              onClick={() => setViewMode('print')}
            >
              <FileText size={14} />
            </button>
            <button
              type="button"
              className={`${styles.statusIconBtn} ${viewMode === 'web' ? styles.statusIconBtnActive : ''}`}
              title="Web Layout"
              onClick={() => setViewMode('web')}
            >
              <Globe size={14} />
            </button>
            <button
              type="button"
              className={`${styles.statusIconBtn} ${viewMode === 'read' ? styles.statusIconBtnActive : ''}`}
              title="Read Mode"
              onClick={() => setViewMode('read')}
            >
              <BookOpen size={14} />
            </button>
            <button
              type="button"
              className={styles.statusIconBtn}
              title="Draft view"
              onClick={() => setViewMode('print')}
            >
              <LayoutTemplate size={14} />
            </button>
          </div>

          <div className={styles.zoomGroup}>
            <button type="button" className={styles.zoomBtn} onClick={zoomOut} aria-label="Zoom out">
              <Minus size={14} />
            </button>
            <input
              ref={sliderRef}
              type="range"
              min={50}
              max={200}
              step={5}
              value={zoom}
              className={styles.zoomRange}
              onChange={(e) => setZoom(Number(e.target.value))}
              aria-label="Zoom"
            />
            <button type="button" className={styles.zoomBtn} onClick={zoomIn} aria-label="Zoom in">
              <Plus size={14} />
            </button>
            <button
              type="button"
              className={styles.zoomLabel}
              onClick={() => setZoom(100)}
              title="Reset zoom to 100%"
            >
              {zoom}%
            </button>
          </div>
        </div>
      </div>

      <LanguageModal isOpen={languageOpen} onClose={() => setLanguageOpen(false)} />
    </>
  );
}
