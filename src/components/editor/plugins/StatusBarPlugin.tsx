import { useEffect, useRef, useState } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $getRoot } from 'lexical';
import { $checkAccessibility } from '../review/accessibility';
import { setAccessibilityPaneOpen } from '../review/accessibilityPane';
import {
  CheckCircle, TriangleAlert, BookOpen, LayoutTemplate, Maximize2, Minus, Plus, Globe, FileText,
} from 'lucide-react';
import styles from '../../layout/MainLayout.module.css';
import { LanguageModal } from '../../ui/LanguageModal';
import { useEditorPreferences } from '../../../contexts/EditorPreferencesContext';
import { useEditorChromeOptional } from '../../../contexts/EditorChromeContext';

interface StatusBarPluginProps {
  isFocusMode?: boolean;
  onToggleFocus?: () => void;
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
  const pageInfo = useEditorChromeOptional()?.pageInfo ?? { current: 1, total: 1 };
  const [languageOpen, setLanguageOpen] = useState(false);
  const [accessibility, setAccessibility] = useState<'good' | 'review' | number>('good');
  const sliderRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const updateStats = () => {
      editor.getEditorState().read(() => {
        const textContent = $getRoot().getTextContent();
        const words = textContent.trim().split(/\s+/).filter((word) => word.length > 0);
        setWordCount(words.length);

        // Template placeholders first, then the accessibility checker's findings.
        const hasPlaceholder = /\[[^\]]{2,}\]/.test(textContent);
        const issues = hasPlaceholder ? 0 : $checkAccessibility().length;
        setAccessibility(hasPlaceholder ? 'review' : issues ? issues : 'good');
      });
    };

    updateStats();
    // Counting words and checking accessibility read the whole document: do it
    // when typing pauses, not on every keystroke (long documents typed slowly).
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = editor.registerUpdateListener(({ dirtyElements, dirtyLeaves }) => {
      if (!dirtyElements.size && !dirtyLeaves.size) return;
      clearTimeout(timer);
      timer = setTimeout(updateStats, 300);
    });
    return () => { clearTimeout(timer); stop(); };
  }, [editor]);

  return (
    <>
      <div className={styles.statusBar}>
        <div className={styles.statusLeft}>
          <span>Page {pageInfo.current} of {pageInfo.total}</span>
          <span>{wordCount} words</span>
          <button type="button" className={styles.statusBtn} onClick={() => setLanguageOpen(true)}>
            {localeLabel}
          </button>
          <button type="button" className={`${styles.statusMeta} ${styles.statusBtn}`} onClick={() => setAccessibilityPaneOpen(true)}
            title="Check Accessibility (Review tab)">
            {accessibility === 'good' ? <CheckCircle size={14} /> : <TriangleAlert size={14} />}
            <span>
              Accessibility: {accessibility === 'good' ? 'Good to go' : accessibility === 'review' ? 'Review placeholders' : `${accessibility} issue${accessibility === 1 ? '' : 's'}`}
            </span>
          </button>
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
              <BookOpen size={14} />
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
              <FileText size={14} />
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
