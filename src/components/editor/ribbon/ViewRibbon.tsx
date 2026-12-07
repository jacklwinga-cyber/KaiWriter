import {PageViewControls} from '../PageViewControls';
import {RibbonIconButton} from './RibbonIconButton';
import {useTheme} from '../../../contexts/useTheme';
import {useEditorPreferences} from '../../../contexts/useEditorPreferences';
import styles from '../../layout/MainLayout.module.css';

interface ViewRibbonProps {
  onOpenNavigation?: () => void;
  onOpenComments?: () => void;
  onOpenProofread?: () => void;
  onToggleFocus?: () => void;
  isFocusMode?: boolean;
}

export function ViewRibbon({ onOpenNavigation, onOpenComments, onOpenProofread, onToggleFocus, isFocusMode }: ViewRibbonProps) {
  const {theme,setTheme}=useTheme();const {setZoom}=useEditorPreferences();
  return (
    <div className={styles.ribbonToolbar}><PageViewControls/>
      <div className={styles.compactRibbonGroup}>
        <RibbonIconButton type="button" className={styles.largeToolBtn} onClick={onOpenNavigation}>
          
          <span>Navigation</span>
        </RibbonIconButton>
        <RibbonIconButton type="button" className={styles.largeToolBtn} onClick={onOpenComments}>
          
          <span>Comments</span>
        </RibbonIconButton>
        <RibbonIconButton type="button" className={styles.largeToolBtn} onClick={onOpenProofread}>
          
          <span>Proofread</span>
        </RibbonIconButton>
        <RibbonIconButton type="button" className={styles.largeToolBtn} onClick={onToggleFocus}>
          
          <span>{isFocusMode ? 'Exit Focus' : 'Focus'}</span>
        </RibbonIconButton>
      </div>
      <div className={styles.compactRibbonGroup}><label style={{display:'flex',flexDirection:'column',gap:8,color:'var(--text-primary)'}}>Appearance<select aria-label="Appearance" value={theme} onChange={e=>setTheme(e.target.value as 'light'|'dark'|'system')} className={styles.toolbarSelect}><option value="light">Light</option><option value="dark">Dark</option><option value="system">Follow system</option></select></label></div>
      <div className={styles.compactRibbonGroup} style={{ borderRight: 'none' }}>
        <RibbonIconButton type="button" className={styles.largeToolBtn} onClick={() => setZoom(100)}>
          
          <span>100% Zoom</span>
        </RibbonIconButton>
      </div>
    </div>
  );
}
