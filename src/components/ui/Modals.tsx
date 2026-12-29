import { formatDateTime } from '../../lib/dateFormat';
import { LOCAL_ONLY, LOCAL_WORKSPACE_KEY, localWorkspaces, preferredLocalWorkspace } from '../../lib/deploymentMode';
import {version as appVersion} from '../../../package.json';
import React, { useState, useEffect } from 'react';
import { X, User, Sparkles, Check, History, Lock, RotateCcw, Palette, Mail, Cloud, FlaskConical } from 'lucide-react';
import {useAuth} from '../../contexts/useAuth';
import { PRO_FEATURES, FREE_FEATURES, openBillingPortal } from '../../lib/stripe';
import {
  getLegacyPinProQaStatus,
  resetLegacyPinProQaState,
  simulateLegacyPinProPlan,
  simulateLegacyPinProTrial,
  type LegacyPinProQaStatus,
} from '../../lib/legacyPinPro';
import { listVersions, saveVersion, type DocumentVersion } from '../../lib/versionStore';
import type { DocumentBranding } from '../../lib/branding';
import { DEFAULT_BRAND_COLOR } from '../../lib/branding';
import type { BrandProfile } from '../../lib/brand/brandProfile';
import { documentBrandingFromProfile } from '../../lib/brand/documentBranding';
import { useDialogFocus } from './useDialogFocus';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function SettingsModal({ isOpen, onClose, children }: ModalProps & {children?:React.ReactNode}) {
  const { refreshLegacyPinProNotice, isCloudAccount } = useAuth();
  const [qaStatus, setQaStatus] = useState<LegacyPinProQaStatus | null>(null);
  const isDev = import.meta.env.DEV;

  const [previousOpen,setPreviousOpen]=useState(isOpen);
  if(previousOpen!==isOpen){setPreviousOpen(isOpen);if(isOpen&&isDev)setQaStatus(getLegacyPinProQaStatus());}

  useDialogFocus(onClose, isOpen);
  if (!isOpen) return null;

  const runQaAction = (action: () => void) => {
    action();
    refreshLegacyPinProNotice();
    setQaStatus(getLegacyPinProQaStatus());
  };

  return (
    <div style={overlayStyle} onClick={onClose}>
      <div className="kw-dialog" role="dialog" aria-modal="true" aria-label="Settings" style={{ ...modalStyle, width: isDev ? '440px' : undefined }} onClick={e => e.stopPropagation()}>
        <div style={headerStyle}>
          <h2 style={{ margin: 0, fontSize: '1.2rem' }}>Settings</h2>
          <button onClick={onClose} style={closeBtnStyle} aria-label="Close" title="Close"><X size={20} aria-hidden /></button>
        </div>
        
        <div style={contentStyle}>
          <p style={{color:'var(--text-secondary)',marginBottom:16}}>Appearance controls are in the editor’s View tab.</p>

          {children}
          {isDev && (
            <div style={settingGroupStyle}>
              <h3 style={{ ...settingTitleStyle, display: 'flex', alignItems: 'center', gap: '6px' }}>
                <FlaskConical size={14} /> Dev QA — Legacy Pro banner
              </h3>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', lineHeight: 1.5, margin: '0 0 12px' }}>
                Inject retired local Pro state to test the one-time migration banner. Not included in production builds.
              </p>
              {isCloudAccount && (
                <p style={{ color: 'var(--accent-error)', fontSize: '0.85rem', marginBottom: '12px' }}>
                  Sign out of your cloud account first — the banner only shows for guest/PIN users.
                </p>
              )}
              {qaStatus && (
                <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginBottom: '12px' }}>
                  Banner dismissed: {qaStatus.bannerDismissed ? 'yes' : 'no'} · Legacy flags: {qaStatus.hasLegacyFlags ? 'yes' : 'no'}
                </p>
              )}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <button
                  type="button"
                  style={actionBtnStyle}
                  disabled={isCloudAccount}
                  onClick={() => runQaAction(simulateLegacyPinProTrial)}
                >
                  Simulate active local trial
                </button>
                <button
                  type="button"
                  style={actionBtnStyle}
                  disabled={isCloudAccount}
                  onClick={() => runQaAction(simulateLegacyPinProPlan)}
                >
                  Simulate retired local Pro plan
                </button>
                <button
                  type="button"
                  style={{ ...actionBtnStyle, color: 'var(--text-secondary)' }}
                  onClick={() => runQaAction(resetLegacyPinProQaState)}
                >
                  Reset legacy QA state
                </button>
              </div>
            </div>
          )}
          
          <div style={settingGroupStyle}>
            <h3 style={settingTitleStyle}>About</h3>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
              KaiWriter Version {appVersion}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.56 2.98-2.26 5.5-4.82 7.18l7.73 6c4.51-4.16 7.13-10.28 7.13-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

function GoogleSignInButton({ disabled, onClick }: { disabled?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      style={{
        width: '100%',
        marginBottom: '10px',
        padding: '10px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '10px',
        background: '#fff',
        color: '#1f1f1f',
        fontWeight: 600,
        border: '1px solid var(--border-color)',
        borderRadius: 'var(--radius-sm)',
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.7 : 1,
      }}
    >
      <GoogleIcon />
      Continue with Google
    </button>
  );
}

function LocalWorkspacePicker() {
  const [scopes, setScopes] = useState([preferredLocalWorkspace()]);
  const [error, setError] = useState('');
  useEffect(() => { void localWorkspaces().then(setScopes).catch(() => setError('Could not list other workspaces. Your current workspace is still available.')); }, []);
  return <div><p>Documents and appointments are stored on this device. Cloud sign-in, syncing, billing and online AI are paused. Use Download backup regularly.</p>
    <label>Local workspace <select aria-label="Local workspace" value={preferredLocalWorkspace()} onChange={e => {
      try { localStorage.setItem(LOCAL_WORKSPACE_KEY, e.target.value); window.location.reload(); }
      catch { setError('Workspace switching needs browser storage access.'); }
    }}>{scopes.map((scope, index) => <option key={scope} value={scope}>{scope === 'guest' ? 'Personal documents' : `${scope.startsWith('cloud:') ? 'Previously signed-in documents' : 'PIN documents'} (${index + 1})`}</option>)}</select></label>
    <p>Previously downloaded account documents stay available here. Documents stored only in the cloud are not downloaded in this edition.</p>{error && <p role="alert">{error}</p>}</div>;
}

export function ProfileModal({ isOpen, onClose, defaultView = 'main' }: ModalProps & { defaultView?: 'main' | 'signin' }) {
  const {
    user, createPin, unlockWithPin, signOut, isPro, isTrialing, trialDaysRemaining, startProTrial,
    isSupabaseEnabled, accessToken, authError, clearAuthError, hasPinSetup, isCloudAccount,
    signInWithEmail, verifyEmailOtp, signInWithGoogle,
  } = useAuth();
  const [view, setView] = useState<'main' | 'signin' | 'pin-create' | 'pin-unlock'>(defaultView === 'signin' ? 'signin' : 'main');
  const [displayName, setDisplayName] = useState('');
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [email, setEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [billingLoading, setBillingLoading] = useState(false);
  const [billingError, setBillingError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const [previous,setPrevious]=useState({isOpen,defaultView});
  if(previous.isOpen!==isOpen||previous.defaultView!==defaultView){
    setPrevious({isOpen,defaultView});setView(isOpen&&defaultView==='signin'?'signin':'main');
    if(!isOpen){setPin('');setConfirmPin('');setOtpCode('');setOtpSent(false);setBillingError(null);setInfoMessage(null);}
  }


  useDialogFocus(onClose, isOpen);
  if (!isOpen) return null;

  const handleCreatePin = async () => {
    if (!displayName.trim()) return;
    if (pin.length < 4 || pin !== confirmPin) return;
    setSubmitting(true);
    clearAuthError();
    try {
      await createPin(pin, displayName.trim());
      setPin('');
      setConfirmPin('');
      setView('main');
    } catch {
      // authError set in provider
    } finally {
      setSubmitting(false);
    }
  };

  const handleUnlock = async () => {
    if (pin.length < 4) return;
    setSubmitting(true);
    clearAuthError();
    try {
      await unlockWithPin(pin);
      setPin('');
      setView('main');
    } catch {
      // authError set in provider
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendMagicLink = async () => {
    if (!email.trim()) return;
    setSubmitting(true);
    setBillingError(null);
    setInfoMessage(null);
    clearAuthError();
    try {
      await signInWithEmail(email.trim());
      setOtpSent(true);
      setInfoMessage('Check your email for a sign-in link or 6-digit code.');
    } catch (err) {
      setBillingError(err instanceof Error ? err.message : 'Could not send sign-in email');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (!email.trim() || otpCode.trim().length < 6) return;
    setSubmitting(true);
    setBillingError(null);
    clearAuthError();
    try {
      await verifyEmailOtp(email.trim(), otpCode.trim());
      setView('main');
      onClose();
    } catch (err) {
      setBillingError(err instanceof Error ? err.message : 'Invalid code');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setSubmitting(true);
    setBillingError(null);
    clearAuthError();
    try {
      await signInWithGoogle();
    } catch (err) {
      setBillingError(err instanceof Error ? err.message : 'Google sign-in failed');
      setSubmitting(false);
    }
  };

  const pinInputProps = {
    inputMode: 'numeric' as const,
    pattern: '[0-9]*',
    maxLength: 6,
    autoComplete: 'off' as const,
  };

  const accountLabel = isCloudAccount
    ? user?.email || 'Cloud account'
    : user?.accountType === 'pin'
      ? 'PIN profile on this device'
      : 'Guest';

  return (
    <div style={overlayStyle} onClick={onClose}>
      <div className="kw-dialog" role="dialog" aria-modal="true" aria-label="Account" style={{ ...modalStyle, width: '420px' }} onClick={e => e.stopPropagation()}>
        <div style={headerStyle}>
          <h2 style={{ margin: 0, fontSize: '1.2rem' }}>Account</h2>
          <button type="button" onClick={onClose} style={closeBtnStyle} aria-label="Close" title="Close"><X size={20} aria-hidden /></button>
        </div>

        <div style={contentStyle}>
          {LOCAL_ONLY && (view === 'main' || view === 'signin') ? <><LocalWorkspacePicker />{hasPinSetup ? <button type="button" style={actionBtnStyle} onClick={() => setView('pin-unlock')}>Unlock PIN workspace</button> : <button type="button" style={actionBtnStyle} onClick={() => setView('pin-create')}>Set up a separate PIN workspace</button>}</> : view === 'signin' ? (
            <>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: '16px', lineHeight: 1.5 }}>
                Sign in for cloud sync, Pro trials, and billing. Your documents merge into this account automatically.
              </p>
              {isSupabaseEnabled && (
                <>
                  <GoogleSignInButton disabled={submitting} onClick={() => void handleGoogleSignIn()} />
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', margin: '16px 0', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                    <span style={{ flex: 1, height: 1, background: 'var(--border-color)' }} />
                    <span>or use email</span>
                    <span style={{ flex: 1, height: 1, background: 'var(--border-color)' }} />
                  </div>
                </>
              )}
              <input
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                style={{ ...inputStyle, marginBottom: '12px' }}
                autoComplete="email"
              />
              {otpSent && (
                <input
                  type="text"
                  placeholder="6-digit code from email"
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  style={{ ...inputStyle, marginBottom: '12px' }}
                  inputMode="numeric"
                />
              )}
              {infoMessage && <p style={{ color: 'var(--accent-success)', fontSize: '0.85rem', marginBottom: '12px' }}>{infoMessage}</p>}
              {(authError || billingError) && (
                <p style={{ color: 'var(--accent-error)', fontSize: '0.85rem', marginBottom: '12px' }}>{authError || billingError}</p>
              )}
              {!otpSent ? (
                <button
                  type="button"
                  disabled={submitting || !email.trim()}
                  style={{ ...primaryBtnStyle, width: '100%', marginBottom: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                  onClick={() => void handleSendMagicLink()}
                >
                  <Mail size={16} /> {submitting ? 'Sending…' : 'Send sign-in link'}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={submitting || otpCode.length < 6}
                  style={{ ...primaryBtnStyle, width: '100%', marginBottom: '10px' }}
                  onClick={() => void handleVerifyOtp()}
                >
                  {submitting ? 'Verifying…' : 'Verify code'}
                </button>
              )}
              <button type="button" style={{ ...actionBtnStyle, width: '100%' }} onClick={() => setView('main')}>
                Back
              </button>
            </>
          ) : view === 'pin-create' ? (
            <>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: '16px', lineHeight: 1.5 }}>
                Optional: create a separate PIN workspace on this device. Existing personal documents stay in their current workspace. A PIN does not encrypt documents.
              </p>
              <input
                type="text"
                placeholder="Your name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                style={{ ...inputStyle, marginBottom: '12px' }}
              />
              <input
                type="password"
                placeholder="Create PIN (4–6 digits)"
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                style={{ ...inputStyle, marginBottom: '12px' }}
                {...pinInputProps}
              />
              <input
                type="password"
                placeholder="Confirm PIN"
                value={confirmPin}
                onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                style={{ ...inputStyle, marginBottom: '12px' }}
                {...pinInputProps}
              />
              {pin && confirmPin && pin !== confirmPin && (
                <p style={{ color: 'var(--accent-error)', fontSize: '0.85rem', marginBottom: '12px' }}>PINs do not match.</p>
              )}
              {authError && <p style={{ color: 'var(--accent-error)', fontSize: '0.85rem', marginBottom: '12px' }}>{authError}</p>}
              <button
                type="button"
                disabled={submitting || !displayName.trim() || pin.length < 4 || pin !== confirmPin}
                style={{ ...primaryBtnStyle, width: '100%', marginBottom: '10px' }}
                onClick={() => void handleCreatePin()}
              >
                {submitting ? 'Please wait…' : 'Create PIN'}
              </button>
              <button type="button" style={{ ...actionBtnStyle, width: '100%' }} onClick={() => setView('main')}>
                Back
              </button>
            </>
          ) : view === 'pin-unlock' ? (
            <>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: '16px', lineHeight: 1.5 }}>
                Enter your PIN to restore your profile on this device, or continue as a guest.
              </p>
              <input
                type="password"
                placeholder="Enter PIN"
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                style={{ ...inputStyle, marginBottom: '12px' }}
                {...pinInputProps}
                onKeyDown={(e) => { if (e.key === 'Enter') void handleUnlock(); }}
              />
              {authError && <p style={{ color: 'var(--accent-error)', fontSize: '0.85rem', marginBottom: '12px' }}>{authError}</p>}
              <button
                type="button"
                disabled={submitting || pin.length < 4}
                style={{ ...primaryBtnStyle, width: '100%', marginBottom: '10px' }}
                onClick={() => void handleUnlock()}
              >
                {submitting ? 'Please wait…' : 'Unlock'}
              </button>
              <button type="button" style={{ ...actionBtnStyle, width: '100%' }} onClick={() => { clearAuthError(); setView('main'); }}>
                Continue as guest
              </button>
            </>
          ) : user ? (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '24px' }}>
                <div style={{ width: '64px', height: '64px', borderRadius: '50%', backgroundColor: 'var(--bg-hover)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {isCloudAccount ? <Cloud size={28} color="var(--text-secondary)" /> : <User size={32} color="var(--text-secondary)" />}
                </div>
                <div>
                  <div style={{ fontWeight: '600', fontSize: '1.1rem' }}>{user.displayName}</div>
                  <div style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>{accountLabel}</div>
                  <div style={{ color: isPro ? 'var(--accent-success)' : 'var(--text-muted)', fontSize: '0.85rem', marginTop: '4px' }}>
                    {isPro ? (isTrialing ? `Pro trial · ${trialDaysRemaining} day${trialDaysRemaining === 1 ? '' : 's'} left` : 'Personal edition · writing and exports included') : 'Free Plan'}
                    {isCloudAccount && accessToken && ' • Cloud sync on'}
                  </div>
                </div>
              </div>
              {!isPro && isCloudAccount && (
                <button
                  type="button"
                  style={{ ...primaryBtnStyle, marginBottom: '12px', width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                  onClick={() => {
                    void startProTrial().catch((err) => setBillingError(err instanceof Error ? err.message : 'Could not start trial'));
                  }}
                >
                  <Sparkles size={16} /> Start 14-day Pro trial
                </button>
              )}
              {!isPro && !isCloudAccount && isSupabaseEnabled && (
                <>
                  <GoogleSignInButton disabled={submitting} onClick={() => void handleGoogleSignIn()} />
                  <button
                    type="button"
                    style={{ ...actionBtnStyle, marginBottom: '12px', width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                    onClick={() => setView('signin')}
                  >
                    <Mail size={16} /> Sign in with email
                  </button>
                </>
              )}
              {isPro && isCloudAccount && accessToken && (
                <button
                  type="button"
                  disabled={billingLoading}
                  style={{ ...actionBtnStyle, marginBottom: '12px', width: '100%' }}
                  onClick={() => {
                    setBillingError(null);
                    setBillingLoading(true);
                    void openBillingPortal(accessToken)
                      .catch((err) => setBillingError(err instanceof Error ? err.message : 'Could not open billing portal'))
                      .finally(() => setBillingLoading(false));
                  }}
                >
                  {billingLoading ? 'Opening…' : 'Manage billing & subscription'}
                </button>
              )}
              {billingError && <p style={{ color: 'var(--accent-error)', fontSize: '0.85rem', marginBottom: '12px' }}>{billingError}</p>}
              {!hasPinSetup && (
                <button type="button" style={{ ...actionBtnStyle, marginBottom: '12px', width: '100%' }} onClick={() => setView('pin-create')}>
                  Set device PIN (optional)
                </button>
              )}
              <button type="button" style={actionBtnStyle} onClick={() => { void signOut(); onClose(); }}>
                {isCloudAccount ? 'Sign out' : 'Clear profile'}
              </button>
            </>
          ) : (
            <>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: '16px', lineHeight: 1.5 }}>
                You&apos;re using KaiWriter as a guest. Documents stay on this device. Sign in when you want cloud sync or Pro.
              </p>
              {isSupabaseEnabled && (
                <>
                  <GoogleSignInButton disabled={submitting} onClick={() => void handleGoogleSignIn()} />
                  <button
                    type="button"
                    style={{ ...actionBtnStyle, width: '100%', marginBottom: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                    onClick={() => setView('signin')}
                  >
                    <Mail size={16} /> Sign in with email
                  </button>
                </>
              )}
              {hasPinSetup ? (
                <button type="button" style={{ ...actionBtnStyle, width: '100%', marginBottom: '10px' }} onClick={() => setView('pin-unlock')}>
                  Unlock with PIN
                </button>
              ) : (
                <button type="button" style={{ ...actionBtnStyle, width: '100%', marginBottom: '10px' }} onClick={() => setView('pin-create')}>
                  Set device PIN (optional)
                </button>
              )}
              <button type="button" style={{ ...actionBtnStyle, width: '100%' }} onClick={onClose}>
                Continue as guest
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function ProUpgradeModal({ isOpen, onClose, reason }: ModalProps & { reason?: string }) {
  const { accessToken, isCloudAccount, startProTrial, isSupabaseEnabled } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [needsSignIn, setNeedsSignIn] = useState(false);

  useDialogFocus(onClose, isOpen);
  if (!isOpen) return null;

  const handleStartTrial = async () => {
    setError(null);
    setLoading(true);
    setNeedsSignIn(false);
    try {
      await startProTrial();
      onClose();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not start trial';
      setError(message);
      if (message.toLowerCase().includes('sign in')) setNeedsSignIn(true);
    } finally {
      setLoading(false);
    }
  };

  const canUseStripe = Boolean(isSupabaseEnabled && accessToken && isCloudAccount);

  return (
    <div style={overlayStyle} onClick={onClose}>
      <div className="kw-dialog" role="dialog" aria-modal="true" aria-label="KaiWriter Pro" style={{ ...modalStyle, width: '440px' }} onClick={e => e.stopPropagation()}>
        <div style={headerStyle}>
          <h2 style={{ margin: 0, fontSize: '1.2rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Sparkles size={20} style={{ color: 'var(--accent-gold)' }} /> KaiWriter Pro
          </h2>
          <button type="button" onClick={onClose} style={closeBtnStyle} aria-label="Close" title="Close"><X size={20} aria-hidden /></button>
        </div>
        <div style={contentStyle}>
          {reason && (
            <p style={{ fontSize: '0.9rem', color: 'var(--text-primary)', marginBottom: '12px', padding: '10px 12px', background: 'var(--bg-hover)', borderRadius: '8px' }}>
              {reason}
            </p>
          )}
          <p style={{ color: 'var(--text-secondary)', marginBottom: '16px' }}>
            Unlock flagship templates, unlimited documents, DOCX export, and cloud sync.
          </p>
          <p style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '8px' }}>
            Already free on your plan
          </p>
          <ul style={{ listStyle: 'none', padding: 0, margin: '0 0 16px 0' }}>
            {FREE_FEATURES.map((f) => (
              <li key={f} style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px', fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
                <Check size={14} style={{ color: 'var(--accent-success)', flexShrink: 0 }} /> {f}
              </li>
            ))}
          </ul>
          <p style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '8px' }}>
            Pro adds
          </p>
          <ul style={{ listStyle: 'none', padding: 0, margin: '0 0 20px 0' }}>
            {PRO_FEATURES.map((f) => (
              <li key={f} style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px', fontSize: '0.95rem' }}>
                <Check size={16} style={{ color: 'var(--accent-success)', flexShrink: 0 }} /> {f}
              </li>
            ))}
          </ul>
          <p style={{ fontSize: '0.85rem', color: 'var(--accent-success)', marginBottom: '16px', fontWeight: 500 }}>
            14-day free trial via Stripe — sign in with email required.
          </p>
          {error && <p style={{ color: 'var(--accent-error)', fontSize: '0.85rem', marginBottom: '12px' }}>{error}</p>}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <button type="button" disabled={loading} style={{ ...primaryBtnStyle, width: '100%' }} onClick={() => void handleStartTrial()}>
              {loading ? 'Starting…' : canUseStripe ? 'Start 14-day free trial' : 'Continue to sign in & trial'}
            </button>
            <button type="button" disabled={loading} style={{ ...actionBtnStyle, width: '100%' }} onClick={onClose}>
              Continue with Free
            </button>
          </div>
          {!canUseStripe && (
            <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '12px' }}>
              {needsSignIn || !isCloudAccount
                ? 'Open Account in the sidebar to sign in with email, then start your trial.'
                : 'Cloud checkout is not configured on this deployment yet.'}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

interface VersionHistoryModalProps extends ModalProps {
  documentId: string;
  documentName: string;
  isPro: boolean;
  currentContent: string;
  onRestore: (content: string) => void | Promise<void>;
  onRequestUpgrade: () => void;
}

export function VersionHistoryModal({
  isOpen,
  onClose,
  documentId,
  documentName,
  isPro,
  currentContent,
  onRestore,
  onRequestUpgrade,
}: VersionHistoryModalProps) {
  const [versions,setVersions]=useState<DocumentVersion[]>([]);
  const [loadedFor,setLoadedFor]=useState('');
  const loading=isOpen&&(isPro||LOCAL_ONLY)&&loadedFor!==documentId;
  const [saving,setSaving]=useState(false);
  const [historyError,setHistoryError]=useState('');
  useEffect(()=>{
    if(!isOpen||(!isPro&&!LOCAL_ONLY))return;
    let active=true;
    void listVersions(documentId).then(rows=>{if(active){setVersions(rows);setHistoryError('');}})
      .catch(e=>{if(active)setHistoryError(e instanceof Error?e.message:'Could not read versions.');})
      .finally(()=>{if(active)setLoadedFor(documentId);});
    return()=>{active=false;};
  },[isOpen,documentId,isPro]);
  useDialogFocus(onClose,isOpen);
  if(!isOpen)return null;
  const handleManualSnapshot=async()=>{
    if(saving)return;setSaving(true);setHistoryError('');
    try{await saveVersion(documentId,documentName,currentContent,'manual');setVersions(await listVersions(documentId));}
    catch(e){setHistoryError(e instanceof Error?e.message:'Could not save this version.');}
    finally{setSaving(false);}
  };
  const handleRestore=(version:DocumentVersion)=>{
    if(saving||!window.confirm(`Restore "${version.name}" from ${formatDateTime(new Date(version.createdAt))}? Current changes will be saved as a new version.`))return;
    setSaving(true);setHistoryError('');
    void (async()=>{
      try{await saveVersion(documentId,documentName,currentContent,'manual');await onRestore(version.content);onClose();}
      catch(e){setHistoryError(e instanceof Error?e.message:'Could not restore this version. Your current version was kept.');}
      finally{setSaving(false);}
    })();
  };

  return (
    <div style={overlayStyle} onClick={onClose}>
      <div className="kw-dialog" role="dialog" aria-modal="true" aria-label="Version History" style={{ ...modalStyle, width: '480px', maxHeight: '80vh', display: 'flex', flexDirection: 'column' }} onClick={(e) => e.stopPropagation()}>
        <div style={headerStyle}>
          <h2 style={{ margin: 0, fontSize: '1.2rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <History size={20} /> Version History
          </h2>
          <button type="button" onClick={onClose} style={closeBtnStyle} aria-label="Close" title="Close"><X size={20} aria-hidden /></button>
        </div>
        <div style={{ ...contentStyle, overflow: 'auto', flex: 1 }}>
          {!isPro&&!LOCAL_ONLY ? (
            <>
              <p style={{ color: 'var(--text-secondary)', marginBottom: '16px' }}>
                Version history is a Pro feature. Restore previous drafts and keep automatic snapshots every 5 minutes.
              </p>
              <button type="button" style={{ ...primaryBtnStyle, display: 'flex', alignItems: 'center', gap: '8px', justifyContent: 'center' }} onClick={onRequestUpgrade}>
                <Lock size={16} /> Upgrade to Pro
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={saving}
                style={{ ...actionBtnStyle, marginBottom: '16px', width: '100%' }}
                onClick={() => void handleManualSnapshot()}
              >
                {saving ? 'Saving…' : 'Save current version'}
              </button>
              {historyError&&<p role="alert" style={{marginBottom:16,color:'var(--accent-error)'}}>{historyError}</p>}
              {loading && <p style={{ color: 'var(--text-secondary)' }}>Loading versions…</p>}
              {!loading && versions.length === 0 && (
                <p style={{ color: 'var(--text-secondary)' }}>No versions yet. Auto-snapshots save every 5 minutes while you edit.</p>
              )}
              <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                {versions.map((v) => (
                  <li
                    key={v.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '12px 0',
                      borderBottom: '1px solid var(--border-color)',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 500 }}>{v.name}</div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                        {formatDateTime(new Date(v.createdAt))} · {v.source === 'manual' ? 'Manual' : 'Auto'}
                      </div>
                    </div>
                    <button
                      type="button"
                      style={{ ...actionBtnStyle, padding: '6px 12px', display: 'flex', alignItems: 'center', gap: '6px' }}
                      disabled={saving}
                      onClick={() => handleRestore(v)}
                    >
                      <RotateCcw size={14} /> Restore
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

interface BrandSettingsModalProps extends ModalProps {
  branding: DocumentBranding;
  isPro: boolean;
  onSave: (branding: DocumentBranding) => void;
  onRequestUpgrade: () => void;
}

export function BrandSettingsModal({
  isOpen,
  onClose,
  branding,
  isPro,
  onSave,
  onRequestUpgrade,
}: BrandSettingsModalProps) {
  const [companyName, setCompanyName] = useState(branding.companyName ?? '');
  const [headerText, setHeaderText] = useState(branding.headerText ?? '');
  const [primaryColor, setPrimaryColor] = useState(branding.primaryColor ?? DEFAULT_BRAND_COLOR);
  const [logoDataUrl, setLogoDataUrl] = useState(branding.logoDataUrl ?? '');
  const [logoIncludesName, setLogoIncludesName] = useState(Boolean(branding.logoIncludesName));
  const [profiles, setProfiles] = useState<BrandProfile[] | null>(null);
  const [profileNote, setProfileNote] = useState('');
  useEffect(() => {
    if (!isOpen) return;
    let live = true;
    import('../../lib/brand/brandStore').then((m) => m.listBrandProfiles()).then((list) => { if (live) setProfiles(list); }).catch(() => { if (live) setProfiles([]); });
    return () => { live = false; };
  }, [isOpen]);
  const fillFromProfile = async (id: string) => {
    const p = profiles?.find((x) => x.id === id);
    if (!p) return;
    setProfileNote(`Reading ${p.name}…`);
    const found = await import('../../lib/brand/documentLogo').then((m) => m.profileDocumentLogo(p)).catch(() => null);
    const logo = found?.url ?? null;
    const b = documentBrandingFromProfile(p, logo ?? undefined, found?.includesName);
    setLogoIncludesName(Boolean(b.logoIncludesName));
    setCompanyName(b.companyName ?? ''); setHeaderText(b.headerText ?? '');
    if (b.primaryColor) setPrimaryColor(b.primaryColor);
    setLogoDataUrl(b.logoDataUrl ?? '');
    const missing = [!b.companyName && 'company name', !b.headerText && 'contact details', !b.primaryColor && 'colour', !logo && 'logo'].filter(Boolean);
    setProfileNote(`Filled in from ${p.name}.${missing.length ? ` The profile has no ${missing.join(', ')}, so ${missing.length === 1 ? 'it was' : 'they were'} left empty.` : ''} Press Save branding to use it.`);
  };

  const [previous,setPrevious]=useState({isOpen,branding});
  if(previous.isOpen!==isOpen||previous.branding!==branding){
    setPrevious({isOpen,branding});
    if(isOpen){setCompanyName(branding.companyName??'');setHeaderText(branding.headerText??'');setPrimaryColor(branding.primaryColor??DEFAULT_BRAND_COLOR);setLogoDataUrl(branding.logoDataUrl??'');}
  }


  useDialogFocus(onClose, isOpen);
  if (!isOpen) return null;

  const handleLogoUpload = (file: File | null) => {
    if (!file) return;
    if (file.size > 512_000) {
      window.alert('Logo must be under 512 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => { setLogoDataUrl(String(reader.result)); setLogoIncludesName(false); };
    reader.readAsDataURL(file);
  };

  const handleSave = () => {
    onSave({
      companyName: companyName.trim() || undefined,
      headerText: headerText.trim() || undefined,
      primaryColor: primaryColor || DEFAULT_BRAND_COLOR,
      logoDataUrl: logoDataUrl || undefined,
      ...(logoDataUrl && logoIncludesName ? { logoIncludesName: true } : {}),
    });
    onClose();
  };

  return (
    <div style={overlayStyle} onClick={onClose}>
      <div className="kw-dialog" role="dialog" aria-modal="true" aria-label="Document branding" style={{ ...modalStyle, width: '440px' }} onClick={(e) => e.stopPropagation()}>
        <div style={headerStyle}>
          <h2 style={{ margin: 0, fontSize: '1.2rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Palette size={20} /> Document Branding
          </h2>
          <button type="button" onClick={onClose} style={closeBtnStyle} aria-label="Close" title="Close"><X size={20} aria-hidden /></button>
        </div>
        <div style={contentStyle}>
          {!isPro&&!LOCAL_ONLY ? (
            <>
              <p style={{ color: 'var(--text-secondary)', marginBottom: '16px' }}>
                Add your logo, company name, and brand colors to exports. Branding appears in DOCX headers and footers.
              </p>
              <button type="button" style={{ ...primaryBtnStyle, display: 'flex', alignItems: 'center', gap: '8px', justifyContent: 'center' }} onClick={onRequestUpgrade}>
                <Lock size={16} /> Upgrade to Pro
              </button>
            </>
          ) : (
            <>
              {profiles && profiles.length > 0 && (
                <>
                  <label htmlFor="kw-branding-profile" style={{ display: 'block', fontSize: '0.85rem', marginBottom: '6px' }}>Use a brand profile</label>
                  <select id="kw-branding-profile" defaultValue="" onChange={(e) => { if (e.target.value) void fillFromProfile(e.target.value); }} style={{ ...inputStyle, marginBottom: '6px' }}>
                    <option value="">Choose from Brand Studio…</option>
                    {profiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                  <p role="status" style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: '0 0 12px' }}>{profileNote || 'Fills in the name, contact line, colour and logo. You can still change them.'}</p>
                </>
              )}
              <label style={{ display: 'block', fontSize: '0.85rem', marginBottom: '6px' }}>Company name</label>
              <input type="text" value={companyName} onChange={(e) => setCompanyName(e.target.value)} style={{ ...inputStyle, marginBottom: '12px' }} placeholder="Acme Corp" />

              <label style={{ display: 'block', fontSize: '0.85rem', marginBottom: '6px' }}>Footer tagline</label>
              <input type="text" value={headerText} onChange={(e) => setHeaderText(e.target.value)} style={{ ...inputStyle, marginBottom: '12px' }} placeholder="Confidential · acme.com" />

              <label style={{ display: 'block', fontSize: '0.85rem', marginBottom: '6px' }}>Brand color</label>
              <input type="color" value={primaryColor} onChange={(e) => setPrimaryColor(e.target.value)} style={{ width: '100%', height: '36px', marginBottom: '12px', border: 'none', background: 'transparent' }} />

              <label style={{ display: 'block', fontSize: '0.85rem', marginBottom: '6px' }}>Logo (PNG/JPG, max 512 KB)</label>
              <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => handleLogoUpload(e.target.files?.[0] ?? null)} style={{ marginBottom: '12px', fontSize: '0.85rem' }} />
              {logoDataUrl && (
                <div style={{ marginBottom: '12px' }}>
                  <img src={logoDataUrl} alt="Logo preview" style={{ maxHeight: '48px', maxWidth: '160px' }} />
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', marginTop: '6px' }}>
                    <input type="checkbox" checked={logoIncludesName} onChange={(e) => setLogoIncludesName(e.target.checked)} />
                    The logo already shows the company name (don't print it twice)
                  </label>
                  <button type="button" onClick={() => { setLogoDataUrl(''); setLogoIncludesName(false); }} style={{ display: 'block', marginTop: '6px', fontSize: '0.8rem', background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}>Remove logo</button>
                </div>
              )}

              <button type="button" style={{ ...primaryBtnStyle, width: '100%' }} onClick={handleSave}>
                Save branding
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

const overlayStyle: React.CSSProperties = {
  position: 'fixed',
  top: 0, left: 0, right: 0, bottom: 0,
  backgroundColor: 'rgba(0, 0, 0, 0.5)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 1000,
  backdropFilter: 'blur(2px)'
};

const modalStyle: React.CSSProperties = {
  backgroundColor: 'var(--bg-surface)',
  borderRadius: 'var(--radius-lg)',
  width: '400px',
  maxWidth: '90vw',
  boxShadow: 'var(--shadow-dropdown)',
  border: '1px solid var(--border-color)',
  display: 'flex',
  flexDirection: 'column'
};

const headerStyle: React.CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  padding: '16px 24px',
  borderBottom: '1px solid var(--border-color)'
};

const closeBtnStyle: React.CSSProperties = {
  background: 'none',
  border: 'none',
  cursor: 'pointer',
  color: 'var(--text-secondary)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: '4px',
  borderRadius: '4px'
};

const contentStyle: React.CSSProperties = {
  padding: '24px'
};

const settingGroupStyle: React.CSSProperties = {
  marginBottom: '24px'
};

const settingTitleStyle: React.CSSProperties = {
  margin: '0 0 12px 0',
  fontSize: '0.9rem',
  color: 'var(--text-secondary)',
  textTransform: 'uppercase',
  letterSpacing: '0.05em'
};

const actionBtnStyle: React.CSSProperties = {
  width: '100%',
  padding: '10px',
  backgroundColor: 'var(--bg-hover)',
  border: '1px solid var(--border-color)',
  borderRadius: 'var(--radius-sm)',
  color: 'var(--text-primary)',
  cursor: 'pointer',
  fontWeight: '500'
};

const primaryBtnStyle: React.CSSProperties = {
  ...actionBtnStyle,
  background: 'var(--brand-gradient)',
  border: 'none',
  color: 'white',
  fontWeight: '600',
  boxShadow: '0 4px 12px rgb(107 63 160 / 0.3)',
};

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '10px 12px',
  borderRadius: '4px',
  border: '1px solid var(--border-color)',
  background: 'var(--bg-hover)',
  color: 'var(--text-primary)',
  fontSize: '0.95rem',
};

export {SignatureModal} from './SignatureModal';
