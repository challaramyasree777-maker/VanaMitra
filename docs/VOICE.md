# VanaMitra Voice Copilot Architecture & Limitations

## 1. Transport Ladder (Automatic Fallback)
1. **Gemini Live Ephemeral Token (`live`)**: Minting via `POST /api/voice/live-token` (or authenticated WebSocket proxy) for streaming bidirectional audio with native multi-language auto-detection.
2. **Push-to-Talk Gemini / Groq Turn (`push_to_talk` / `/api/voice/turn`)**: Captures audio or typed text and executes `runVoiceTurnFallback` with Gemini STT + function calling + TTS, automatically falling back to **Groq** (`whisper-large-v3-turbo` + `llama-3.3-70b-versatile`) when `GROQ_API_KEY` is set and Gemini is unavailable or rate-limited.
3. **Browser Web Speech (`SpeechRecognition` + `speechSynthesis`)**: When offline, unauthenticated, or when server voice turns fail, Chrome/Android `SpeechRecognition` captures speech locally in the selected language, routes through `runDeterministicFallback()`, and speaks via `speechSynthesis`.
4. **Offline Deterministic Grid (`offline_grid`)**: Instant zero-network command matching via `src/voice/search.ts` (`searchActions`, `evaluateStaticAvailability`, `matchesSpokenConfirmation`).
- Active transport is stored in `sessionStorage` (`vanamitra_voice_transport`) and surfaced in the System Console (`/system`).

## 2. Per-Utterance Language & Code-Mix Detection
- **Gemini Live**: Uses native audio understanding across `kn`, `hi`, `te`, `en`, `ta`, `mr`, `bn`, `ml` and code-mixed speech.
- **Typed / STT Transcripts**: `src/voice/languageDetect.ts` (`detectUtteranceLanguage`) detects native Unicode script ranges (`[\u0C80-\u0CFF]`, `[\u0900-\u097F]`, `[\u0C00-\u0C7F]`, `[\u0B80-\u0BFF]`, `[\u0980-\u09FF]`, `[\u0D00-\u0D7F]`) plus Romanized Indian farm terms (`maadi`, `batao`, `cheppandi`, `sollunga`, `sanga`, `bolo`, `parayu`) and forwards the detected language code to the turn handler.
- **Known Limitation (Browser `SpeechRecognition` Fallback)**: Browser `SpeechRecognition` requires a single `lang` BCP-47 hint up front and cannot auto-switch mid-utterance. When using browser `SpeechRecognition`, a visible manual language `<select>` is provided in the Voice Copilot header (`VoiceCopilotDrawer.tsx`).

## 3. Role Isolation, Safety & Confirmations
- `getContextSnapshot()` and `searchActions()` scope available actions to the active role (`farmer`, `landowner`, `company`, `admin`). Actions belonging to another role are marked `belongsToOtherMode` and cannot execute without switching role.
- Client-side `evaluateConfirmGate()` and `assessVoiceFieldSafety()` re-validate every action before execution:
  - `voice_blocked` actions (OTP/PIN entry, final agreement acceptance, final offer acceptance, payment) are blocked from voice execution and instruct the user to tap on screen.
  - Sensitive fields (`gstin`, `mobile`, `pan`, `cin`, `acreage`) require spoken/on-screen readback before saving.
- Prompt injection payloads inside untrusted text (`<system>`, `ignore previous instructions`, etc.) are stripped by `sanitizePromptInput()` and rejected by the `OPERATION CONTRACT`.

## 4. G1 Data Provenance Spoken Rule
- `getContextSnapshot().dataProvenance` supplies `mandi` and `ndvi` `source`, `asOfDate`, and G1 badge (`LIVE`, `CACHED`, `SAMPLE`, `UNAVAILABLE`). The Voice Copilot is instructed to state the source and "as of" date whenever quoting numbers, and explicitly disclose when data is `SAMPLE` or `CACHED`.

