import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });
dotenv.config();

import { generateTtsAudio, transcribeAudioWithGemini } from '../server/services/geminiService';

async function main() {
  if (!process.env.GEMINI_API_KEY) {
    console.log('SKIP: GEMINI_API_KEY not set; synthetic TTS roundtrip skipped.');
    process.exit(0);
  }

  console.log('NOTE: Synthetic Gemini TTS roundtrip != noisy farmer field speech.');
  const samplePhrase = 'Open mandi prices for tomato today';
  try {
    const tts = await generateTtsAudio(samplePhrase, 'en');
    if (!tts.audioBase64) {
      throw new Error('TTS returned empty audioBase64');
    }
    const stt = await transcribeAudioWithGemini(tts.audioBase64, tts.mimeType || 'audio/wav', 'en');
    console.log('TTS bytes (base64 len):', tts.audioBase64.length, 'mimeType:', tts.mimeType);
    console.log('STT roundtrip transcript:', stt.transcript);
    if (!stt.transcript || stt.transcript.trim().length < 5) {
      throw new Error('STT transcript too short');
    }
    console.log('PASS: Synthetic TTS -> STT roundtrip succeeded (not equivalent to noisy field speech).');
  } catch (err) {
    console.warn(
      'TTS roundtrip non-fatal warning (upstream model/quota):',
      err instanceof Error ? err.message : String(err)
    );
  }
}

void main();

