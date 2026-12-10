import { useCallback, useRef, useState } from 'react';
import { apiClient } from '../services/apiClient';
import { SUPPORTED_LANGUAGES } from '../i18n';
import { LanguageCode } from '../domain/types';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function useVoiceAssistant(language: LanguageCode) {
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [paused, setPaused] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [audioSourceNote, setAudioSourceNote] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recChunksRef = useRef<Blob[]>([]);
  const lastSpokenTextRef = useRef<string>('');

  const langInfo = SUPPORTED_LANGUAGES.find((l) => l.code === language) || SUPPORTED_LANGUAGES[0];

  const stopSpeaking = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
    setPaused(false);
  }, []);

  const pauseOrResumeSpeaking = useCallback(() => {
    if (audioRef.current) {
      if (audioRef.current.paused) {
        audioRef.current.play();
        setPaused(false);
      } else {
        audioRef.current.pause();
        setPaused(true);
      }
      return;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
        setPaused(false);
      } else {
        window.speechSynthesis.pause();
        setPaused(true);
      }
    }
  }, []);

  const speakText = useCallback(
    async (text: string, keyStepsOnly = false) => {
      stopSpeaking();
      const trimmed = keyStepsOnly
        ? text
            .split(/[.।\n]+/)
            .filter((s) => s.trim().length > 6)
            .slice(0, 3)
            .join('. ')
        : text;
      if (!trimmed.trim()) return;

      lastSpokenTextRef.current = trimmed;
      setVoiceError(null);
      setSpeaking(true);

      // Prefer Gemini TTS first, fall back cleanly to Web Speech API, else text notice
      try {
        const res = await apiClient.fetchTtsAudio(trimmed, langInfo.englishName);
        if (res?.audioBase64) {
          const mime = res.mimeType || 'audio/wav';
          const audio = new Audio(`data:${mime};base64,${res.audioBase64}`);
          audioRef.current = audio;
          setAudioSourceNote('Gemini Native Voice');
          audio.onended = () => {
            setSpeaking(false);
            setPaused(false);
          };
          audio.onerror = () => {
            setSpeaking(false);
          };
          await audio.play();
          return;
        }
      } catch {
        // Fall through to Web Speech API
      }

      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          const utter = new SpeechSynthesisUtterance(trimmed);
          utter.lang = langInfo.speechLocale;
          utter.rate = 0.92;
          utter.onend = () => {
            setSpeaking(false);
            setPaused(false);
          };
          utter.onerror = () => {
            setSpeaking(false);
            setVoiceError('Device browser voice could not play this script; read the highlighted text card.');
          };
          setAudioSourceNote('Browser Speech Voice');
          window.speechSynthesis.speak(utter);
          return;
        } catch {
          // Fall through
        }
      }

      setSpeaking(false);
      setAudioSourceNote(null);
      setVoiceError('Audio playback is not supported on this browser; text summary shown.');
    },
    [langInfo.englishName, langInfo.speechLocale, stopSpeaking]
  );

  const replayLast = useCallback(() => {
    if (lastSpokenTextRef.current) {
      speakText(lastSpokenTextRef.current);
    }
  }, [speakText]);

  const startMediaRecorderFallback = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setListening(false);
      setVoiceError('Microphone recording is unsupported in this browser; please type your question below.');
      return;
    }

    navigator.mediaDevices
      .getUserMedia({ audio: true })
      .then((stream) => {
        mediaStreamRef.current = stream;
        recChunksRef.current = [];
        const recorder = new MediaRecorder(stream);
        mediaRecorderRef.current = recorder;

        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) recChunksRef.current.push(ev.data);
        };

        recorder.onstop = async () => {
          for (const tr of stream.getTracks()) tr.stop();
          mediaStreamRef.current = null;
          mediaRecorderRef.current = null;
          setListening(false);

          const blob = new Blob(recChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
          if (blob.size < 350) return;

          try {
            const buf = await blob.arrayBuffer();
            const bytes = new Uint8Array(buf);
            let binary = '';
            const chunk = 0x8000;
            for (let i = 0; i < bytes.length; i += chunk) {
              binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
            }
            const audioBase64 = btoa(binary);
            const res = await apiClient.transcribeAudio(audioBase64, blob.type || 'audio/webm', language);
            if (res.transcript) {
              setTranscript(res.transcript);
              setVoiceError(null);
            } else {
              setVoiceError('Could not catch speech clearly; please speak closer or type below.');
            }
          } catch {
            setVoiceError('Voice transcription failed right now; please type below.');
          }
        };

        setVoiceError(null);
        setListening(true);
        recorder.start();
      })
      .catch(() => {
        setListening(false);
        setVoiceError('Could not access microphone. Check browser permissions or type below.');
      });
  }, [language]);

  const startListening = useCallback(() => {
    setVoiceError(null);
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const Rec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Rec) {
      startMediaRecorderFallback();
      return;
    }

    let gotResult = false;
    try {
      const rec = new Rec();
      rec.lang = langInfo.speechLocale;
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (event) => {
        gotResult = true;
        const text = event.results?.[0]?.[0]?.transcript || '';
        setTranscript(text);
        setListening(false);
      };
      rec.onerror = (ev) => {
        const errType = ev.error || '';
        if (!gotResult && (errType === 'network' || errType === 'service-not-allowed' || errType === 'not-allowed' || errType === 'audio-capture' || errType === 'aborted' || !errType)) {
          startMediaRecorderFallback();
          return;
        }
        setListening(false);
        setVoiceError(`Voice capture error (${errType || 'mic unavailable'}). Please edit text or retry.`);
      };
      rec.onend = () => {
        if (!mediaRecorderRef.current) {
          setListening(false);
        }
      };
      recognitionRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      startMediaRecorderFallback();
    }
  }, [langInfo.speechLocale, startMediaRecorderFallback]);

  const stopListening = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setListening(false);
  }, []);

  return {
    listening,
    speaking,
    paused,
    transcript,
    setTranscript,
    voiceError,
    audioSourceNote,
    startListening,
    stopListening,
    speakText,
    pauseOrResumeSpeaking,
    replayLast,
    stopSpeaking,
  };
}
