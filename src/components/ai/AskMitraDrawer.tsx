import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Mic, MicOff, Pause, Play, RotateCcw, Send, Square, Volume2, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useApp } from '../../context/AppContext';
import { apiClient } from '../../services/apiClient';
import { useVoiceAssistant } from '../../hooks/useVoiceAssistant';

interface AskMitraStructuredResponse {
  answer: string;
  keyPoints?: string[];
  sources?: string[];
  confidence?: string;
  limitations?: string;
  nextAction?: string;
  modelUsed?: string;
  fallbackNotice?: string;
}

export const AskMitraDrawer: React.FC = () => {
  const { t } = useTranslation();
  const {
    askMitraOpen,
    closeAskMitra,
    askMitraPrefill,
    language,
    dialect,
    activeMode,
    activeScreenLabel,
    parcels,
    selectedParcelId,
    createExpertTicket,
    logFarmActivity,
    showToast,
  } = useApp();

  const voice = useVoiceAssistant(language);
  const [question, setQuestion] = useState('');
  const [simpler, setSimpler] = useState(false);
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState<AskMitraStructuredResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<'reminder' | 'escalate' | null>(null);

  useEffect(() => {
    if (askMitraPrefill) {
      setQuestion(askMitraPrefill);
    }
  }, [askMitraPrefill]);

  useEffect(() => {
    if (voice.transcript) {
      setQuestion(voice.transcript);
    }
  }, [voice.transcript]);

  if (!askMitraOpen) return null;

  const activeParcel = parcels.find((p) => p.id === selectedParcelId) || parcels[0];

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = question.trim();
    if (!trimmed) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.askMitra({
        query: trimmed,
        language,
        dialectStyle: dialect,
        mode: activeMode,
        screen: activeScreenLabel,
        parcel: activeParcel,
        simpler,
      });
      if (res?.error) {
        setError(res.error);
      } else {
        setResponse(res as AskMitraStructuredResponse);
      }
    } catch {
      setError(t('askMitra.serverError'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[1200] flex justify-end bg-black/45">
      <div
        role="dialog"
        aria-label={t('askMitra.dialogAria')}
        className="w-full max-w-lg bg-[#FAF6EC] h-full flex flex-col border-l border-[#E2DFD5]"
      >
        {/* Header */}
        <div className="bg-white border-b border-[#E2DFD5] px-5 py-4 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#1A2419]">{t('askMitra.title')}</h2>
            <div className="text-xs text-[#526050]">
              {t('askMitra.contextPrefix')}:{' '}
              {activeParcel ? `${activeParcel.name} (${activeParcel.district})` : t('askMitra.generalContext')}{' '}
              · {activeScreenLabel}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              voice.stopSpeaking();
              closeAskMitra();
            }}
            aria-label={t('askMitra.closeAria')}
            className="rounded-lg border border-[#E2DFD5] p-2 hover:bg-[#FAF6EC]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Controls */}
        <div className="bg-white/80 border-b border-[#E2DFD5] px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <label className="inline-flex items-center gap-2 font-semibold text-[#1A2419] cursor-pointer">
            <input
              type="checkbox"
              checked={simpler}
              onChange={(e) => setSimpler(e.target.checked)}
              className="h-4 w-4 accent-[#1B5E20]"
            />
            {t('askMitra.simplerLabel')}
          </label>
          <span className="text-[#526050]">
            {t('askMitra.dialectPrefix')} {dialect}
          </span>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Voice transcript confirmation & input */}
          <form onSubmit={handleSubmit} className="rounded-2xl border border-[#E2DFD5] bg-white p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#526050]">
                {t('askMitra.speakOrTypeHint', { lang: language.toUpperCase() })}
              </span>
              <button
                type="button"
                onClick={() => (voice.listening ? voice.stopListening() : voice.startListening())}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold ${
                  voice.listening ? 'bg-[#C62828] text-white' : 'bg-[#1B5E20] text-white'
                }`}
              >
                {voice.listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                {voice.listening ? t('askMitra.stopMic') : t('askMitra.tapToSpeak')}
              </button>
            </div>

            <textarea
              rows={3}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={t('askMitra.placeholder')}
              className="w-full rounded-xl border border-[#E2DFD5] px-3.5 py-2.5 text-base"
            />

            {voice.voiceError && (
              <div className="text-xs text-[#9A6700] bg-[#F9A825]/15 rounded-lg px-3 py-2">
                {voice.voiceError}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5 text-xs">
                {[t('askMitra.quickQ1'), t('askMitra.quickQ2'), t('askMitra.quickQ3')].map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => setQuestion(q)}
                    className="rounded-lg border border-[#E2DFD5] bg-[#FAF6EC] px-2.5 py-1 hover:border-[#1B5E20]"
                  >
                    {q}
                  </button>
                ))}
              </div>
              <button
                type="submit"
                disabled={loading || !question.trim()}
                className="touch-target inline-flex items-center gap-2 rounded-xl bg-[#1B5E20] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                {loading ? t('askMitra.thinking') : t('askMitra.askBtn')}
              </button>
            </div>
          </form>

          {error && (
            <div className="rounded-xl border border-[#C62828]/40 bg-white p-4 text-sm text-[#C62828]">
              {error}
            </div>
          )}

          {/* Structured Answer Card */}
          {response && (
            <div className="rounded-2xl border border-[#E2DFD5] bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-[#1B5E20]">
                  {t('askMitra.answerHeader', {
                    conf: response.confidence || t('askMitra.mediumConf'),
                  })}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => voice.speakText(response.answer)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#1B5E20] px-2.5 py-1 text-xs font-semibold text-[#1B5E20]"
                  >
                    <Volume2 className="w-3.5 h-3.5" /> {t('common.listen')}
                  </button>
                  <button
                    type="button"
                    onClick={() => voice.speakText(response.answer, true)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E2DFD5] px-2.5 py-1 text-xs font-medium text-[#1A2419]"
                  >
                    <Play className="w-3.5 h-3.5" /> {t('askMitra.keyStepsBtn')}
                  </button>
                  {voice.speaking && (
                    <>
                      <button
                        type="button"
                        onClick={voice.pauseOrResumeSpeaking}
                        className="rounded-lg border border-[#E2DFD5] p-1"
                        title={voice.paused ? t('askMitra.resumeTitle') : t('askMitra.pauseTitle')}
                      >
                        <Pause className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={voice.stopSpeaking}
                        className="rounded-lg border border-[#E2DFD5] p-1"
                        title={t('common.stop')}
                      >
                        <Square className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={voice.replayLast}
                    className="rounded-lg border border-[#E2DFD5] p-1"
                    title={t('askMitra.replayTitle')}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="indic-body text-[#1A2419] whitespace-pre-line">{response.answer}</div>

              {response.keyPoints && response.keyPoints.length > 0 && (
                <ul className="list-disc pl-5 text-sm text-[#1A2419] space-y-1">
                  {response.keyPoints.map((kp, idx) => (
                    <li key={idx}>{kp}</li>
                  ))}
                </ul>
              )}

              {response.nextAction && (
                <div className="rounded-xl bg-[#FAF6EC] border border-[#E2DFD5] p-3 text-sm">
                  <strong>{t('askMitra.recommendedNext')}</strong> {response.nextAction}
                </div>
              )}

              <div className="text-xs text-[#526050] space-y-1 border-t border-[#E2DFD5] pt-3">
                <div>
                  <strong>{t('askMitra.sourcesTitle')}</strong>{' '}
                  {(response.sources && response.sources.join(' · ')) || t('askMitra.defaultSources')}
                </div>
                <div>
                  <strong>{t('askMitra.limitationsTitle')}</strong>{' '}
                  {response.limitations || t('askMitra.defaultLimitations')}
                </div>
                {response.fallbackNotice && (
                  <div className="text-[#9A6700]">{response.fallbackNotice}</div>
                )}
              </div>

              {/* Explicit Confirmation Actions */}
              <div className="flex flex-wrap gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setConfirmAction('reminder')}
                  className="rounded-xl border border-[#1B5E20] px-3.5 py-2 text-xs font-semibold text-[#1B5E20] hover:bg-[#1B5E20]/5"
                >
                  {t('askMitra.saveToDiaryBtn')}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmAction('escalate')}
                  className="rounded-xl border border-[#9A6700] px-3.5 py-2 text-xs font-semibold text-[#9A6700] hover:bg-[#F9A825]/10"
                >
                  {t('askMitra.escalateBtn')}
                </button>
              </div>
            </div>
          )}

          {/* Explicit confirmation card before persisting */}
          {confirmAction && (
            <div className="rounded-2xl border border-[#F9A825] bg-white p-4 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-[#1A2419]">
                <AlertTriangle className="w-4 h-4 text-[#9A6700]" />
                <span>
                  {confirmAction === 'reminder'
                    ? t('askMitra.confirmDiary')
                    : t('askMitra.confirmEscalate')}
                </span>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    if (confirmAction === 'reminder') {
                      await logFarmActivity({
                        parcelId: activeParcel?.id || 'parcel_koppa_01',
                        category: 'diary',
                        title: `Mitra: ${question.slice(0, 48)}`,
                        amountInr: 0,
                        date: new Date().toISOString().slice(0, 10),
                        notes: response?.answer.slice(0, 240) || question,
                      });
                    } else {
                      await createExpertTicket(
                        `Mitra: ${question.slice(0, 50)}`,
                        response?.answer || question,
                        activeParcel?.id
                      );
                    }
                    setConfirmAction(null);
                    showToast(t('askMitra.confirmedSavedToast'));
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1B5E20] px-4 py-2 text-xs font-semibold text-white"
                >
                  <CheckCircle2 className="w-4 h-4" /> {t('askMitra.confirmSaveBtn')}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmAction(null)}
                  className="rounded-xl border border-[#E2DFD5] px-4 py-2 text-xs font-semibold text-[#526050]"
                >
                  {t('common.cancel')}
                </button>
              </div>
            </div>
          )}

          <div className="rounded-xl border border-[#E2DFD5] bg-white p-3.5 text-xs text-[#526050]">
            {t('askMitra.helplineFooter')} <strong>1800-180-1551</strong>.
          </div>
        </div>
      </div>
    </div>
  );
};

