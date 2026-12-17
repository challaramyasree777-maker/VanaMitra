import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { User as FirebaseUser } from 'firebase/auth';
import { doc, setDoc } from 'firebase/firestore';
import i18n from '../../i18n';
import { IS_DEMO_ENABLED } from '../config/demoGuard';
import type { DataSourceHealthRecord, LanguageCode, UserAccount } from '../../domain/types';
import { DEMO_COMPANIES, DEMO_USERS } from '../../domain/seedData';
import { detectBrowserLanguage, isCompanyVerifiedForUser, normalizeUserAccount } from '../../domain/modeState';
import { getDefaultRouteForMode, parseRoute, ParsedRoute } from '../../domain/routing';
import { sanitizeForDatabase } from '../../domain/validators';
import { db } from '../../services/firebaseClient';
import { clearDemoSandbox, readDemoSandboxKey, writeDemoSandboxKey } from '../../services/demoSandboxStore';
import { apiClient } from '../../services/apiClient';
import { useOnlineStatus } from '../../hooks/usePWA';
import type {
  AdminAuditLogItem,
  DemoUserKey,
  NotificationItem,
  SaveErrorState,
} from './AppContextTypes';

const LS_USER_KEY = 'vanamitra_user_v2';
const LS_LEGACY_USER_KEY = 'vanamitra_user_v1';
const LS_LANG_KEY = 'vanamitra_lang_v1';
const LS_PIN_KEY = 'vanamitra_pin_v1';
const LS_CONTRAST_KEY = 'vanamitra_contrast_v1';
const LS_LOWDATA_KEY = 'vanamitra_lowdata_v1';

export interface AuthSessionContextValue {
  user: UserAccount | null;
  setUser: React.Dispatch<React.SetStateAction<UserAccount | null>>;
  firebaseUser: FirebaseUser | null;
  setFirebaseUser: React.Dispatch<React.SetStateAction<FirebaseUser | null>>;
  isOnline: boolean;
  lastDataUpdatedAt: string;
  setLastDataUpdatedAt: React.Dispatch<React.SetStateAction<string>>;
  language: LanguageCode;
  setLanguageState: React.Dispatch<React.SetStateAction<LanguageCode>>;
  setLanguage: (lang: LanguageCode) => void;
  dialect: string;
  setDialect: (dialect: string) => void;
  highContrast: boolean;
  setHighContrast: (v: boolean) => void;
  lowDataMode: boolean;
  setLowDataMode: (v: boolean) => void;
  sharedPhonePin: string | null;
  pinLocked: boolean;
  setPinLocked: React.Dispatch<React.SetStateAction<boolean>>;
  setPinLock: (pin: string | null) => void;
  unlockPin: (pin: string) => boolean;
  lockScreenNow: () => void;
  currentPath: string;
  parsedRoute: ParsedRoute;
  navigate: (path: string, replace?: boolean) => void;
  modeSheetOpen: boolean;
  setModeSheetOpen: (open: boolean) => void;
  selectedParcelId: string;
  setSelectedParcelId: (id: string) => void;
  askMitraOpen: boolean;
  askMitraPrefill: string;
  openAskMitra: (prefill?: string) => void;
  closeAskMitra: () => void;
  fromFarmReturnBanner: boolean;
  setFromFarmReturnBanner: React.Dispatch<React.SetStateAction<boolean>>;
  dismissFromFarmBanner: () => void;
  saveError: SaveErrorState | null;
  setSaveError: React.Dispatch<React.SetStateAction<SaveErrorState | null>>;
  clearSaveError: () => void;
  toastMessage: string | null;
  showToast: (msg: string) => void;
  persistUserLocal: (acct: UserAccount | null) => void;
  persistDoc: (
    colName: string,
    docId: string,
    data: Record<string, unknown>,
    retryFn?: () => Promise<void>
  ) => Promise<boolean>;
  markChecklistStepDone: (stepId: string) => void;
  requestAccountDeletion: () => void;
  notifications: NotificationItem[];
  setNotifications: React.Dispatch<React.SetStateAction<NotificationItem[]>>;
  pushNotification: (item: Omit<NotificationItem, 'id' | 'createdAt' | 'read'> & { id?: string }) => void;
  markAllNotificationsRead: () => void;
  auditLogs: AdminAuditLogItem[];
  setAuditLogs: React.Dispatch<React.SetStateAction<AdminAuditLogItem[]>>;
  dataSources: DataSourceHealthRecord[];
  setDataSources: React.Dispatch<React.SetStateAction<DataSourceHealthRecord[]>>;
}

const AuthSessionContext = createContext<AuthSessionContextValue | null>(null);

export const AuthSessionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const isOnline = useOnlineStatus();

  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [user, setUser] = useState<UserAccount | null>(() => {
    try {
      if (IS_DEMO_ENABLED) {
        const params = new URLSearchParams(window.location.search);
        const autostart = params.get('autostart');
        if (autostart === '1') return DEMO_USERS.demo_farmer_landed;
        if (autostart && autostart in DEMO_USERS) {
          return DEMO_USERS[autostart as DemoUserKey];
        }
      }
      const savedV2 = localStorage.getItem(LS_USER_KEY);
      if (savedV2) {
        const parsed = normalizeUserAccount(JSON.parse(savedV2));
        if (parsed.isDemo && !IS_DEMO_ENABLED) {
          localStorage.removeItem(LS_USER_KEY);
          return null;
        }
        return parsed;
      }
      const savedLegacy = localStorage.getItem(LS_LEGACY_USER_KEY);
      if (savedLegacy) {
        const parsed = normalizeUserAccount(JSON.parse(savedLegacy));
        if (parsed.isDemo && !IS_DEMO_ENABLED) {
          localStorage.removeItem(LS_LEGACY_USER_KEY);
          return null;
        }
        return parsed;
      }
      return null;
    } catch {
      return null;
    }
  });

  const [language, setLanguageState] = useState<LanguageCode>(() => {
    if (user?.preferredLanguage) return user.preferredLanguage;
    const savedLang = localStorage.getItem(LS_LANG_KEY) as LanguageCode | null;
    if (savedLang) return savedLang;
    return detectBrowserLanguage(typeof navigator !== 'undefined' ? navigator.language : 'en');
  });

  const [dialect, setDialect] = useState<string>(() => user?.dialectStyle || 'Old Mysore Kannada');
  const [highContrast, setHighContrastState] = useState<boolean>(
    () => localStorage.getItem(LS_CONTRAST_KEY) === '1'
  );
  const [lowDataMode, setLowDataModeState] = useState<boolean>(
    () => localStorage.getItem(LS_LOWDATA_KEY) === '1'
  );
  const [sharedPhonePin, setSharedPhonePin] = useState<string | null>(
    () => localStorage.getItem(LS_PIN_KEY)
  );
  const [pinLocked, setPinLocked] = useState<boolean>(false);

  const [currentPath, setCurrentPath] = useState<string>(() => {
    if (typeof window === 'undefined') return '/farmer/home';
    const p = window.location.pathname;
    if (p === '/' || p === '') {
      if (user) {
        const compCheck = isCompanyVerifiedForUser(user, DEMO_COMPANIES);
        return getDefaultRouteForMode(user.lastMode || user.activeMode, compCheck.verified);
      }
      return '/farmer/home';
    }
    return `${p}${window.location.search || ''}`;
  });

  const [modeSheetOpen, setModeSheetOpen] = useState<boolean>(false);
  const [selectedParcelId, setSelectedParcelId] = useState<string>('parcel_koppa_01');
  const [askMitraOpen, setAskMitraOpen] = useState<boolean>(false);
  const [askMitraPrefill, setAskMitraPrefill] = useState<string>('');
  const [fromFarmReturnBanner, setFromFarmReturnBanner] = useState<boolean>(false);
  const [saveError, setSaveError] = useState<SaveErrorState | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [lastDataUpdatedAt, setLastDataUpdatedAt] = useState<string>(() => new Date().toISOString());

  const [notifications, setNotifications] = useState<NotificationItem[]>([
    {
      id: 'notif_1',
      title: 'Confidential bid received on Byahatti Block',
      body: 'System-Checked Millet & Pulses Processor (not independently verified) submitted ₹22,000/acre proposal (DEMO DATA).',
      category: 'bid',
      createdAt: '2026-11-22T10:05:00Z',
      read: false,
    },
    {
      id: 'notif_2',
      title: 'Agreement draft awaiting review',
      body: 'Sira Dryland Grove Plot bilingual draft needs stamped local execution and both-party confirmation.',
      category: 'deal',
      createdAt: '2026-11-22T14:10:00Z',
      read: false,
    },
  ]);

  const [auditLogs, setAuditLogs] = useState<AdminAuditLogItem[]>([
    {
      id: 'aud_1',
      actorId: 'guardian_verifier',
      action: 'COMPANY_VERIFIED',
      targetId: 'comp_sahyadri_millet',
      note: 'Validated GSTIN 29AABCS1429B1ZQ & incorporation file (DEMO DATA).',
      createdAt: '2026-10-15T12:00:00Z',
    },
  ]);

  const [dataSources, setDataSources] = useState<DataSourceHealthRecord[]>([]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 4500);
  }, []);

  const navigate = useCallback((path: string, replace = false) => {
    const target = path.startsWith('/') ? path : `/${path}`;
    setCurrentPath(target);
    if (typeof window !== 'undefined') {
      const currentFull = `${window.location.pathname}${window.location.search || ''}`;
      if (replace) {
        window.history.replaceState(null, '', target);
      } else if (currentFull !== target) {
        window.history.pushState(null, '', target);
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      const full = `${window.location.pathname || '/farmer/home'}${window.location.search || ''}`;
      setCurrentPath(full);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    document.documentElement.lang = language;
    localStorage.setItem(LS_LANG_KEY, language);
    i18n.changeLanguage(language);
  }, [language]);

  useEffect(() => {
    document.documentElement.classList.toggle('high-contrast', highContrast);
    localStorage.setItem(LS_CONTRAST_KEY, highContrast ? '1' : '0');
  }, [highContrast]);

  useEffect(() => {
    localStorage.setItem(LS_LOWDATA_KEY, lowDataMode ? '1' : '0');
  }, [lowDataMode]);

  useEffect(() => {
    let active = true;
    async function loadSources() {
      if (!navigator.onLine) return;
      try {
        const res = await apiClient.fetchDataSources();
        if (active && Array.isArray(res?.sources)) {
          setDataSources(res.sources);
        }
      } catch {
        // Keep last known source state
      }
    }
    loadSources();
    return () => {
      active = false;
    };
  }, [isOnline]);

  useEffect(() => {
    let active = true;
    if (!IS_DEMO_ENABLED) {
      void clearDemoSandbox();
      return () => {
        active = false;
      };
    }
    if (!firebaseUser && (!user || user.isDemo)) {
      readDemoSandboxKey<UserAccount>('demo_user').then((saved) => {
        if (active && saved && saved.isDemo && !user) {
          setUser(saved);
          setLanguageState(saved.preferredLanguage);
        }
      });
    }
    return () => {
      active = false;
    };
  }, [firebaseUser, user]);

  const persistUserLocal = useCallback((acct: UserAccount | null) => {
    setUser(acct);
    if (!acct) {
      localStorage.removeItem(LS_USER_KEY);
      localStorage.removeItem(LS_LEGACY_USER_KEY);
      void clearDemoSandbox();
      return;
    }
    if (acct.isDemo) {
      void writeDemoSandboxKey('demo_user', acct);
      return;
    }
    localStorage.setItem(LS_USER_KEY, JSON.stringify(acct));
  }, []);

  const setLanguage = useCallback(
    (lang: LanguageCode) => {
      setLanguageState(lang);
      i18n.changeLanguage(lang);
      if (user) {
        const updated: UserAccount = {
          ...user,
          preferredLanguage: lang,
          updatedAt: new Date().toISOString(),
        };
        persistUserLocal(updated);
      }
    },
    [persistUserLocal, user]
  );

  const setHighContrast = useCallback((v: boolean) => setHighContrastState(v), []);
  const setLowDataMode = useCallback((v: boolean) => setLowDataModeState(v), []);
  const openAskMitra = useCallback((prefill = '') => {
    setAskMitraPrefill(prefill);
    setAskMitraOpen(true);
  }, []);
  const closeAskMitra = useCallback(() => setAskMitraOpen(false), []);
  const clearSaveError = useCallback(() => setSaveError(null), []);
  const dismissFromFarmBanner = useCallback(() => setFromFarmReturnBanner(false), []);

  const persistDoc = useCallback(
    async (
      colName: string,
      docId: string,
      data: Record<string, unknown>,
      retryFn?: () => Promise<void>
    ): Promise<boolean> => {
      const clean = sanitizeForDatabase(data);
      if (!firebaseUser || user?.isDemo) {
        await writeDemoSandboxKey(`${colName}_${docId}`, clean);
        setLastDataUpdatedAt(new Date().toISOString());
        return true;
      }
      if (!navigator.onLine) {
        setSaveError({
          message: 'You are offline. Cloud records require internet connection.',
          retryFn,
        });
        return false;
      }
      try {
        await setDoc(doc(db, colName, docId), clean, { merge: true });
        setSaveError(null);
        setLastDataUpdatedAt(new Date().toISOString());
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setSaveError({
          message: `Could not save to cloud (${colName}): ${msg}. Your inputs have been preserved.`,
          retryFn,
        });
        return false;
      }
    },
    [firebaseUser, user?.isDemo]
  );

  const markChecklistStepDone = useCallback(
    (stepId: string) => {
      if (!user) return;
      const existing = user.firstRunChecklistDone || [];
      if (existing.includes(stepId)) return;
      const updated: UserAccount = {
        ...user,
        firstRunChecklistDone: [...existing, stepId],
        updatedAt: new Date().toISOString(),
      };
      persistUserLocal(updated);
    },
    [persistUserLocal, user]
  );

  const setPinLock = useCallback((pin: string | null) => {
    setSharedPhonePin(pin);
    if (pin) {
      localStorage.setItem(LS_PIN_KEY, pin);
    } else {
      localStorage.removeItem(LS_PIN_KEY);
      setPinLocked(false);
    }
  }, []);

  const unlockPin = useCallback(
    (pin: string) => {
      if (!sharedPhonePin || pin === sharedPhonePin) {
        setPinLocked(false);
        return true;
      }
      return false;
    },
    [sharedPhonePin]
  );

  const lockScreenNow = useCallback(() => {
    if (sharedPhonePin) setPinLocked(true);
  }, [sharedPhonePin]);

  const pushNotification = useCallback(
    (item: Omit<NotificationItem, 'id' | 'createdAt' | 'read'> & { id?: string }) => {
      const id = item.id || `notif_${Date.now()}`;
      setNotifications((prev) => {
        if (prev.some((n) => n.id === id)) return prev;
        if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
          try {
            new Notification(item.title, { body: item.body });
          } catch {
            // ignore in environments without Notification constructor
          }
        }
        return [
          {
            id,
            title: item.title,
            body: item.body,
            category: item.category,
            createdAt: new Date().toISOString(),
            read: false,
          },
          ...prev,
        ];
      });
    },
    []
  );

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  const requestAccountDeletion = useCallback(() => {
    if (!user) return;
    const updated: UserAccount = {
      ...user,
      status: 'deletion_requested',
      updatedAt: new Date().toISOString(),
    };
    persistUserLocal(updated);
    showToast('DPDP account deletion request logged. System deletion workflow initiated.');
  }, [persistUserLocal, showToast, user]);

  const parsedRoute = useMemo(() => parseRoute(currentPath), [currentPath]);

  const value: AuthSessionContextValue = {
    user,
    setUser,
    firebaseUser,
    setFirebaseUser,
    isOnline,
    lastDataUpdatedAt,
    setLastDataUpdatedAt,
    language,
    setLanguageState,
    setLanguage,
    dialect,
    setDialect,
    highContrast,
    setHighContrast,
    lowDataMode,
    setLowDataMode,
    sharedPhonePin,
    pinLocked,
    setPinLocked,
    setPinLock,
    unlockPin,
    lockScreenNow,
    currentPath,
    parsedRoute,
    navigate,
    modeSheetOpen,
    setModeSheetOpen,
    selectedParcelId,
    setSelectedParcelId,
    askMitraOpen,
    askMitraPrefill,
    openAskMitra,
    closeAskMitra,
    fromFarmReturnBanner,
    setFromFarmReturnBanner,
    dismissFromFarmBanner,
    saveError,
    setSaveError,
    clearSaveError,
    toastMessage,
    showToast,
    persistUserLocal,
    persistDoc,
    markChecklistStepDone,
    requestAccountDeletion,
    notifications,
    setNotifications,
    pushNotification,
    markAllNotificationsRead,
    auditLogs,
    setAuditLogs,
    dataSources,
    setDataSources,
  };

  return <AuthSessionContext.Provider value={value}>{children}</AuthSessionContext.Provider>;
};

export function useAuthSession(): AuthSessionContextValue {
  const ctx = useContext(AuthSessionContext);
  if (!ctx) throw new Error('useAuthSession must be used inside AuthSessionProvider');
  return ctx;
}

