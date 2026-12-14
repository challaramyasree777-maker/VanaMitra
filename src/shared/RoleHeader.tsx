import React, { useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Building2,
  Check,
  ChevronDown,
  Database,
  Globe,
  Landmark,
  Mic,
  RefreshCw,
  Shield,
  Sprout,
  Users,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { LanguageCode } from '../domain/types';
import { SUPPORTED_LANGUAGES } from '../i18n';
import { useApp } from '../context/AppContext';
import { BrandLogo } from '../components/common/BrandLogo';
import { PWAInstallButton } from '../components/common/PWAInstallBanner';
import { Button, Card, Chip, Sheet } from '../components/ui';
import { DataSourcesPanel } from './DataSourcesPanel';

export type ShellThemeRole = 'farmer' | 'landowner' | 'company' | 'system';

const THEME_CONFIG: Record<
  ShellThemeRole,
  {
    headerBg: string;
    headerBorder: string;
    badgeBg: string;
    badgeText: string;
    labelKey: string;
    defaultLabel: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  farmer: {
    headerBg: 'bg-[#F5FAF5]/95',
    headerBorder: 'border-[#1B5E20]/20',
    badgeBg: 'bg-[#1B5E20]',
    badgeText: 'text-white',
    labelKey: 'modeFarmer',
    defaultLabel: 'Farmer',
    Icon: Sprout,
  },
  landowner: {
    headerBg: 'bg-[#F3FAFA]/95',
    headerBorder: 'border-[#0F5C5C]/25',
    badgeBg: 'bg-[#0F5C5C]',
    badgeText: 'text-white',
    labelKey: 'modeLandowner',
    defaultLabel: 'Landowner',
    Icon: Landmark,
  },
  company: {
    headerBg: 'bg-[#F4F7FB]/95',
    headerBorder: 'border-[#1E3A5F]/25',
    badgeBg: 'bg-[#1E3A5F]',
    badgeText: 'text-white',
    labelKey: 'modeCompany',
    defaultLabel: 'Agro Company',
    Icon: Building2,
  },
  system: {
    headerBg: 'bg-[#F3F4F6]/95',
    headerBorder: 'border-[#1F2937]/25',
    badgeBg: 'bg-[#1F2937]',
    badgeText: 'text-white',
    labelKey: 'guardian.systemConsoleTitle',
    defaultLabel: 'System Owner',
    Icon: Shield,
  },
};

export const RoleHeader: React.FC<{ roleTheme: ShellThemeRole }> = ({ roleTheme }) => {
  const { t } = useTranslation();
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const {
    user,
    language,
    setLanguage,
    setModeSheetOpen,
    openAskMitra,
    exitHelpingFarmer,
    saveError,
    clearSaveError,
    notifications,
    markAllNotificationsRead,
    isOnline,
    dataSources,
    lastDataUpdatedAt,
  } = useApp();

  const [langSheetOpen, setLangSheetOpen] = useState(false);
  const [notifSheetOpen, setNotifSheetOpen] = useState(false);

  if (!user) return null;

  const theme = THEME_CONFIG[roleTheme];
  const RoleIcon = theme.Icon;
  const unreadNotifs = notifications.filter((n) => !n.read).length;
  const currentLangObj =
    SUPPORTED_LANGUAGES.find((l) => l.code === language) || SUPPORTED_LANGUAGES[0];

  const degradedSources = isOnline
    ? dataSources.filter((ds) => {
        const st =
          (ds as unknown as { status?: string; mode?: string }).status ||
          (ds as unknown as { mode?: string }).mode;
        return st && st !== 'ok' && st !== 'live';
      })
    : [];

  return (
    <>
      <header
        className={`sticky top-0 z-30 border-b backdrop-blur ${theme.headerBg} ${theme.headerBorder}`}
      >
        <div className="mx-auto max-w-7xl px-3 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <BrandLogo size={28} />
            {roleTheme !== 'system' ? (
              <button
                type="button"
                data-voice-target="header-mode-switch"
                onClick={() => setModeSheetOpen(true)}
                title={t('switchRole.buttonAria', {
                  defaultValue: 'Switch role',
                })}
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer shadow-sm ${theme.badgeBg} ${theme.badgeText}`}
              >
                <RoleIcon className="w-4 h-4 shrink-0" />
                <span>{t(theme.labelKey, { defaultValue: theme.defaultLabel })}</span>
                <span className="text-[11px] font-medium opacity-85 hidden sm:inline">
                  · {t('switchRole.short', { defaultValue: 'Switch role' })}
                </span>
                <ChevronDown className="w-4 h-4 shrink-0" />
              </button>
            ) : (
              <div
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-bold ${theme.badgeBg} ${theme.badgeText}`}
              >
                <RoleIcon className="w-4 h-4 shrink-0" />
                <span>{t(theme.labelKey, { defaultValue: theme.defaultLabel })}</span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setSourcesOpen(true)}
              aria-label={t('sources.openBtn')}
              className="hidden sm:inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E2DFD5] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1A2419] hover:border-[#1B5E20] cursor-pointer whitespace-nowrap shrink-0"
            >
              <Database className="w-4 h-4 shrink-0 text-[#1B5E20]" />
              <span>{t('sources.openBtn')}</span>
            </button>

            <button
              type="button"
              data-voice-target="header-lang-select"
              onClick={() => setLangSheetOpen(true)}
              title={t('shell.changeLanguageAria')}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E2DFD5] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1A2419] hover:border-[#1B5E20] cursor-pointer whitespace-nowrap shrink-0"
            >
              <Globe className="w-4 h-4 shrink-0 text-[#1B5E20]" />
              <span>{currentLangObj.nativeName}</span>
            </button>

            <button
              type="button"
              onClick={() => setNotifSheetOpen(true)}
              title={t('shell.openNotificationsAria')}
              className="relative inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#E2DFD5] bg-white text-[#1A2419] hover:border-[#1B5E20] cursor-pointer"
            >
              <span className="sr-only">{t('shell.openNotificationsAria')}</span>
              <Bell className="w-4 h-4" />
              {unreadNotifs > 0 && (
                <span className="absolute -top-1 -right-1 inline-flex min-w-[18px] h-[18px] items-center justify-center rounded-full bg-[#C62828] px-1 text-[10px] font-bold text-white">
                  {unreadNotifs}
                </span>
              )}
            </button>

            {roleTheme !== 'system' && (
              <>
                <button
                  type="button"
                  data-voice-target="header-ask-mitra"
                  onClick={() => openAskMitra('')}
                  aria-label={t('shell.openVoiceCopilotAria')}
                  className={`md:hidden inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl cursor-pointer ${theme.badgeBg} ${theme.badgeText}`}
                >
                  <Mic className="w-4 h-4" />
                </button>
                <div className="hidden md:flex items-center gap-2">
                  <PWAInstallButton />
                  <Button
                    size="compact"
                    data-voice-target="header-ask-mitra"
                    onClick={() => openAskMitra('')}
                  >
                    <Mic className="w-4 h-4 shrink-0" />
                    <span>{t('navAskMitra')}</span>
                  </Button>
                </div>
              </>
            )}
          </div>
        </div>

        {user.isDemo && (
          <div className="bg-[#FFF8E1] border-t border-[#D97706]/30 px-3 py-1.5 text-center text-xs font-semibold text-[#92400E]">
            {t('demoBanner')}
          </div>
        )}

        {user.helpingFarmer && (
          <div className="bg-[#1B5E20] text-white px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
            <div className="flex items-center gap-2 min-w-0">
              <Users className="w-4 h-4 shrink-0" />
              <span>
                {t('shell.helpingBanner', {
                  name: user.helpingFarmer.name,
                  phone: user.helpingFarmer.phoneE164,
                })}
              </span>
            </div>
            <button
              type="button"
              onClick={exitHelpingFarmer}
              className="rounded-lg bg-white px-3 py-1 text-xs font-bold text-[#1B5E20] cursor-pointer"
            >
              {t('helpingExit')}
            </button>
          </div>
        )}

        {!isOnline && (
          <div className="bg-[#F9A825] text-[#1A2419] px-3 py-1.5 text-center text-xs font-semibold">
            {t('offlineCachedNotice')} ({t('common.lastUpdated')}{' '}
            {new Date(lastDataUpdatedAt).toLocaleTimeString('en-IN')})
          </div>
        )}

        {(user.isOwner || user.isAdmin) && degradedSources.length > 0 && (
          <div className="bg-[#FFF8E1] border-t border-[#F9A825]/40 text-[#92400E] px-3 py-1 text-center text-[11px] font-medium">
            {t('guardian.connectorDegradedBanner', {
              defaultValue: 'Some data connectors are using cached or sample values:',
            })}{' '}
            <strong>
              {degradedSources
                .map(
                  (ds) =>
                    (ds as unknown as { name?: string; label?: string; id?: string }).name ||
                    (ds as unknown as { label?: string; id?: string }).label ||
                    (ds as unknown as { id?: string }).id ||
                    ''
                )
                .filter(Boolean)
                .join(' · ')}
            </strong>
          </div>
        )}
      </header>

      {saveError && (
        <div role="alert" className="mx-auto w-full max-w-7xl px-3 sm:px-5 pt-3">
          <Card variant="danger" padding="sm" className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm text-[#C62828] min-w-0">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{saveError.message}</span>
            </div>
            <div className="flex items-center gap-2">
              {saveError.retryFn && (
                <Button size="compact" variant="danger" onClick={() => saveError.retryFn?.()}>
                  <RefreshCw className="w-3.5 h-3.5" /> {t('common.retrySave')}
                </Button>
              )}
              <button
                type="button"
                onClick={clearSaveError}
                aria-label={t('shell.dismissSaveErrorAria')}
                className="p-2 text-[#526050]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </Card>
        </div>
      )}

      <Sheet
        open={langSheetOpen}
        onClose={() => setLangSheetOpen(false)}
        title={t('chooseLanguage')}
        subtitle={t('changeLanguageLater')}
      >
        <div className="grid grid-cols-2 gap-2.5">
          {SUPPORTED_LANGUAGES.map((l) => {
            const active = language === l.code;
            return (
              <button
                key={l.code}
                type="button"
                onClick={() => {
                  setLanguage(l.code as LanguageCode);
                  setLangSheetOpen(false);
                }}
                className={`min-h-[56px] rounded-xl border p-3 text-left cursor-pointer ${
                  active
                    ? 'border-[#1B5E20] bg-[#1B5E20]/10 ring-2 ring-[#1B5E20]'
                    : 'border-[#E2DFD5] bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-base font-bold text-[#1A2419]">{l.nativeName}</span>
                  {active && <Check className="w-4 h-4 shrink-0 text-[#1B5E20]" />}
                </div>
                <div className="text-xs text-[#526050]">{l.englishName}</div>
              </button>
            );
          })}
        </div>
      </Sheet>

      <Sheet
        open={notifSheetOpen}
        onClose={() => setNotifSheetOpen(false)}
        title={t('common.notifications')}
        subtitle={t('common.notificationsSubtitle')}
      >
        <div className="flex justify-end">
          <Button size="compact" variant="secondary" onClick={markAllNotificationsRead}>
            {t('common.markAllRead')}
          </Button>
        </div>
        <div className="space-y-2.5">
          {notifications.map((n) => (
            <Card key={n.id} variant={n.read ? 'default' : 'highlight'} padding="sm" className="space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-bold text-[#1A2419]">{n.title}</span>
                <Chip tone={n.read ? 'neutral' : 'green'}>
                  {t(`enum.notifCategory.${n.category}`, { defaultValue: n.category })}
                </Chip>
              </div>
              <p className="text-xs text-[#526050]">{n.body}</p>
            </Card>
          ))}
        </div>
      </Sheet>
      <DataSourcesPanel open={sourcesOpen} onClose={() => setSourcesOpen(false)} />
    </>
  );
};
