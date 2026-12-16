import { sanitizePromptInput } from '../../src/domain/validators';

const GROQ_CHAT_URL = 'https://api.groq.com/openai/v1/chat/completions';
const GROQ_STT_URL = 'https://api.groq.com/openai/v1/audio/transcriptions';

const GROQ_CHAT_MODEL = 'llama-3.3-70b-versatile';
const GROQ_VISION_MODEL = 'meta-llama/llama-4-scout-17b-16e-instruct';
const GROQ_STT_MODEL = 'whisper-large-v3-turbo';

export function isGroqConfigured(): boolean {
  return Boolean((process.env.GROQ_API_KEY || '').trim());
}

function getGroqKey(): string {
  return (process.env.GROQ_API_KEY || '').trim();
}

export async function transcribeAudioWithGroq(
  audioBase64: string,
  mimeType = 'audio/webm',
  language = 'en'
): Promise<{ transcript: string; modelUsed: string }> {
  const apiKey = getGroqKey();
  if (!apiKey) {
    throw new Error('GROQ_API_KEY_NOT_CONFIGURED');
  }
  const buf = Buffer.from(audioBase64, 'base64');
  const ext = mimeType.includes('wav') ? 'wav' : mimeType.includes('mp4') ? 'mp4' : 'webm';
  const form = new FormData();
  form.append('file', new Blob([buf], { type: mimeType }), `audio.${ext}`);
  form.append('model', GROQ_STT_MODEL);
  if (language && language !== 'en') {
    form.append('language', language.slice(0, 2));
  }

  const res = await fetch(GROQ_STT_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`GROQ_STT_${res.status}: ${body.slice(0, 140)}`);
  }
  const json = (await res.json()) as { text?: string };
  return {
    transcript: (json.text || '').trim(),
    modelUsed: `groq:${GROQ_STT_MODEL}`,
  };
}

const GROQ_VOICE_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'perform_action',
      description: 'Execute a registered VanaMitra UI action or highlight it with Show Me.',
      parameters: {
        type: 'object',
        properties: {
          actionId: { type: 'string' },
          mode: { type: 'string', enum: ['do', 'show'] },
          params: { type: 'object' },
        },
        required: ['actionId'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'switch_mode',
      description: 'Switch active role mode (farmer, landowner, company).',
      parameters: {
        type: 'object',
        properties: { targetMode: { type: 'string', enum: ['farmer', 'landowner', 'company'] } },
        required: ['targetMode'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'set_ui_language',
      description: 'Change app language (kn, hi, te, en, ta, mr, bn, ml).',
      parameters: {
        type: 'object',
        properties: { lang: { type: 'string' } },
        required: ['lang'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'show_options',
      description: 'Show up to 4 quick tappable options in the Voice Copilot drawer.',
      parameters: {
        type: 'object',
        properties: {
          prompt: { type: 'string' },
          options: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                label: { type: 'string' },
                actionId: { type: 'string' },
              },
              required: ['label'],
            },
          },
        },
        required: ['options'],
      },
    },
  },
];

export async function runGroqVoiceTurn(params: {
  text?: string;
  audioBase64?: string;
  mimeType?: string;
  language?: string;
  systemInstruction: string;
  contextSnapshot?: Record<string, unknown>;
  history?: Array<{ role: 'user' | 'model'; text: string }>;
  resolveLookup?: (name: string, args: Record<string, unknown>) => Record<string, unknown>;
}): Promise<{
  transcript: string;
  replyText: string;
  functionCalls: Array<{ name: string; args: Record<string, unknown> }>;
  modelUsed: string;
}> {
  const apiKey = getGroqKey();
  if (!apiKey) {
    throw new Error('GROQ_API_KEY_NOT_CONFIGURED');
  }

  let safeText = params.text ? sanitizePromptInput(params.text, 800) : '';
  let transcript = safeText;

  if (params.audioBase64 && !safeText) {
    const stt = await transcribeAudioWithGroq(
      params.audioBase64,
      params.mimeType || 'audio/webm',
      params.language || 'en'
    );
    transcript = stt.transcript;
    safeText = sanitizePromptInput(stt.transcript, 800);
  }

  const messages: Array<Record<string, unknown>> = [
    {
      role: 'system',
      content: `${params.systemInstruction}\n\nAVAILABLE ACTIONS SNAPSHOT:\n${JSON.stringify(
        params.contextSnapshot?.availableActionsHere || [],
        null,
        2
      )}`,
    },
    ...(params.history || []).slice(-6).map((h) => ({
      role: h.role === 'model' ? 'assistant' : 'user',
      content: sanitizePromptInput(h.text, 400),
    })),
    {
      role: 'user',
      content: safeText || 'Help me navigate VanaMitra.',
    },
  ];

  const res = await fetch(GROQ_CHAT_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: GROQ_CHAT_MODEL,
      messages,
      tools: GROQ_VOICE_TOOLS,
      tool_choice: 'auto',
      temperature: 0.2,
      max_tokens: 300,
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`GROQ_CHAT_${res.status}: ${body.slice(0, 140)}`);
  }

  const json = (await res.json()) as {
    choices?: Array<{
      message?: {
        content?: string | null;
        tool_calls?: Array<{ function?: { name?: string; arguments?: string } }>;
      };
    }>;
  };
  const msg = json.choices?.[0]?.message;
  const functionCalls: Array<{ name: string; args: Record<string, unknown> }> = [];
  for (const tc of msg?.tool_calls || []) {
    const name = tc.function?.name || '';
    if (!name) continue;
    let args: Record<string, unknown> = {};
    try {
      args = tc.function?.arguments ? (JSON.parse(tc.function.arguments) as Record<string, unknown>) : {};
    } catch {
      args = {};
    }
    functionCalls.push({ name, args });
  }

  return {
    transcript,
    replyText: (msg?.content || '').trim(),
    functionCalls,
    modelUsed: `groq:${GROQ_CHAT_MODEL}`,
  };
}

export interface RegionalSoilContextInput {
  ph?: number;
  clayPct?: number;
  sandPct?: number;
  organicCarbonGkg?: number;
  soilTempC?: number;
  soilMoisture0to1cm?: number;
  soilMoisture3to9cm?: number;
  locationLabel?: string;
}

export function formatRegionalSoilContextNote(ctx?: RegionalSoilContextInput): string {
  if (!ctx) return '';
  const parts: string[] = [];
  if (ctx.locationLabel) parts.push(`Location: ${ctx.locationLabel}`);
  if (typeof ctx.ph === 'number') parts.push(`Regional SoilGrids pH: ${ctx.ph}`);
  if (typeof ctx.clayPct === 'number') parts.push(`Clay: ${ctx.clayPct}%`);
  if (typeof ctx.sandPct === 'number') parts.push(`Sand: ${ctx.sandPct}%`);
  if (typeof ctx.organicCarbonGkg === 'number') parts.push(`Organic Carbon: ${ctx.organicCarbonGkg} g/kg`);
  if (typeof ctx.soilTempC === 'number') parts.push(`Live Surface Soil Temp: ${ctx.soilTempC} C`);
  if (typeof ctx.soilMoisture0to1cm === 'number') parts.push(`Live Topsoil Moisture (0-1cm): ${ctx.soilMoisture0to1cm} m3/m3`);
  if (typeof ctx.soilMoisture3to9cm === 'number') parts.push(`Live Rootzone Moisture (3-9cm): ${ctx.soilMoisture3to9cm} m3/m3`);
  if (parts.length === 0) return '';
  return `\nREGIONAL BASELINE TELEMETRY (ISRIC SoilGrids + Open-Meteo, 250m grid — NOT a lab test for this exact plot, use only to cross-check visual soil traits and moisture): ${parts.join(' | ')}.`;
}

export async function analyzeSoilWithGroqVision(
  imageBase64: string,
  mimeType: string,
  mode: 'soil_photo' | 'shc_extract',
  language = 'en',
  regionalSoilContext?: RegionalSoilContextInput
): Promise<{ result: Record<string, unknown>; modelUsed: string }> {
  const apiKey = getGroqKey();
  if (!apiKey) {
    throw new Error('GROQ_API_KEY_NOT_CONFIGURED');
  }

  const regionalNote = mode === 'soil_photo' ? formatRegionalSoilContextNote(regionalSoilContext) : '';
  const prompt =
    mode === 'soil_photo'
      ? `Analyze this soil photograph.${regionalNote} STRICT TRUTHFULNESS: You CANNOT measure exact plot NPK or pH from a photograph alone; if regional SoilGrids/Open-Meteo telemetry is provided, clearly distinguish regional baseline vs visual observation and advise a Soil Health Card lab test. Return strict JSON with keys: soilClass, texture, moistureIndicator, cracking, colour, organicMatterIndicator, confidence (0..1), plainExplanation (in language code "${language}"), limitations (array of strings).`
      : `Extract Soil Health Card lab values from this photo. Return strict JSON with keys: labName, sampleDate, ph, ec, organicCarbonPct, nitrogenKgHa, phosphorusKgHa, potassiumKgHa.`;

  const res = await fetch(GROQ_CHAT_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: GROQ_VISION_MODEL,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: prompt },
            { type: 'image_url', image_url: { url: `data:${mimeType};base64,${imageBase64}` } },
          ],
        },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.1,
      max_tokens: 550,
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`GROQ_VISION_${res.status}: ${body.slice(0, 140)}`);
  }

  const json = (await res.json()) as {
    choices?: Array<{ message?: { content?: string | null } }>;
  };
  const content = json.choices?.[0]?.message?.content || '{}';
  return {
    result: JSON.parse(content) as Record<string, unknown>,
    modelUsed: `groq:${GROQ_VISION_MODEL}`,
  };
}

export async function runGroqAskMitra(params: {
  systemInstruction: string;
  query: string;
}): Promise<{ answer: string; modelUsed: string }> {
  const apiKey = getGroqKey();
  if (!apiKey) {
    throw new Error('GROQ_API_KEY_NOT_CONFIGURED');
  }
  const res = await fetch(GROQ_CHAT_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: GROQ_CHAT_MODEL,
      messages: [
        { role: 'system', content: params.systemInstruction },
        { role: 'user', content: params.query },
      ],
      temperature: 0.2,
      max_tokens: 450,
    }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`GROQ_CHAT_${res.status}: ${body.slice(0, 140)}`);
  }
  const json = (await res.json()) as {
    choices?: Array<{ message?: { content?: string | null } }>;
  };
  const answer = (json.choices?.[0]?.message?.content || '').trim();
  if (!answer) {
    throw new Error('GROQ_EMPTY_RESPONSE');
  }
  return { answer, modelUsed: `groq:${GROQ_CHAT_MODEL}` };
}

export async function analyzeCropDiseaseWithGroqVision(
  imageBase64: string,
  mimeType: string,
  cropName: string,
  language = 'en'
): Promise<{ parsed: Record<string, unknown>; modelUsed: string }> {
  const apiKey = getGroqKey();
  if (!apiKey) {
    throw new Error('GROQ_API_KEY_NOT_CONFIGURED');
  }
  const prompt = `Inspect this crop leaf/plant photo for "${cropName}".
Write ALL string values strictly in language code "${language}" while keeping JSON keys in English.
STRICT TRUTHFULNESS RULES:
1. Visual photos cannot confirm lab pathology; list possibilities clearly with uncertainty.
2. NEVER prescribe chemical pesticide dosages. Refer farmer to product label, nearest KVK, or Kisan Call Centre 1800-180-1551.
Return strict JSON with keys: possibleIssue (string), visibleEvidence (array of strings), alternativeCauses (array of strings), safeImmediateSteps (array of strings), preventionAndIpm (array of strings), confidence (number 0..1), escalateToExpert (boolean).`;

  const res = await fetch(GROQ_CHAT_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: GROQ_VISION_MODEL,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: prompt },
            { type: 'image_url', image_url: { url: `data:${mimeType};base64,${imageBase64}` } },
          ],
        },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.15,
      max_tokens: 600,
    }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`GROQ_VISION_${res.status}: ${body.slice(0, 140)}`);
  }
  const json = (await res.json()) as {
    choices?: Array<{ message?: { content?: string | null } }>;
  };
  const content = json.choices?.[0]?.message?.content || '{}';
  return {
    parsed: JSON.parse(content) as Record<string, unknown>,
    modelUsed: `groq:${GROQ_VISION_MODEL}`,
  };
}

export async function translateWithGroq(
  text: string,
  fromLang: string,
  toLang: string
): Promise<string> {
  const apiKey = getGroqKey();
  if (!apiKey) {
    throw new Error('GROQ_API_KEY_NOT_CONFIGURED');
  }
  const res = await fetch(GROQ_CHAT_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: GROQ_CHAT_MODEL,
      messages: [
        {
          role: 'system',
          content: `Translate the user's agricultural/land-partnership text from "${fromLang}" into language code "${toLang}". Never alter numbers, currency amounts (₹), percentages, acres, or dates. Output ONLY the translated text.`,
        },
        { role: 'user', content: text },
      ],
      temperature: 0.1,
      max_tokens: 700,
    }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`GROQ_TRANSLATE_${res.status}: ${body.slice(0, 140)}`);
  }
  const json = (await res.json()) as {
    choices?: Array<{ message?: { content?: string | null } }>;
  };
  return (json.choices?.[0]?.message?.content || text).trim();
}

export async function translateBatchWithGroq(
  items: Array<{ id: string; text: string }>,
  toLang: string
): Promise<Record<string, string>> {
  const apiKey = getGroqKey();
  if (!apiKey) {
    throw new Error('GROQ_API_KEY_NOT_CONFIGURED');
  }
  const res = await fetch(GROQ_CHAT_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: GROQ_CHAT_MODEL,
      messages: [
        {
          role: 'system',
          content: `Translate each item's "text" field into language code "${toLang}". Never modify numbers or currency amounts. Return strict JSON: {"items":[{"id":"...","translatedText":"..."}]}.`,
        },
        { role: 'user', content: JSON.stringify(items) },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.1,
      max_tokens: 900,
    }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`GROQ_BATCH_TRANSLATE_${res.status}: ${body.slice(0, 140)}`);
  }
  const json = (await res.json()) as {
    choices?: Array<{ message?: { content?: string | null } }>;
  };
  const parsed = JSON.parse(json.choices?.[0]?.message?.content || '{}') as {
    items?: Array<{ id: string; translatedText: string }>;
  };
  const map: Record<string, string> = {};
  for (const row of parsed.items || []) {
    if (row.id && row.translatedText) map[row.id] = row.translatedText;
  }
  return map;
}

export async function generateAgreementWithGroq(params: {
  parcelName: string;
  areaAcres: number;
  district: string;
  state: string;
  arrangementType: string;
  amountPerAcreInr: number;
  durationMonths: number;
  localLang: string;
}): Promise<{ englishDraft: string; localDraft: string; modelUsed: string }> {
  const apiKey = getGroqKey();
  if (!apiKey) {
    throw new Error('GROQ_API_KEY_NOT_CONFIGURED');
  }
  const prompt = `Draft a clear, plain-language non-binding agricultural partnership summary in BOTH Simple Indian English ("englishDraft") AND language code "${params.localLang}" ("localDraft") for:
- Parcel: ${params.parcelName}, ${params.areaAcres} acres, ${params.district}, ${params.state}
- Arrangement: ${params.arrangementType}
- Financial terms: ₹${params.amountPerAcreInr} per acre, ${params.durationMonths} months
Include sections: Parties, Parcel & Permitted Use, Financial Terms & Schedule, Responsibilities, Dispute & Exit, and the State Lease Law Disclaimer.
Return strict JSON with keys: englishDraft, localDraft.`;

  const res = await fetch(GROQ_CHAT_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: GROQ_CHAT_MODEL,
      messages: [{ role: 'user', content: prompt }],
      response_format: { type: 'json_object' },
      temperature: 0.2,
      max_tokens: 1200,
    }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`GROQ_AGREEMENT_${res.status}: ${body.slice(0, 140)}`);
  }
  const json = (await res.json()) as {
    choices?: Array<{ message?: { content?: string | null } }>;
  };
  const parsed = JSON.parse(json.choices?.[0]?.message?.content || '{}') as {
    englishDraft?: string;
    localDraft?: string;
  };
  return {
    englishDraft: parsed.englishDraft || '',
    localDraft: parsed.localDraft || '',
    modelUsed: `groq:${GROQ_CHAT_MODEL}`,
  };
}

