import {InstallAppButton} from '../components/ui/InstallAppButton';
import { Link } from 'react-router-dom';
import { FileText, Shield, Sparkles, Cloud, Download } from 'lucide-react';
import { KaiHubShell } from '../components/hub/KaiHubShell';
import styles from './LandingView.module.css';

import { TEMPLATE_COUNT, TEMPLATE_CATEGORY_COUNT, PREMIUM_TEMPLATE_COUNT } from '../data/templates';

const FREE_TEMPLATE_COUNT = TEMPLATE_COUNT - PREMIUM_TEMPLATE_COUNT;

export function LandingView() {
  return (
    <KaiHubShell activeAppId="kaiwriter" variant="writer" pageScroll>
      <div className={styles.page}>
        <nav className={styles.subnav} aria-label="KaiWriter">
          <a href="#features">Features</a>
          <a href="#pricing">Personal edition</a>
        </nav>

        <div className={styles.pageInner}>
      <section className={styles.hero}>
        <div className={styles.heroContent}>
          <p className={styles.eyebrow}>Professional document studio</p>
          <h1>Business documents, letters and reports — made yours</h1>
          <p className={styles.heroSub}>
            Create business documents with guided templates, reusable company details and Word-compatible exports. Add appointments to your calendar and keep writing offline.
          </p>
          <div className={styles.heroActions}>
            <InstallAppButton/>
            <Link to="/app" className={styles.primaryBtn}>Start writing free</Link>
            <a href="#pricing" className={styles.secondaryBtn}>Explore the personal edition</a>
          </div>
          <p className={styles.trialNote}>No subscription needed for writing, templates or exports. Optional online services require configuration.</p>
        </div>
        <div className={styles.heroVisual}>
          <div className={styles.mockDoc} aria-label="KaiWriter editor preview">
            <div className={styles.mockToolbar}>
              <span className={styles.mockToolbarDot} />
              <span className={styles.mockToolbarDot} />
              <span className={styles.mockToolbarDot} />
              <span className={styles.mockToolbarTitle}>KaiWriter</span>
            </div>
            <div className={styles.mockPage}>
              <p className={styles.mockDocTitle}>Business Proposal</p>
              <p className={styles.mockDocMeta}>Prepared for Acme Corp · Q2 2026</p>
              <div className={styles.mockLine} style={{ width: '100%' }} />
              <div className={styles.mockLine} style={{ width: '92%' }} />
              <div className={styles.mockLine} style={{ width: '88%' }} />
              <div className={styles.mockLine} style={{ width: '72%' }} />
            </div>
          </div>
          <p className={styles.mockCaption}>Editor preview</p>
        </div>
      </section>

      <section id="features" className={styles.features}>
        <h2>Built for professionals across every field</h2>
        <div className={styles.featureGrid}>
          <article className={styles.featureCard}>
            <FileText size={28} />
            <h3>{TEMPLATE_COUNT} professional templates</h3>
            <p>{FREE_TEMPLATE_COUNT} standard templates plus {PREMIUM_TEMPLATE_COUNT} flagship designs — organized across {TEMPLATE_CATEGORY_COUNT} categories.</p>
          </article>
          <article className={styles.featureCard}>
            <Sparkles size={28} />
            <h3>Smart template wizard</h3>
            <p>Pick a template, answer a few questions — client name, dates, amounts — and placeholders fill in automatically.</p>
          </article>
          <article className={styles.featureCard}>
            <Download size={28} />
            <h3>Export that impresses</h3>
            <p>Open DOCX files and export Word-compatible DOCX, plain text or print/save as PDF. Review imported complex layouts before sending.</p>
          </article>
          <article className={styles.featureCard}>
            <Cloud size={28} />
            <h3>Local writing, optional account</h3>
            <p>Start instantly with no account. Documents save on this device. Cloud sign-in and syncing depend on the connected service; keep workspace backups.</p>
          </article>
          <article className={styles.featureCard}>
            <Shield size={28} />
            <h3>Grammar &amp; proofread</h3>
            <p>Use document checks and your browser’s spelling tools. Optional online proofreading shares the selected text with LanguageTool; AI assistance requires a configured service and your permission.</p>
          </article>
        </div>
      </section>

      <section id="pricing" className={styles.pricing}>
        <h2>Your personal document workspace</h2>
        <p>Unlimited local documents, all templates, reusable business details, version history and DOCX exports are included. No Word subscription required.</p>
        <p>Documents are stored on this device. Cloud sign-in and sync are not available in this edition. Optional online proofreading and Kai AI send text only when you add your own account or key and ask. The device PIN is an app lock, not document encryption.</p>
        <Link to="/app" className={styles.primaryBtn}>Open KaiWriter</Link>
      </section>
        </div>

      <footer className={styles.footer}>
        <span>© {new Date().getFullYear()} KaiWriter</span>
        <Link to="/app">Open App</Link>
      </footer>
      </div>
    </KaiHubShell>
  );
}
