import React, { useState } from 'react';
import {
  Bell,
  Building2,
  CheckCircle2,
  Download,
  Landmark,
  Lock,
  LogOut,
  Shield,
  ShieldCheck,
  Sprout,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppMode, LanguageCode } from '../../domain/types';
import { DIALECT_OPTIONS, SUPPORTED_LANGUAGES } from '../../i18n';
import { useApp } from '../../context/AppContext';
import { useRegisterAction, useVoiceCopilot } from '../../voice/VoiceContext';
import { Button, Card, Chip, Field, INPUT_CLASS } from '../ui';

export const ProfilePrivacyPanel: React.FC = () => {
  const { t } = useTranslation();
  const {
    user,
    activeMode,
    companyVerification,
    language,
    setLanguage,
    dialect,
    setDialect,
    highContrast,
    setHighContrast,
    lowDataMode,
    setLowDataMode,
    sharedPhonePin,
    setPinLock,
    lockScreenNow,
    switchMode,
    addModeViaServer,
    startHelpingFarmer,
    exitHelpingFarmer,
    navigate,
    signOutUser,
    notifications,
    markAllNotificationsRead,
    exportUserDataJson,
    requestAccountDeletion,
    showToast,
  } = useApp();
  const voice = useVoiceCopilot();

  const [pinInput, setPinInput] = useState('');
  const [exportedPreview, setExportedPreview] = useState<string | null>(null);
  const [modeBusy, setModeBusy] = useState<AppMode | null>(null);

  // Helper mode form ("Who are you helping?")
  const [showHelperForm, setShowHelperForm] = useState(false);
  const [helperFarmerName, setHelperFarmerName] = useState('');
  const [helperFarmerPhone, setHelperFarmerPhone] = useState('');
  const [helperOtpSent, setHelperOtpSent] = useState(false);
  const [helperOtp, setHelperOtp] = useState('');

  useRegisterAction('me.export_data', {
    run: () => {
      setExportedPreview(exportUserDataJson());
      setTimeout(() => {
        document.querySelector('[data-voice-target="me-export-data-btn"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 80);
      return { ok: true, status: 'executed', message: t('profile.exportJsonBtn') };
    },
  });

  useRegisterAction('me.open_what_mitra_did', {
    run: () => {
      setTimeout(() => {
        document.querySelector('[data-voice-target="me-what-mitra-did"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 80);
      return { ok: true, status: 'executed', message: t('voice.historyTitle') };
    },
  });

  if (!user) return null;

  const modeCatalog: Array<{
    mode: AppMode;
    label: string;
    desc: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      mode: 'farmer',
      label: t('modeFarmer'),
      desc: t('profile.modeDescFarmer'),
      icon: Sprout,
    },
    {
      mode: 'landowner',
      label: t('modeLandowner'),
      desc: t('profile.modeDescLandowner'),
      icon: Landmark,
    },
    {
      mode: 'company',
      label: t('modeCompany'),
      desc: companyVerification.verified
        ? t('profile.modeDescCompanyVerified')
        : t('profile.modeDescCompanyUnverified'),
      icon: Building2,
    },
  ];

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="space-y-5 min-w-0">
      {/* Account Summary */}
      <Card className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold text-[#1A2419]">{user.name}</h1>
              {(user.isOwner || user.isAdmin) && (
                <Chip tone="green">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" /> {t('profile.verifiedAdmin')}
                </Chip>
              )}
              {user.isDemo && <Chip tone="amber">{t('common.demoData')}</Chip>}
            </div>
            <p className="text-sm text-[#526050]">
              {user.village}, {user.taluk}, {user.district}, {user.state} ·{' '}
              <span className="tabular-nums">{user.phoneE164}</span>
            </p>
          </div>
          <Button variant="danger" size="compact" data-voice-target="me-sign-out-btn" onClick={signOutUser}>
            <LogOut className="w-4 h-4 shrink-0" />
            <span>{t('profile.signOut')}</span>
          </Button>
        </div>
      </Card>

      {/* One Account, Three Modes */}
      <Card className="space-y-4">
        <div className="flex items-center gap-2 text-base font-bold text-[#1A2419]">
          <UserCheck className="w-5 h-5 text-[#1B5E20] shrink-0" />
          <span>{t('switchMode')}</span>
        </div>
        <p className="text-sm text-[#526050]">{t('profile.switchModeDesc')}</p>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))] gap-3">
          {modeCatalog.map((item) => {
            const Icon = item.icon;
            const hasMode = user.modes.includes(item.mode);
            const isActive = activeMode === item.mode;
            return (
              <Card
                key={item.mode}
                variant={isActive ? 'highlight' : 'tint'}
                padding="sm"
                className="flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-bold text-[#1A2419]">
                      <Icon className="w-4 h-4 text-[#1B5E20] shrink-0" />
                      <span>{item.label}</span>
                    </div>
                    {isActive ? (
                      <Chip tone="green">{t('common.active')}</Chip>
                    ) : hasMode ? (
                      <Chip tone="neutral">{t('common.enabled')}</Chip>
                    ) : (
                      <Chip tone="amber">{t('common.notAdded')}</Chip>
                    )}
                  </div>
                  <p className="text-xs text-[#526050] leading-relaxed">{item.desc}</p>
                </div>
                <Button
                  size="compact"
                  variant={isActive ? 'primary' : hasMode ? 'secondary' : 'ghost'}
                  disabled={modeBusy === item.mode}
                  onClick={async () => {
                    setModeBusy(item.mode);
                    if (hasMode) {
                      await switchMode(item.mode);
                    } else {
                      await addModeViaServer(item.mode);
                    }
                    setModeBusy(null);
                  }}
                >
                  {modeBusy === item.mode
                    ? t('common.updating')
                    : isActive
                      ? t('common.currentMode')
                      : hasMode
                        ? t('common.switchToMode')
                        : t('common.addMode')}
                </Button>
              </Card>
            );
          })}
        </div>
      </Card>

      {/* System Console Link — ONLY for System Owner (never in mode switcher) */}
      {(user.isOwner || user.isAdmin) && (
        <Card variant="highlight" className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2 font-bold text-base text-[#1A2419]">
              <ShieldCheck className="w-5 h-5 text-[#1B5E20] shrink-0" />
              <span>{t('profile.adminConsoleTitle')}</span>
            </div>
            <p className="text-xs text-[#526050]">{t('profile.adminConsoleDesc')}</p>
          </div>
          <Button size="compact" data-voice-target="me-open-admin-btn" onClick={() => navigate('/system')}>
            {t('profile.openAdminBtn')}
          </Button>
        </Card>
      )}

      {/* Helper Mode ("Who are you helping?") */}
      <Card className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-bold text-base text-[#1A2419]">
            <Users className="w-5 h-5 text-[#1B5E20] shrink-0" />
            <span>{t('profile.helperTitle')}</span>
          </div>
          {user.helpingFarmer ? (
            <Button size="compact" variant="danger" onClick={exitHelpingFarmer}>
              {t('helpingExit')}
            </Button>
          ) : (
            <Button
              size="compact"
              variant="secondary"
              onClick={() => setShowHelperForm((v) => !v)}
            >
              {showHelperForm ? t('common.close') : t('profile.startHelpingBtn')}
            </Button>
          )}
        </div>

        {user.helpingFarmer ? (
          <div className="rounded-xl border border-[#1B5E20]/30 bg-[#1B5E20]/5 p-3 text-sm text-[#1A2419]">
            {t('profile.currentlyHelping', {
              name: user.helpingFarmer.name,
              phone: user.helpingFarmer.phoneE164,
            })}
          </div>
        ) : (
          <p className="text-sm text-[#526050]">{t('profile.helperDesc')}</p>
        )}

        {showHelperForm && !user.helpingFarmer && (
          <div className="rounded-xl border border-[#E2DFD5] bg-[#FAF6EC] p-4 space-y-3">
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] gap-3">
              <Field label={t('profile.helperNameLabel')} htmlFor="helper-farmer-name">
                <input
                  id="helper-farmer-name"
                  value={helperFarmerName}
                  onChange={(e) => setHelperFarmerName(e.target.value)}
                  placeholder={t('onboarding.helperNamePlaceholder')}
                  className={INPUT_CLASS}
                />
              </Field>
              <Field label={t('profile.helperPhoneLabel')} htmlFor="helper-farmer-phone">
                <input
                  id="helper-farmer-phone"
                  type="tel"
                  value={helperFarmerPhone}
                  onChange={(e) => setHelperFarmerPhone(e.target.value)}
                  placeholder="+919900112233"
                  className={INPUT_CLASS}
                />
              </Field>
            </div>
            {!helperOtpSent ? (
              <Button
                size="compact"
                disabled={!helperFarmerName.trim() || helperFarmerPhone.trim().length < 10}
                onClick={() => {
                  setHelperOtpSent(true);
                  setHelperOtp('123456');
                  showToast(t('notices.toasts.farmerOtpSent'));
                }}
              >
                {t('profile.sendHelperOtpBtn')}
              </Button>
            ) : (
              <div className="flex flex-wrap items-end gap-3">
                <Field label={t('profile.helperOtpLabel')} htmlFor="helper-otp">
                  <input
                    id="helper-otp"
                    maxLength={6}
                    inputMode="numeric"
                    value={helperOtp}
                    onChange={(e) => setHelperOtp(e.target.value.replace(/\D/g, ''))}
                    className={`${INPUT_CLASS} w-40 tabular-nums`}
                  />
                </Field>
                <Button
                  size="compact"
                  disabled={helperOtp.length < 4}
                  onClick={() => {
                    const cleanPhone = helperFarmerPhone.startsWith('+')
                      ? helperFarmerPhone
                      : `+91${helperFarmerPhone.replace(/\D/g, '').slice(-10)}`;
                    startHelpingFarmer({
                      uid: 'demo_farmer_landless',
                      name: helperFarmerName.trim(),
                      phoneE164: cleanPhone,
                      consentOtpVerifiedAt: new Date().toISOString(),
                    });
                    setShowHelperForm(false);
                    setHelperOtpSent(false);
                    setHelperFarmerName('');
                    setHelperFarmerPhone('');
                  }}
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{t('profile.confirmEnterFarmBtn')}</span>
                </Button>
              </div>
            )}
          </div>
        )}
      </Card>

      {/* Language, Dialect, Contrast & Low-Data */}
      <Card className="space-y-4">
        <h2 className="text-base font-bold text-[#1A2419]">{t('profile.langAccessibilityTitle')}</h2>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))] gap-4">
          <Field label={t('profile.displayVoiceLangLabel')} htmlFor="profile-lang">
            <select
              id="profile-lang"
              value={language}
              onChange={(e) => {
                const next = e.target.value as LanguageCode;
                setLanguage(next);
                const opts = DIALECT_OPTIONS[next];
                if (opts?.[0]) setDialect(opts[0].id);
              }}
              className={INPUT_CLASS}
            >
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.nativeName} ({l.englishName})
                </option>
              ))}
            </select>
          </Field>

          <Field label={t('profile.dialectPrefLabel')} htmlFor="profile-dialect">
            <select
              id="profile-dialect"
              value={dialect}
              onChange={(e) => setDialect(e.target.value)}
              className={INPUT_CLASS}
            >
              {(DIALECT_OPTIONS[language] || [{ id: 'Standard', key: 'dialects.en.simple' }]).map((d) => (
                <option key={d.id} value={d.id}>
                  {t(d.key, { defaultValue: d.id })}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <div className="flex flex-wrap gap-4 pt-1">
          <label
            data-voice-target="header-contrast-chip"
            className="inline-flex min-h-[44px] items-center gap-2 text-sm font-medium cursor-pointer"
          >
            <input
              type="checkbox"
              checked={highContrast}
              onChange={(e) => setHighContrast(e.target.checked)}
              className="h-5 w-5 accent-[#1B5E20]"
            />
            <span>{t('profile.highContrastLabel')}</span>
          </label>
          <label
            data-voice-target="header-lowdata-chip"
            className="inline-flex min-h-[44px] items-center gap-2 text-sm font-medium cursor-pointer"
          >
            <input
              type="checkbox"
              checked={lowDataMode}
              onChange={(e) => setLowDataMode(e.target.checked)}
              className="h-5 w-5 accent-[#1B5E20]"
            />
            <span>{t('profile.lowDataLabel')}</span>
          </label>
        </div>
      </Card>

      {/* Shared Phone PIN Lock */}
      <Card className="space-y-3">
        <div className="flex items-center gap-2 text-base font-bold text-[#1A2419]">
          <Lock className="w-4 h-4 text-[#1B5E20] shrink-0" />
          <span>{t('profile.pinLockTitle')}</span>
        </div>
        <p className="text-sm text-[#526050]">{t('profile.pinLockDesc')}</p>
        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="password"
            maxLength={4}
            inputMode="numeric"
            aria-label={t('profile.pinAria')}
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
            placeholder={t('profile.pinPlaceholder')}
            className={`${INPUT_CLASS} w-40 tabular-nums`}
          />
          <Button
            size="compact"
            disabled={pinInput.length !== 4}
            onClick={() => {
              setPinLock(pinInput);
              setPinInput('');
              showToast(t('notices.toasts.pinEnabled'));
            }}
          >
            {sharedPhonePin ? t('profile.updatePinBtn') : t('profile.enablePinBtn')}
          </Button>
          {sharedPhonePin && (
            <>
              <Button size="compact" variant="secondary" onClick={lockScreenNow}>
                {t('profile.lockNowBtn')}
              </Button>
              <Button
                size="compact"
                variant="ghost"
                onClick={() => {
                  setPinLock(null);
                  showToast(t('notices.toasts.pinRemoved'));
                }}
              >
                {t('profile.removePinBtn')}
              </Button>
            </>
          )}
        </div>
      </Card>

      {/* Notifications Summary */}
      <Card className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-base font-bold">
            <Bell className="w-4 h-4 text-[#1B5E20] shrink-0" />
            <span>{t('profile.notificationsCount', { count: unreadCount })}</span>
          </div>
          {unreadCount > 0 && (
            <Button size="compact" variant="secondary" onClick={markAllNotificationsRead}>
              {t('common.markAllRead')}
            </Button>
          )}
        </div>
        <div className="space-y-2">
          {notifications.map((n) => (
            <Card key={n.id} variant={n.read ? 'tint' : 'highlight'} padding="sm">
              <div className="font-semibold text-sm text-[#1A2419]">{n.title}</div>
              <div className="text-xs text-[#526050] mt-0.5">{n.body}</div>
            </Card>
          ))}
        </div>
      </Card>

      {/* What Mitra Did (Voice Action Audit Log) */}
      <Card data-voice-target="me-what-mitra-did" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-base font-bold text-[#1A2419]">{t('voice.historyTitle')}</div>
          {voice.assistantLogs.length > 0 && (
            <Button size="compact" variant="ghost" onClick={voice.clearAssistantLogs}>
              {t('voice.clearHistoryBtn')}
            </Button>
          )}
        </div>
        <label className="inline-flex min-h-[44px] items-center gap-2 text-xs font-medium text-[#526050] cursor-pointer">
          <input
            type="checkbox"
            checked={voice.saveTranscriptExcerpts}
            onChange={(e) => voice.setSaveTranscriptExcerpts(e.target.checked)}
            className="h-4 w-4 accent-[#1B5E20]"
          />
          <span>{t('voice.saveTranscriptToggle')}</span>
        </label>
        {voice.assistantLogs.length === 0 ? (
          <p className="text-xs text-[#526050]">{t('voice.historyEmpty')}</p>
        ) : (
          <div className="space-y-2 max-h-60 overflow-y-auto">
            {voice.assistantLogs.slice(0, 15).map((entry) => (
              <div
                key={entry.id}
                className="rounded-xl border border-[#E2DFD5] bg-[#FAF6EC] px-3 py-2 text-xs space-y-0.5"
              >
                <div className="flex items-center justify-between gap-2 font-semibold text-[#1A2419]">
                  <span>{entry.label}</span>
                  <Chip tone={entry.result === 'error' || entry.result === 'voice_blocked' ? 'red' : 'green'}>
                    {entry.result}
                  </Chip>
                </div>
                <div className="text-[#526050]">{entry.detail}</div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* DPDP Data Export & Account Deletion */}
      <Card className="space-y-3">
        <div className="flex items-center gap-2 text-base font-bold">
          <Shield className="w-4 h-4 text-[#1B5E20] shrink-0" />
          <span>{t('profile.dpdpTitle')}</span>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button
            variant="secondary"
            data-voice-target="me-export-data-btn"
            onClick={() => setExportedPreview(exportUserDataJson())}
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>{t('profile.exportJsonBtn')}</span>
          </Button>
          <Button
            variant="danger"
            data-voice-target="me-delete-account-btn"
            onClick={requestAccountDeletion}
          >
            <Trash2 className="w-4 h-4 shrink-0" />
            <span>{t('profile.deleteAccountBtn')}</span>
          </Button>
        </div>
        {exportedPreview && (
          <pre className="max-h-48 overflow-auto rounded-xl border border-[#E2DFD5] bg-[#FAF6EC] p-3 text-xs font-mono-num">
            {exportedPreview}
          </pre>
        )}
      </Card>
    </div>
  );
};

