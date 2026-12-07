/** The Design tab, as in Word: page background (colour, watermark, borders) and document branding. */
import { Lock, Palette } from 'lucide-react';
import styles from '../../layout/MainLayout.module.css';
import type { PageSetup } from '../../../lib/pageSetup';
import { PageBackgroundMenus } from './PageBackgroundMenus';

export function DesignRibbon({ pageSetup, onPageSetupChange, onOpenBranding, onOpenStyles, isPro, onRequestUpgrade }: {
  pageSetup?: PageSetup;
  onPageSetupChange?: (patch: Partial<PageSetup>) => void;
  onOpenBranding?: () => void;
  onOpenStyles?: () => void;
  isPro?: boolean;
  onRequestUpgrade?: () => void;
}) {
  return (
    <div className={styles.ribbonToolbar}>
      {onOpenStyles && (
        <div className={styles.compactRibbonGroup} role="group" aria-label="Document formatting">
          <button type="button" className={styles.largeToolBtn} onClick={onOpenStyles} title="Styles and themes for the whole document">
            <Palette size={24} />
            <span>Styles &amp; Themes</span>
          </button>
        </div>
      )}
      {pageSetup && onPageSetupChange && (
        <div className={styles.compactRibbonGroup} role="group" aria-label="Page background">
          <PageBackgroundMenus pageSetup={pageSetup} onChange={onPageSetupChange} />
        </div>
      )}
      <div className={styles.compactRibbonGroup} role="group" aria-label="Branding" style={{ borderRight: 'none' }}>
        <button type="button" className={styles.largeToolBtn} title="Document branding"
          onClick={() => (isPro ? onOpenBranding?.() : onRequestUpgrade?.())} style={{ position: 'relative' }}>
          <Palette size={24} />
          <span>Branding</span>
          {!isPro && <Lock size={10} style={{ position: 'absolute', top: 8, right: 8, opacity: 0.7 }} aria-label="Pro" />}
        </button>
      </div>
    </div>
  );
}
