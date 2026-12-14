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

export async function analyzeSoilWithGroqVision(
  imageBase64: string,
  mimeType: string,
  mode: 'soil_photo' | 'shc_extract',
  language = 'en'
): Promise<{ result: Record<string, unknown>; modelUsed: string }> {
  const apiKey = getGroqKey();
  if (!apiKey) {
    throw new Error('GROQ_API_KEY_NOT_CONFIGURED');
  }

  const prompt =
    mode === 'soil_photo'
      ? `Analyze this soil photograph. STRICT TRUTHFULNESS: You CANNOT measure NPK, pH, or organic carbon from a photograph. Return strict JSON with keys: soilClass, texture, moistureIndicator, cracking, colour, organicMatterIndicator, confidence (0..1), plainExplanation (in language code "${language}"), limitations (array of strings).`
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
      max_tokens: 500,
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

