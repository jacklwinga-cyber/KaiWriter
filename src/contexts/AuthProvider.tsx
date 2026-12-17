import { LOCAL_ONLY, LOCAL_WORKSPACE_KEY, preferredLocalWorkspace } from '../lib/deploymentMode';
import {withTimeout} from '../lib/withTimeout';
import { useCallback, useEffect, useMemo, useState, useRef } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { getSupabase, isSupabaseConfigured } from '../lib/supabase';
import { getStorageOwner, setStorageOwner } from '../lib/idb';
import { activeTravel, clearPendingTravelErase, pendingTravelErase, TRAVEL_CHANGE_EVENT, type TravelSession } from '../lib/travelSession';
// Cloud sync loads only for signed-in cloud accounts.
const cloudSync = () => import('../lib/cloudSync');
import { setCloudSyncUserId } from '../lib/documentStore';
import {
  dismissLegacyPinProBanner,
  getLegacyPinProNotice,
  normalizeLegacyPinStorage,
  type LegacyPinProNotice,
} from '../lib/legacyPinPro';
import { authCallbackUrl } from '../lib/site';
import {
  createPin as createPinRecord,
  hasPinSetup,
  loadPinProfile,
  profileToAuthUser,
  unlockWithPin,
} from '../lib/pinAuth';
import { startProCheckout } from '../lib/stripe';

export type AuthAccountType = 'guest' | 'pin' | 'cloud' | 'local';

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  plan: 'free' | 'pro' | 'teams';
  accountType: AuthAccountType;
  subscriptionStatus?: string;
}

export interface AuthContextValue {
  user: AuthUser | null;
  isGuest: boolean;
  isCloudAccount: boolean;
  isLoading: boolean;
  isSupabaseEnabled: boolean;
  hasPinSetup: boolean;
  accessToken: string | null;
  legacyPinProNotice: LegacyPinProNotice | null;
  createPin: (pin: string, displayName: string) => Promise<void>;
  unlockWithPin: (pin: string) => Promise<void>;
  signInWithEmail: (email: string) => Promise<void>;
  verifyEmailOtp: (email: string, token: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  refreshPlan: () => Promise<void>;
  startProTrial: () => Promise<void>;
  dismissLegacyPinProNotice: () => void;
  refreshLegacyPinProNotice: () => void;
  isPro: boolean;
  isTrialing: boolean;
  trialDaysRemaining: number | null;
  authError: string | null;
  clearAuthError: () => void;
}

import {AuthContext} from './AuthContextState';

const SESSION_KEY = 'kaiwriter-auth-session';

function loadSessionUser(): AuthUser | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthUser;
    if (!parsed.accountType) {
      return { ...parsed, accountType: 'pin', plan: 'free' };
    }
    return parsed;
  } catch {
    return null;
  }
}

function saveSessionUser(user: AuthUser | null) {
  if (user) sessionStorage.setItem(SESSION_KEY, JSON.stringify(user));
  else sessionStorage.removeItem(SESSION_KEY);
}

function planFromAppMetadata(user: User): 'free' | 'pro' | 'teams' | null {
  const plan = user.app_metadata?.kaiwriter_plan;
  if (plan === 'pro' || plan === 'teams' || plan === 'free') return plan;
  return null;
}

function trialDaysFromPeriodEnd(periodEnd: number | null, status: string): number | null {
  if (status !== 'trialing' || !periodEnd) return null;
  const ms = periodEnd - Date.now();
  if (ms <= 0) return null;
  return Math.ceil(ms / (24 * 60 * 60 * 1000));
}

function displayNameFromSupabaseUser(user: User): string {
  return (
    (user.user_metadata?.full_name as string | undefined) ||
    (user.user_metadata?.name as string | undefined) ||
    (user.user_metadata?.display_name as string | undefined) ||
    user.email?.split('@')[0] ||
    'User'
  );
}

function mapSupabaseUser(user:User):AuthUser {
 return {id:user.id,email:user.email??'',displayName:displayNameFromSupabaseUser(user),plan:planFromAppMetadata(user)??'free',accountType:'cloud',subscriptionStatus:'inactive'};
}

function readOAuthErrorFromUrl(): string | null {
  const search = new URLSearchParams(window.location.search);
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const raw =
    search.get('error_description') ||
    hash.get('error_description') ||
    search.get('error') ||
    hash.get('error');
  if (!raw) return null;
  try {
    return decodeURIComponent(raw.replace(/\+/g, ' '));
  } catch {
    return raw;
  }
}

function clearAuthParamsFromUrl() {
  const path = window.location.pathname;
  const params = new URLSearchParams(window.location.search);
  params.delete('error');
  params.delete('error_description');
  params.delete('code');
  const qs = params.toString();
  window.history.replaceState({}, '', `${path}${qs ? `?${qs}` : ''}${window.location.hash.includes('access_token') ? '' : ''}`);
  if (window.location.hash.includes('access_token') || window.location.hash.includes('error')) {
    window.history.replaceState({}, '', `${path}${qs ? `?${qs}` : ''}`);
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const transition = useRef(0);
  const [storageOwner, setOwner] = useState('guest');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(readOAuthErrorFromUrl);
  const [pinSetup, setPinSetup] = useState(hasPinSetup);
  const [subscriptionPeriodEnd, setSubscriptionPeriodEnd] = useState<number | null>(null);
  const [legacyPinProNotice, setLegacyPinProNotice] = useState<LegacyPinProNotice | null>(null);
  const isSupabaseEnabled = !LOCAL_ONLY && isSupabaseConfigured();

  const refreshLegacyNotice = useCallback((cloudAccount: boolean) => {
    setLegacyPinProNotice(getLegacyPinProNotice(cloudAccount));
  }, []);

  const applyPinUser = useCallback((next: AuthUser | null) => {
    transition.current++;
    const scope = next ? `pin:${next.id}` : 'guest';
    setStorageOwner(scope); setOwner(scope);
    try { localStorage.setItem(LOCAL_WORKSPACE_KEY, scope); } catch { /* optional preference */ }
    setUser(next);
    saveSessionUser(next);
    setCloudSyncUserId(null);
    setAccessToken(null);
    setSubscriptionPeriodEnd(null);
    refreshLegacyNotice(false);
  }, [refreshLegacyNotice]);

  const applyCloudUser = useCallback(async (sbUser: User, session: Session | null) => {
    dismissLegacyPinProBanner();
    normalizeLegacyPinStorage();
    setLegacyPinProNotice(null);

    const ticket = ++transition.current;
    const mapped = mapSupabaseUser(sbUser);
    const scope = `cloud:${mapped.id}`;
    setStorageOwner(scope); setOwner(scope);
    setUser(mapped);saveSessionUser(mapped);setCloudSyncUserId(mapped.id);
    setAccessToken(session?.access_token ?? null);
    // Optional service requests run after the auth callback releases its session lock.
    setTimeout(()=>{
      if(ticket!==transition.current)return;
      // One import for both requests: concurrent imports of the same module are needless work,
      // and Vitest serves the real module to the second of two concurrent imports of a mocked one.
      const sync=cloudSync();
      void withTimeout(sync.then(m=>m.fetchSubscriptionDetails(mapped.id)),10_000,'Account details are temporarily unavailable.').then(details=>{
        if(ticket!==transition.current)return;
        setSubscriptionPeriodEnd(details.currentPeriodEnd);
        setUser({...mapped,plan:details.plan,subscriptionStatus:details.status});
      }).catch(()=>{});
      void withTimeout(sync.then(m=>m.mergeCloudIntoLocal(mapped.id)),15_000,'Cloud sync is taking longer than expected.').catch(error=>{
        if(ticket===transition.current)setAuthError(`Your local workspace is available. Cloud sync needs attention: ${error instanceof Error?error.message:'connection unavailable'}`);
      });
    },0);

  }, []);

  // Entering travel mode switches to its workspace in place; leaving it reloads the app.
  useEffect(() => {
    const onTravel = (e: Event) => {
      const next = (e as CustomEvent<TravelSession | null>).detail;
      // Opening a travel file already points storage at it; the screen still has to follow.
      if (next) { transition.current++; setStorageOwner(next.scope); setOwner(next.scope); setUser(null); setCloudSyncUserId(null); }
    };
    window.addEventListener(TRAVEL_CHANGE_EVENT, onTravel);
    return () => window.removeEventListener(TRAVEL_CHANGE_EVENT, onTravel);
  }, []);

  useEffect(() => {
    const oauthError = readOAuthErrorFromUrl();
    if (oauthError) {
      clearAuthParamsFromUrl();
    }
  }, []);

  useEffect(() => {
    const init = async () => {
      // A finished travel session is erased before any screen opens its storage.
      const erase = pendingTravelErase();
      if (erase) {
        await import('../lib/workspaceErase').then((m) => m.eraseWorkspaceData(erase)).catch(() => undefined);
        clearPendingTravelErase();
      }
      // A travel file opened in this tab keeps its own workspace until it is finished.
      const travel = activeTravel();
      if (travel) { setStorageOwner(travel.scope); setOwner(travel.scope); setCloudSyncUserId(null); setIsLoading(false); return; }
      if (LOCAL_ONLY) {
        const scope = preferredLocalWorkspace();
        setStorageOwner(scope); setOwner(scope); setCloudSyncUserId(null);
        try { localStorage.setItem(LOCAL_WORKSPACE_KEY, scope); } catch { /* optional preference */ }
        if (scope.startsWith('cloud:')) setUser({id: scope.slice(scope.indexOf(':') + 1), email: '', displayName: 'Local workspace', plan: 'free', accountType: 'local'});
        const cached = loadSessionUser();
        if ((scope === 'guest' || scope.startsWith('pin:')) && cached?.accountType === 'pin') {
          const profile = loadPinProfile();
          if (profile) applyPinUser(profileToAuthUser(profile));
        } else if (scope.startsWith('pin:')) {
          setStorageOwner('guest'); setOwner('guest');
          try { localStorage.setItem(LOCAL_WORKSPACE_KEY, 'guest'); } catch { /* optional preference */ }
        }
        setIsLoading(false);
        return;
      }
      if (isSupabaseEnabled) {
        const supabase = getSupabase();
        const { data: { session }, error } = await withTimeout(supabase.auth.getSession(),12_000,'Sign-in timed out. You can continue with local documents.');
        if (error) {
          setAuthError(error.message);
        }
        if (session?.user) {
          await applyCloudUser(session.user, session);
          setIsLoading(false);
          return;
        }
      }

      const sessionUser = loadSessionUser();
      if (sessionUser?.accountType === 'pin') {
        const profile = loadPinProfile();
        if (profile) {
          applyPinUser(profileToAuthUser(profile));
        }
      }

      refreshLegacyNotice(false);
      setIsLoading(false);
    };

    void init().catch(error => {
      const cached=loadSessionUser();
      if(cached?.accountType==='cloud'){
        const scope=`cloud:${cached.id}`;setStorageOwner(scope);setOwner(scope);setUser(cached);setCloudSyncUserId(null);
      }
      setAuthError(error instanceof Error?error.message:'Sign-in unavailable. Your local workspace remains available.');setIsLoading(false);
    });

    if (!isSupabaseEnabled) return;

    const supabase = getSupabase();
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (session?.user) {
        void applyCloudUser(session.user, session).catch(error=>setAuthError(error instanceof Error?error.message:'Sign-in unavailable.'));
      } else if (event === 'SIGNED_OUT') {
        applyPinUser(null);
      }
    });

    return () => subscription.unsubscribe();
  }, [isSupabaseEnabled, applyCloudUser, applyPinUser, refreshLegacyNotice]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('checkout') === 'success' && isSupabaseEnabled && accessToken) {
      void getSupabase().auth.refreshSession().then(({ data: { session } }) => {
        if (session?.user) void applyCloudUser(session.user, session).catch(error=>setAuthError(error instanceof Error?error.message:'Sign-in unavailable.'));
      });
      params.delete('checkout');
      const path = window.location.pathname === '/' ? '/app' : window.location.pathname;
      window.history.replaceState({}, '', `${path}${params.toString() ? `?${params}` : ''}`);
    }
    if (params.get('checkout') === 'cancel') {
      params.delete('checkout');
      window.history.replaceState({}, '', `${window.location.pathname}${params.toString() ? `?${params}` : ''}`);
    }
  }, [isSupabaseEnabled, applyCloudUser, accessToken]);

  const createPin = useCallback(async (pin: string, displayName: string) => {
    setAuthError(null);
    try {
      const authUser = await createPinRecord(pin, displayName);
      applyPinUser(authUser);
      setPinSetup(true);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not create PIN';
      setAuthError(message);
      throw err;
    }
  }, [applyPinUser]);

  const unlockPin = useCallback(async (pin: string) => {
    setAuthError(null);
    try {
      const authUser = await unlockWithPin(pin);
      applyPinUser(authUser);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Incorrect PIN';
      setAuthError(message);
      throw err;
    }
  }, [applyPinUser]);

  const signInWithEmail = useCallback(async (email: string) => {
    if (!isSupabaseEnabled) {
      throw new Error('Cloud sign-in is not configured yet.');
    }
    setAuthError(null);
    const supabase = getSupabase();
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: authCallbackUrl('/app') },
    });
    if (error) {
      setAuthError(error.message);
      throw error;
    }
  }, [isSupabaseEnabled]);

  const verifyEmailOtp = useCallback(async (email: string, token: string) => {
    if (!isSupabaseEnabled) {
      throw new Error('Cloud sign-in is not configured yet.');
    }
    setAuthError(null);
    const supabase = getSupabase();
    const { data, error } = await supabase.auth.verifyOtp({
      email: email.trim(),
      token: token.trim(),
      type: 'email',
    });
    if (error) {
      setAuthError(error.message);
      throw error;
    }
    if (data.session?.user) {
      await applyCloudUser(data.session.user, data.session);
    }
  }, [isSupabaseEnabled, applyCloudUser]);

  const signInWithGoogle = useCallback(async () => {
    if (!isSupabaseEnabled) {
      throw new Error('Cloud sign-in is not configured yet.');
    }
    setAuthError(null);
    const supabase = getSupabase();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: authCallbackUrl('/app'),
        queryParams: { prompt: 'select_account' },
      },
    });
    if (error) {
      setAuthError(error.message);
      throw error;
    }
  }, [isSupabaseEnabled]);

  const signOut = useCallback(async () => {
    if (isSupabaseEnabled) await getSupabase().auth.signOut();
    applyPinUser(null);
  }, [isSupabaseEnabled, applyPinUser]);

  const refreshPlan = useCallback(async () => {
    if (!user || user.accountType !== 'cloud' || !isSupabaseEnabled) return;
    const { data: { session } } = await getSupabase().auth.refreshSession();
    if (session?.user) await applyCloudUser(session.user, session);
  }, [user, isSupabaseEnabled, applyCloudUser]);

  const startProTrial = useCallback(async () => {
    if (!isSupabaseEnabled) {
      throw new Error('Sign in with Google or email to start a Pro trial. Cloud checkout is not configured on this deployment.');
    }
    if (!accessToken) {
      throw new Error('Sign in with Google or email first — Pro trials and cloud sync require a cloud account.');
    }
    await startProCheckout('monthly', accessToken);
  }, [isSupabaseEnabled, accessToken]);

  const dismissLegacyPinProNotice = useCallback(() => {
    dismissLegacyPinProBanner();
    setLegacyPinProNotice(null);
    if (user?.accountType === 'pin') {
      const profile = loadPinProfile();
      if (profile) applyPinUser(profileToAuthUser(profile));
    }
  }, [user, applyPinUser]);

  const refreshLegacyPinProNotice = useCallback(() => {
    setLegacyPinProNotice(getLegacyPinProNotice(user?.accountType === 'cloud'));
  }, [user?.accountType]);

  useEffect(() => {
    if (LOCAL_ONLY || user?.accountType !== 'cloud') return;
    const retry = () => { if (getStorageOwner() === `cloud:${user.id}`) void cloudSync().then(m=>m.flushSyncQueue(user.id)).catch(() => {}); };
    window.addEventListener('online', retry);
    const timer = window.setInterval(retry, 30_000);
    retry();
    return () => { clearInterval(timer); window.removeEventListener('online', retry); };
  }, [user?.id, user?.accountType]);

  const isTrialing = user?.accountType === 'cloud' && user.subscriptionStatus === 'trialing';
  const trialDaysRemaining = useMemo(() => {
    if (!isTrialing) return null;
    return trialDaysFromPeriodEnd(subscriptionPeriodEnd, user?.subscriptionStatus ?? '');
  }, [isTrialing, subscriptionPeriodEnd, user?.subscriptionStatus]);

  // Personal edition: basic writing, templates and exports never require checkout.
  const isPro = true;
  const isGuest = !user;
  const isCloudAccount = user?.accountType === 'cloud';

  const value = useMemo(
    () => ({
      user,
      isGuest,
      isCloudAccount,
      isLoading,
      isSupabaseEnabled,
      hasPinSetup: pinSetup,
      accessToken,
      legacyPinProNotice,
      createPin,
      unlockWithPin: unlockPin,
      signInWithEmail,
      verifyEmailOtp,
      signInWithGoogle,
      signOut,
      refreshPlan,
      startProTrial,
      dismissLegacyPinProNotice,
      refreshLegacyPinProNotice,
      isPro,
      isTrialing,
      trialDaysRemaining,
      authError,
      clearAuthError: () => setAuthError(null),
    }),
    [
      user, isGuest, isCloudAccount, isLoading, isSupabaseEnabled, pinSetup, accessToken,
      legacyPinProNotice, createPin, unlockPin, signInWithEmail, verifyEmailOtp, signInWithGoogle,
      signOut, refreshPlan, startProTrial, dismissLegacyPinProNotice, refreshLegacyPinProNotice, isPro, isTrialing,
      trialDaysRemaining, authError,
    ],
  );

  return <AuthContext.Provider value={value}>{isLoading ? <p role="status">Opening your workspace…</p> : <div key={storageOwner} style={{display: 'contents'}}>{children}</div>}</AuthContext.Provider>;
}

