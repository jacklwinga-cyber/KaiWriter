import {WordChanges} from './WordChanges';
import {RibbonIconButton} from './RibbonIconButton';
import styles from '../../layout/MainLayout.module.css';

interface ReviewRibbonProps {
  onProofread?: () => void;
  onWritingSuggestions?: () => void;
  onKaiAssist?: () => void;
  onComments?:()=>void;onCheckDocument?:()=>void;
}

export function ReviewRibbon({ onProofread, onWritingSuggestions, onKaiAssist,onComments,onCheckDocument }: ReviewRibbonProps) {
  return (
    <div className={styles.ribbonToolbar}>
      <div className={styles.compactRibbonGroup}>
        <WordChanges/>
        <RibbonIconButton type="button" className={styles.largeToolBtn} onClick={onKaiAssist}>
          
          <span>Kai Assist</span>
        </RibbonIconButton>
        <RibbonIconButton type="button" className={styles.largeToolBtn} onClick={onProofread}>
          
          <span>Spelling &amp; Grammar</span>
        </RibbonIconButton>
        <RibbonIconButton type="button" className={styles.largeToolBtn} onClick={onWritingSuggestions}>
          
          <span>Writing Suggestions</span>
        </RibbonIconButton>
        <RibbonIconButton type="button" className={styles.largeToolBtn} onClick={onProofread}>
          
          <span>Dictionary &amp; alternatives</span>
        </RibbonIconButton>
        <RibbonIconButton type="button" className={styles.largeToolBtn} onClick={onComments}>Comments</RibbonIconButton>
        <RibbonIconButton type="button" className={styles.largeToolBtn} onClick={onCheckDocument}>Check document</RibbonIconButton>
      </div>
    </div>
  );
}
