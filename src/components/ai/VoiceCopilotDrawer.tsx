import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowUp,
  Check,
  HelpCircle,
  Keyboard,
  Mic,
  MicOff,
  Phone,
  Send,
  ShieldAlert,
  Sparkles,
  WifiOff,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useApp } from '../../context/AppContext';
import { SUPPORTED_LANGUAGES } from '../../i18n';
import { LanguageCode } from '../../domain/types';
import { useVoiceCopilot } from '../../voice/VoiceContext';
import { getLikelyHelpTasks } from '../../voice/search';

export const VoiceCopilotDrawer: React.FC = () => {
  const { t } = useTranslation();
  const app = useApp();
  const voice = useVoiceCopilot();

  const [typedInput, setTypedInput] = useState('');
  const [editedHeard, setEditedHeard] = useState('');
  const [spotlightRect, setSpotlightRect] = useState<{
    top: number;
    left: number;
    width: number;
    height: number;
  } | null>(null);

  useEffect(() => {
    if (voice.lowConfidenceText !== null) {
      setEditedHeard(voice.lowConfidenceText);
    }
  }, [voice.lowConfidenceText]);

  // Measure target element rect for "Show me" spotlight overlay
  useEffect(() => {
    if (!voice.spotlight) {
      setSpotlightRect(null);
      return;
    }

    const measure = () => {
      const el = document.querySelector(voice.spotlight!.selector) as HTMLElement | null;
      if (!el) {
        setSpotlightRect(null);
        return;
      }
      el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setSpotlightRect({
          top: Math.max(8, rect.top - 6),
          left: Math.max(8, rect.left - 6),
          width: rect.width + 12,
          height: rect.height + 12,
        });
      }
    };

    const timer = setTimeout(measure, 120);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [voice.spotlight]);

  const handleTypedSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = typedInput.trim();
    if (!val) return;
    setTypedInput('');
    await voice.submitTypedCommand(val);
  };

  const runtimeBadgeLabel =
    voice.runtimeMode === 'live'
      ? t('voice.runtimeLive')
      : voice.runtimeMode === 'push_to_talk'
        ? t('voice.runtimePushToTalk')
        : voice.runtimeMode === 'offline_grid'
          ? t('voice.runtimeOfflineGrid')
          : t('voice.runtimeTyped');

  const offlineQuickTasks = getLikelyHelpTasks(
    !app.user ? 'onboarding' : app.parsedRoute.mode === 'admin' ? 'admin' : app.activeMode,
    app.currentPath,
    app.farmerHasParcels,
    app.companyVerification.verified
  );

  const isLiveActive =
    voice.copilotState === 'connecting' ||
    voice.copilotState === 'listening' ||
    voice.copilotState === 'speaking';

  return (
    <>
      {/* Persistent Floating Voice Copilot Trigger */}
      <button
        type="button"
        data-voice-target="voice-mic-fab"
        title={t('voice.fabAria')}
        onClick={() => voice.setDrawerOpen(true)}
        className={`fixed right-4 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-[1050] inline-flex min-h-[52px] items-center gap-2 rounded-full px-4 py-3 text-sm font-bold shadow-lg transition cursor-pointer ${
          isLiveActive
            ? 'bg-[#C62828] text-white ring-4 ring-[#C62828]/30'
            : 'bg-[#1B5E20] text-white hover:bg-[#154A19]'
        }`}
      >
        <Mic className="w-5 h-5 shrink-0" />
        <span>{t('voice.fabLabel')}</span>
      </button>

      {/* Main Voice Copilot Sheet */}
      {voice.drawerOpen && (
        <div
          className="fixed inset-0 z-[1250] flex justify-end bg-black/45"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              voice.setDrawerOpen(false);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t('voice.drawerTitle')}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                voice.stopLiveSession();
                voice.setDrawerOpen(false);
              }
            }}
            className="w-full max-w-md bg-[#FAF6EC] h-full flex flex-col border-l border-[#E2DFD5]"
          >
            {/* Header */}
            <div className="bg-white border-b border-[#E2DFD5] px-4 py-3.5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#1B5E20] shrink-0" />
                  <h2 className="text-base font-bold text-[#1A2419] truncate">
                    {t('voice.drawerTitle')}
                  </h2>
                </div>
                <p className="text-xs text-[#526050] mt-0.5">{t('voice.drawerSubtitle')}</p>
              </div>
              <button
                type="button"
                aria-label={t('voice.closeDrawerAria')}
                onClick={() => {
                  voice.stopLiveSession();
                  voice.setDrawerOpen(false);
                }}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-[#E2DFD5] bg-white hover:bg-[#FAF6EC] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Runtime Mode Switcher */}
            <div className="bg-white/90 border-b border-[#E2DFD5] px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#1B5E20]">
                {voice.runtimeMode === 'offline_grid' ? (
                  <WifiOff className="w-3.5 h-3.5" />
                ) : (
                  <Mic className="w-3.5 h-3.5" />
                )}
                {runtimeBadgeLabel}
              </span>
              <div className="flex items-center gap-1 flex-wrap">
                <select
                  aria-label={t('onboarding.chooseLanguage', { defaultValue: 'Choose your language' })}
                  value={app.language}
                  onChange={(e) => app.setLanguage(e.target.value as LanguageCode)}
                  className="rounded-lg border border-[#E2DFD5] bg-white px-2 py-1 text-xs font-semibold text-[#1A2419] cursor-pointer"
                >
                  {SUPPORTED_LANGUAGES.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.nativeName}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    voice.setRuntimeMode('live');
                    if (!isLiveActive) {
                      voice.requestStartVoice();
                    }
                  }}
                  className={`rounded-lg px-2 py-1 font-semibold border cursor-pointer ${
                    voice.runtimeMode === 'live'
                      ? 'bg-[#1B5E20] text-white border-[#1B5E20]'
                      : 'bg-white text-[#526050] border-[#E2DFD5]'
                  }`}
                >
                  <Mic className="w-3 h-3 inline mr-1" />
                  {t('common.speak')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    voice.stopLiveSession();
                    voice.setRuntimeMode('typed');
                  }}
                  className={`rounded-lg px-2 py-1 font-semibold border cursor-pointer ${
                    voice.runtimeMode === 'typed'
                      ? 'bg-[#1B5E20] text-white border-[#1B5E20]'
                      : 'bg-white text-[#526050] border-[#E2DFD5]'
                  }`}
                >
                  <Keyboard className="w-3 h-3 inline mr-1" />
                  {t('voice.sendTypedBtn')}
                </button>
                <button
                  type="button"
                  onClick={voice.triggerHelpTasks}
                  className="rounded-lg px-2 py-1 font-semibold border border-[#E2DFD5] bg-white text-[#1A2419] cursor-pointer"
                >
                  <HelpCircle className="w-3 h-3 inline mr-1" />
                  4
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
              {/* Mic Consent Card */}
              {voice.micConsentPromptOpen && (
                <div className="rounded-2xl border border-[#1B5E20] bg-white p-4 space-y-3">
                  <h3 className="text-sm font-bold text-[#1A2419]">
                    {t('voice.micPermissionTitle')}
                  </h3>
                  <p className="text-xs text-[#526050]">{t('voice.micPermissionDesc')}</p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void voice.grantMicConsentAndStart()}
                      className="flex-1 min-h-[44px] rounded-xl bg-[#1B5E20] px-3 py-2 text-xs font-bold text-white cursor-pointer"
                    >
                      {t('voice.micPermissionAllow')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        voice.dismissMicConsentPrompt();
                        voice.setRuntimeMode('typed');
                      }}
                      className="min-h-[44px] rounded-xl border border-[#E2DFD5] px-3 py-2 text-xs font-semibold text-[#1A2419] cursor-pointer"
                    >
                      {t('voice.micPermissionTypedFallback')}
                    </button>
                  </div>
                </div>
              )}

              {/* Live / PTT Control Card */}
              {voice.runtimeMode !== 'offline_grid' && (
                <div className="rounded-2xl border border-[#E2DFD5] bg-white p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#526050]">
                      {voice.copilotState === 'connecting'
                        ? t('voice.connecting')
                        : voice.copilotState === 'listening'
                          ? t('voice.listening')
                          : voice.copilotState === 'speaking'
                            ? t('voice.speaking')
                            : voice.copilotState === 'thinking'
                              ? t('voice.thinking')
                              : t('voice.ready')}
                    </span>
                    {voice.runtimeMode === 'push_to_talk' ? (
                      <button
                        type="button"
                        onClick={() =>
                          voice.pttListening ? voice.stopPushToTalk() : voice.startPushToTalk()
                        }
                        className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white cursor-pointer ${
                          voice.pttListening ? 'bg-[#C62828]' : 'bg-[#1B5E20]'
                        }`}
                      >
                        {voice.pttListening ? (
                          <MicOff className="w-4 h-4 shrink-0" />
                        ) : (
                          <Mic className="w-4 h-4 shrink-0" />
                        )}
                        <span>
                          {voice.pttListening ? t('voice.pttRecording') : t('voice.pttHoldBtn')}
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          isLiveActive ? voice.stopLiveSession() : voice.requestStartVoice()
                        }
                        className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white cursor-pointer ${
                          isLiveActive ? 'bg-[#C62828]' : 'bg-[#1B5E20]'
                        }`}
                      >
                        {isLiveActive ? (
                          <MicOff className="w-4 h-4 shrink-0" />
                        ) : (
                          <Mic className="w-4 h-4 shrink-0" />
                        )}
                        <span>
                          {isLiveActive ? t('voice.stopLiveBtn') : t('voice.startLiveBtn')}
                        </span>
                      </button>
                    )}
                  </div>

                  {/* Typed fallback form (always available) */}
                  <form onSubmit={handleTypedSubmit} className="flex gap-2">
                    <input
                      type="text"
                      value={typedInput}
                      onChange={(e) => setTypedInput(e.target.value)}
                      placeholder={t('voice.typedPlaceholder')}
                      className="flex-1 min-w-0 min-h-[44px] rounded-xl border border-[#E2DFD5] bg-[#FAF6EC] px-3 py-2 text-sm text-[#1A2419]"
                    />
                    <button
                      type="submit"
                      disabled={!typedInput.trim() || voice.copilotState === 'thinking'}
                      className="min-h-[44px] shrink-0 whitespace-nowrap inline-flex items-center gap-1 rounded-xl bg-[#1B5E20] px-4 py-2 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
                    >
                      <Send className="w-4 h-4 shrink-0" />
                      <span>{t('voice.sendTypedBtn')}</span>
                    </button>
                  </form>
                </div>
              )}

              {/* Error Banner */}
              {voice.errorBanner && (
                <div className="rounded-xl border border-[#F9A825] bg-[#F9A825]/15 px-3 py-2.5 text-xs font-semibold text-[#1A2419] flex items-center justify-between gap-2">
                  <span>{voice.errorBanner}</span>
                  <button
                    type="button"
                    onClick={voice.clearErrorBanner}
                    aria-label={t('common.dismiss')}
                    className="p-1 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Low-Confidence Editable Chip */}
              {voice.lowConfidenceText !== null && (
                <div className="rounded-xl border border-[#F9A825] bg-white p-3 space-y-2">
                  <div className="text-xs font-semibold text-[#9A6700]">
                    {t('voice.lowConfidencePrompt')}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={editedHeard}
                      onChange={(e) => setEditedHeard(e.target.value)}
                      className="flex-1 rounded-lg border border-[#E2DFD5] px-2.5 py-1.5 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        voice.clearLowConfidence();
                        void voice.submitTypedCommand(editedHeard);
                      }}
                      className="rounded-lg bg-[#1B5E20] px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                    >
                      {t('voice.editHeardApply')}
                    </button>
                  </div>
                </div>
              )}

              {/* Heard Text + Concise Assistant Reply */}
              {(voice.heardText || voice.assistantReply) && (
                <div className="rounded-2xl border border-[#E2DFD5] bg-white p-4 space-y-2">
                  {voice.heardText && (
                    <div className="text-xs text-[#526050]">
                      <strong>{t('voice.heardTextLabel')}</strong> {voice.heardText}
                    </div>
                  )}
                  {voice.assistantReply && (
                    <div className="text-sm font-semibold text-[#1A2419] indic-body">
                      {voice.assistantReply}
                    </div>
                  )}
                </div>
              )}

              {/* Tappable Option Chips (Help / Closest Alternatives / Mode Fix) */}
              {voice.optionChips.length > 0 && (
                <div className="rounded-2xl border border-[#1B5E20]/30 bg-white p-4 space-y-2.5">
                  {voice.optionsPrompt && (
                    <div className="text-xs font-bold text-[#1B5E20]">{voice.optionsPrompt}</div>
                  )}
                  <div className="grid grid-cols-1 gap-2">
                    {voice.optionChips.map((chip) => (
                      <button
                        key={chip.id}
                        type="button"
                        onClick={() => void voice.runOptionChip(chip)}
                        className="min-h-[44px] w-full rounded-xl border border-[#E2DFD5] bg-[#FAF6EC] px-3.5 py-2 text-left text-xs font-bold text-[#1A2419] hover:border-[#1B5E20] cursor-pointer"
                      >
                        {chip.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Offline / Fallback Command Grid */}
              {voice.runtimeMode === 'offline_grid' && (
                <div className="rounded-2xl border border-[#E2DFD5] bg-white p-4 space-y-3">
                  <div className="text-sm font-bold text-[#1A2419]">{t('voice.offlineGridTitle')}</div>
                  <p className="text-xs text-[#526050]">{t('voice.offlineGridDesc')}</p>
                  <div className="grid grid-cols-1 gap-2">
                    {offlineQuickTasks.map((task) => (
                      <button
                        key={task.id}
                        type="button"
                        onClick={() => void voice.executeActionById(task.id)}
                        className="min-h-[44px] rounded-xl border border-[#1B5E20]/30 bg-[#FAF6EC] px-3.5 py-2 text-left text-xs font-bold text-[#1B5E20] cursor-pointer"
                      >
                        {t(task.labelKey, { defaultValue: task.defaultLabel })}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Kisan Helpline & Agronomy Question Handoff */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  data-voice-target="voice-helpline-btn"
                  onClick={() => void voice.executeActionById('app.call_helpline')}
                  className="min-h-[44px] rounded-xl border border-[#E2DFD5] bg-white px-3 py-2 text-xs font-semibold text-[#1A2419] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Phone className="w-3.5 h-3.5 text-[#1B5E20] shrink-0" />
                  <span>1800-180-1551</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    voice.setDrawerOpen(false);
                    app.openAskMitra(voice.heardText || '');
                  }}
                  className="min-h-[44px] rounded-xl border border-[#1B5E20]/40 bg-white px-3 py-2 text-xs font-semibold text-[#1B5E20] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>{t('navAskMitra')}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Client-Enforced Confirmation Modal (Yes / No) */}
      {voice.pendingConfirmation && (
        <div className="fixed inset-0 z-[1350] flex items-center justify-center bg-black/55 p-4">
          <div
            role="alertdialog"
            aria-label={t('voice.confirmTitle')}
            className="w-full max-w-md rounded-2xl border-2 border-[#1B5E20] bg-white p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-6 h-6 text-[#9A6700] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3 className="text-lg font-bold text-[#1A2419]">{t('voice.confirmTitle')}</h3>
                <p className="text-sm font-semibold text-[#1B5E20]">
                  {voice.pendingConfirmation.actionLabel}
                </p>
              </div>
            </div>

            {voice.pendingConfirmation.readBackText && (
              <div className="rounded-xl border border-[#E2DFD5] bg-[#FAF6EC] p-3 text-sm font-semibold text-[#1A2419] break-words">
                {voice.pendingConfirmation.readBackText}
              </div>
            )}

            <p className="text-xs text-[#526050]">{t('voice.confirmSpokenHint')}</p>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => void voice.confirmPendingAction()}
                className="min-h-[52px] rounded-xl bg-[#1B5E20] px-4 py-3 text-base font-bold text-white inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Check className="w-5 h-5 shrink-0" />
                <span>{t('voice.confirmYesBtn')}</span>
              </button>
              <button
                type="button"
                onClick={voice.cancelPendingAction}
                className="min-h-[52px] rounded-xl border border-[#C62828] bg-white px-4 py-3 text-base font-bold text-[#C62828] inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <X className="w-5 h-5 shrink-0" />
                <span>{t('voice.confirmNoBtn')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Voice-Blocked Security Notice (OTP / Payment / Final Agreement) */}
      {voice.blockedNotice && (
        <div className="fixed inset-0 z-[1360] flex items-center justify-center bg-black/55 p-4">
          <div
            role="alertdialog"
            aria-label={voice.blockedNotice.title}
            className="w-full max-w-md rounded-2xl border-2 border-[#C62828] bg-white p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-start gap-3">
              <ShieldAlert className="w-6 h-6 text-[#C62828] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3 className="text-lg font-bold text-[#1A2419]">{voice.blockedNotice.title}</h3>
                <p className="text-sm text-[#526050]">{voice.blockedNotice.description}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={voice.dismissBlockedNotice}
              className="w-full min-h-[48px] rounded-xl bg-[#1A2419] px-4 py-2.5 text-sm font-bold text-white cursor-pointer"
            >
              {t('voice.showMeGotIt')}
            </button>
          </div>
        </div>
      )}

      {/* Show Me Spotlight Overlay */}
      {voice.spotlight && spotlightRect && (
        <div className="fixed inset-0 z-[1280] pointer-events-none">
          <div
            className="fixed rounded-2xl ring-4 ring-[#F9A825] shadow-[0_0_0_9999px_rgba(26,36,25,0.45)] transition-all duration-200"
            style={{
              top: spotlightRect.top,
              left: spotlightRect.left,
              width: spotlightRect.width,
              height: spotlightRect.height,
            }}
          />
          <div
            className="fixed pointer-events-auto max-w-xs rounded-2xl border-2 border-[#1B5E20] bg-white p-3.5 shadow-xl space-y-2"
            style={{
              top: Math.min(window.innerHeight - 160, spotlightRect.top + spotlightRect.height + 12),
              left: Math.min(window.innerWidth - 310, Math.max(12, spotlightRect.left)),
            }}
          >
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase text-[#1B5E20]">
              <ArrowUp className="w-4 h-4 shrink-0" />
              <span>{t('voice.showMeBadge')}</span>
            </div>
            <div className="text-sm font-bold text-[#1A2419]">{voice.spotlight.label}</div>
            {voice.spotlight.instruction && (
              <p className="text-xs text-[#526050]">{voice.spotlight.instruction}</p>
            )}
            <button
              type="button"
              onClick={voice.dismissSpotlight}
              className="w-full min-h-[38px] rounded-xl bg-[#1B5E20] px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
            >
              {t('voice.showMeGotIt')}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
