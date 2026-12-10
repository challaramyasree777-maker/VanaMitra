import React, { Suspense, lazy, useState } from 'react';
import { Building2, Landmark, Lock, PlusCircle, ShieldAlert, Sprout } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppMode, LanguageCode } from './domain/types';
import { getDefaultRouteForMode } from './domain/routing';
import { SUPPORTED_LANGUAGES } from './i18n';
import { AppProvider, useApp } from './context/AppContext';
import { VoiceProvider, useRegisterAction, useVoiceCopilot } from './voice/VoiceContext';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import {
  Button,
  Card,
  EmptyState,
  INPUT_CLASS,
  OfflineIndicator,
  RoleHeader,
  Screen,
  SwitchRoleModal,
} from './shared';

const OnboardingFlow = lazy(() =>
  import('./components/auth/OnboardingFlow').then((m) => ({ default: m.OnboardingFlow }))
);
const AskMitraDrawer = lazy(() =>
  import('./components/ai/AskMitraDrawer').then((m) => ({ default: m.AskMitraDrawer }))
);
const VoiceCopilotDrawer = lazy(() =>
  import('./components/ai/VoiceCopilotDrawer').then((m) => ({ default: m.VoiceCopilotDrawer }))
);
const FarmerShell = lazy(() =>
  import('./roles/farmer/FarmerShell').then((m) => ({ default: m.FarmerShell }))
);
const LandownerShell = lazy(() =>
  import('./roles/landowner/LandownerShell').then((m) => ({ default: m.LandownerShell }))
);
const CompanyShell = lazy(() =>
  import('./roles/company/CompanyShell').then((m) => ({ default: m.CompanyShell }))
);
const SystemShell = lazy(() =>
  import('./system/SystemShell').then((m) => ({ default: m.SystemShell }))
);

const MODE_META: Record<
  AppMode,
  { labelKey: string; summaryKey: string; icon: React.ComponentType<{ className?: string }> }
> = {
  farmer: {
    labelKey: 'modeFarmer',
    summaryKey: 'shell.summaryFarmer',
    icon: Sprout,
  },
  landowner: {
    labelKey: 'modeLandowner',
    summaryKey: 'shell.summaryLandowner',
    icon: Landmark,
  },
  company: {
    labelKey: 'modeCompany',
    summaryKey: 'shell.summaryCompany',
    icon: Building2,
  },
};

const VanaMitraRouter: React.FC = () => {
  const { t } = useTranslation();
  const {
    user,
    setLanguage,
    activeMode,
    parsedRoute,
    routeGuard,
    navigate,
    switchMode,
    addModeViaServer,
    setModeSheetOpen,
    openAskMitra,
    pinLocked,
    unlockPin,
    toastMessage,
    highContrast,
    setHighContrast,
    lowDataMode,
    setLowDataMode,
    signOutUser,
    requestAccountDeletion,
  } = useApp();
  const voice = useVoiceCopilot();

  const [pinAttempt, setPinAttempt] = useState('');
  const [pinWrong, setPinWrong] = useState(false);
  const [addingModeBusy, setAddingModeBusy] = useState<AppMode | null>(null);

  useRegisterAction('app.help_options', {
    run: () => {
      voice.triggerHelpTasks();
      return { ok: true, status: 'executed', message: t('voice.quickHelpTitle') };
    },
  });

  useRegisterAction('app.go_back', {
    run: () => {
      if (typeof window !== 'undefined' && window.history.length > 1) {
        window.history.back();
      }
      return { ok: true, status: 'executed', message: t('common.back') };
    },
  });

  useRegisterAction('app.set_language', {
    run: (params) => {
      const lang = typeof params.lang === 'string' ? (params.lang as LanguageCode) : null;
      if (lang && SUPPORTED_LANGUAGES.some((l) => l.code === lang)) {
        setLanguage(lang);
        const found = SUPPORTED_LANGUAGES.find((l) => l.code === lang);
        return { ok: true, status: 'executed', message: found?.nativeName || lang };
      }
      return { ok: true, status: 'executed', message: t('chooseLanguage') };
    },
  });

  useRegisterAction('app.switch_mode', {
    run: async (params) => {
      const target = typeof params.mode === 'string' ? (params.mode as AppMode) : null;
      const thenRoute = typeof params.thenRoute === 'string' ? params.thenRoute : undefined;
      if (target === 'farmer' || target === 'landowner' || target === 'company') {
        const ok = await switchMode(target, thenRoute);
        return { ok, status: ok ? 'executed' : 'error', message: t(MODE_META[target].labelKey) };
      }
      setModeSheetOpen(true);
      return { ok: true, status: 'executed', message: t('switchMode') };
    },
  });

  useRegisterAction('app.add_mode', {
    run: async (params) => {
      const target = typeof params.mode === 'string' ? (params.mode as AppMode) : null;
      if (target === 'farmer' || target === 'landowner' || target === 'company') {
        const res = await addModeViaServer(target);
        return {
          ok: res.ok,
          status: res.ok ? 'executed' : 'error',
          message: res.ok ? t(MODE_META[target].labelKey) : res.error || t('addAnotherMode'),
        };
      }
      setModeSheetOpen(true);
      return { ok: true, status: 'executed', message: t('addAnotherMode') };
    },
  });

  useRegisterAction('app.open_ask_mitra', {
    run: (params) => {
      const q = typeof params.query === 'string' ? params.query : '';
      openAskMitra(q);
      return { ok: true, status: 'executed', message: t('navAskMitra') };
    },
  });

  useRegisterAction('app.toggle_high_contrast', {
    run: () => {
      setHighContrast(!highContrast);
      return { ok: true, status: 'executed', message: t('profile.highContrastLabel') };
    },
  });

  useRegisterAction('app.toggle_low_data', {
    run: () => {
      setLowDataMode(!lowDataMode);
      return { ok: true, status: 'executed', message: t('profile.lowDataLabel') };
    },
  });

  useRegisterAction('app.open_admin', {
    run: () => {
      navigate('/system');
      return { ok: true, status: 'executed', message: t('guardian.systemConsoleTitle') };
    },
  });

  useRegisterAction('me.sign_out', {
    run: async () => {
      await signOutUser();
      return { ok: true, status: 'executed', message: t('profile.signOut') };
    },
  });

  useRegisterAction('me.delete_account', {
    run: () => {
      requestAccountDeletion();
      return { ok: true, status: 'executed', message: t('profile.deleteAccountBtn') };
    },
  });

  const routeFallback = (
    <Screen>
      <Card className="p-6 text-center text-sm text-[#526050]">{t('common.loading')}</Card>
    </Screen>
  );

  if (!user) {
    return (
      <Suspense fallback={routeFallback}>
        <OnboardingFlow />
        <VoiceCopilotDrawer />
        <OfflineIndicator />
      </Suspense>
    );
  }

  if (pinLocked) {
    return (
      <div className="min-h-screen bg-[#FAF6EC] flex items-center justify-center p-4">
        <Card className="w-full max-w-sm text-center space-y-4">
          <Lock className="w-8 h-8 text-[#1B5E20] mx-auto" />
          <h1 className="text-xl font-bold text-[#1A2419]">{t('shell.enterPinTitle')}</h1>
          <p className="text-xs text-[#526050]">
            {t('shell.sharedPhoneLockActive', { name: user.name })}
          </p>
          <input
            type="password"
            maxLength={4}
            inputMode="numeric"
            value={pinAttempt}
            onChange={(e) => {
              setPinAttempt(e.target.value.replace(/\D/g, ''));
              setPinWrong(false);
            }}
            className={`${INPUT_CLASS} text-center text-2xl font-mono-num tracking-widest`}
          />
          {pinWrong && <div className="text-xs text-[#C62828]">{t('shell.incorrectPin')}</div>}
          <Button
            fullWidth
            onClick={() => {
              const ok = unlockPin(pinAttempt);
              if (ok) setPinAttempt('');
              else setPinWrong(true);
            }}
          >
            {t('shell.unlockApp')}
          </Button>
        </Card>
      </div>
    );
  }

  const renderGuardOrShell = () => {
    if (routeGuard.status === 'admin_forbidden') {
      return (
        <div className="min-h-screen bg-[#FAF6EC]">
          <RoleHeader roleTheme={activeMode} />
          <Screen>
            <EmptyState
              icon={<ShieldAlert className="w-7 h-7" />}
              title={t('guardian.systemOwnerRequiredTitle')}
              description={t('guardian.systemOwnerRequiredDesc')}
              actionLabel={t('shell.goToMyHome')}
              onAction={() => navigate(getDefaultRouteForMode(activeMode))}
            />
          </Screen>
        </div>
      );
    }

    if (routeGuard.status === 'add_mode') {
      const missing = routeGuard.missingMode;
      const meta = MODE_META[missing];
      const modeLabel = t(meta.labelKey);
      return (
        <div className="min-h-screen bg-[#FAF6EC]">
          <RoleHeader roleTheme={activeMode} />
          <Screen>
            <EmptyState
              icon={<PlusCircle className="w-7 h-7" />}
              title={t('addModeTitle')}
              description={t('shell.addModeMissingDesc', {
                mode: modeLabel,
                summary: t(meta.summaryKey),
              })}
              actionLabel={
                addingModeBusy === missing
                  ? t('shell.adding')
                  : `${t('addModeConfirm')} (${modeLabel})`
              }
              onAction={async () => {
                setAddingModeBusy(missing);
                await addModeViaServer(missing, parsedRoute.path);
                setAddingModeBusy(null);
              }}
              secondaryLabel={t('shell.goBack')}
              onSecondaryAction={() => switchMode(user.activeMode)}
            />
          </Screen>
        </div>
      );
    }

    if (parsedRoute.mode === 'admin') {
      return <SystemShell />;
    }
    if (parsedRoute.mode === 'company') {
      return <CompanyShell />;
    }
    if (parsedRoute.mode === 'landowner') {
      return <LandownerShell />;
    }
    return <FarmerShell />;
  };

  return (
    <>
      <Suspense fallback={routeFallback}>{renderGuardOrShell()}</Suspense>

      <SwitchRoleModal />

      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-24 inset-x-4 sm:inset-x-auto sm:left-6 sm:bottom-20 z-[1300] sm:max-w-sm rounded-xl bg-[#1A2419] px-4 py-2.5 text-center sm:text-left text-xs font-semibold text-white shadow-lg"
        >
          {toastMessage}
        </div>
      )}

      <Suspense fallback={null}>
        <AskMitraDrawer />
        <VoiceCopilotDrawer />
      </Suspense>
      <OfflineIndicator />
    </>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <VoiceProvider>
          <VanaMitraRouter />
        </VoiceProvider>
      </AppProvider>
    </ErrorBoundary>
  );
}
