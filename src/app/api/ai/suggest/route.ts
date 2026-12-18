import { NextRequest, NextResponse } from 'next/server';
import { getSettings } from '@/lib/storage';
import { AiProvider } from '@/types';

interface SuggestContext {
  tempat?: string;
  user?: string;
  kendala?: string;
  tindakan?: string;
  tanggal?: string;
  sekolah?: string;
  tempatPkl?: string;
}

interface ParsedAiJson {
  formal: string;
  detailed: string;
  bulletPoints: string;
  concise: string;
}

const PROVIDER_DEFAULTS: Record<string, { url: string; defaultModel: string; label: string }> = {
  openai: {
    url: 'https://api.openai.com/v1/chat/completions',
    defaultModel: 'gpt-4o-mini',
    label: 'ChatGPT (OpenAI)'
  },
  gemini: {
    url: 'https://generativelanguage.googleapis.com/v1beta/models',
    defaultModel: 'gemini-2.0-flash',
    label: 'Google Gemini'
  },
  groq: {
    url: 'https://api.groq.com/openai/v1/chat/completions',
    defaultModel: 'llama-3.3-70b-versatile',
    label: 'Groq AI'
  },
  openrouter: {
    url: 'https://openrouter.ai/api/v1/chat/completions',
    defaultModel: 'openai/gpt-4o-mini',
    label: 'OpenRouter'
  },
  pollinations: {
    url: 'https://text.pollinations.ai/openai',
    defaultModel: 'openai',
    label: 'Pollinations AI'
  }
};

function detectProviderFromKey(key: string): AiProvider | null {
  if (!key) return null;
  if (key.startsWith('sk-or-')) return 'openrouter';
  if (key.startsWith('gsk_')) return 'groq';
  if (key.startsWith('AIza')) return 'gemini';
  if (key.startsWith('sk-')) return 'openai';
  return null;
}

function extractJsonObject(rawText: string): ParsedAiJson | null {
  if (!rawText) return null;
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const candidates = [cleaned];
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    candidates.push(cleaned.slice(firstBrace, lastBrace + 1));
  }

  for (const candidate of candidates) {
    try {
      const obj = JSON.parse(candidate);
      const formal = String(obj.formal || obj.standar || obj.deskripsi || '').trim();
      const detailed = String(obj.detailed || obj.detail || obj.teknis || '').trim();
      let bulletPoints = obj.bulletPoints || obj.poin || obj.bullets || '';
      if (Array.isArray(bulletPoints)) {
        bulletPoints = bulletPoints.map((p: string) => (p.trim().startsWith('-') ? p.trim() : `- ${p.trim()}`)).join('\n');
      } else {
        bulletPoints = String(bulletPoints).trim();
      }
      const concise = String(obj.concise || obj.ringkas || obj.operational || '').trim();

      if (formal || detailed || bulletPoints || concise) {
        return {
          formal: formal || detailed || concise,
          detailed: detailed || formal || concise,
          bulletPoints: bulletPoints || `- ${formal || concise}`,
          concise: concise || formal
        };
      }
    } catch {
      // Try next candidate
    }
  }
  return null;
}

function buildPrompts(
  text: string,
  context: SuggestContext,
  instruction: string,
  customPersona: string,
  mode: string,
  previousSuggestions?: Partial<ParsedAiJson>
) {
  const isRegenerate = mode === 'regenerate';

  const systemPrompt = `Anda adalah asisten AI cerdas (setara ChatGPT) yang ahli membantu siswa Praktik Kerja Lapangan (PKL) menyusun logbook / laporan kegiatan harian kerja dalam Bahasa Indonesia yang baku, natural, logis, dan profesional.

PRINSIP UTAMA:
1. BERPIKIR KONTEKSTUAL & MANDIRI: Pahami maksud di balik catatan singkat atau bahasa santai user. Jangan gunakan kalimat template kaku yang mengabaikan detail user.
2. PERTAHANKAN SEMUA DETAIL SPESIFIK: Jika user menyebut nama orang/PIC (mis. "Bu Sinta", "Mas Angga"), divisi/lokasi (mis. "Keuangan", "Ruang Server"), merek/aplikasi (mis. "SAP", "FortiGate", "MikroTik", "Epson L3210"), gejala masalah, atau angka/versi, WAJIB sertakan secara alami ke dalam kalimat.
3. PENJELASAN YANG CERDAS & MASUK AKAL: Kembangkan konteks teknis dan tujuan operasionalnya secara realistis (mengapa pekerjaan itu dilakukan, proses pengecekan/tindakannya, dan manfaatnya), tanpa mengarang fakta spesifik yang bertentangan dengan input user.
4. VARIASI BERAGAM: Hasilkan 4 pilihan gaya penulisan yang benar-benar berbeda struktur kalimat dan kedalamannya agar user bisa memilih yang paling pas.${customPersona ? `\n5. GAYA KHUSUS DARI USER: ${customPersona}` : ''}`;

  const contextLines: string[] = [];
  if (context.tempatPkl) contextLines.push(`- Instansi / Tempat PKL: ${context.tempatPkl}`);
  if (context.sekolah) contextLines.push(`- Asal Sekolah: ${context.sekolah}`);
  if (context.tempat) contextLines.push(`- Ruangan / Lokasi Tugas: ${context.tempat}`);
  if (context.user && context.user !== 'Staf IT') contextLines.push(`- User / PIC Terkait: ${context.user}`);
  if (context.kendala && context.kendala !== '-') contextLines.push(`- Kendala Awal: ${context.kendala}`);
  if (context.tindakan && context.tindakan !== '-') contextLines.push(`- Tindakan yang Dicatat: ${context.tindakan}`);

  const regenerateHint = isRegenerate
    ? `\nPERMINTAAN REGENERATE: User meminta variasi BARU yang segar! Gunakan pilihan kata, pembukaan kalimat, dan sudut pandang yang berbeda dari hasil sebelumnya:${previousSuggestions ? `\nSebelumnya: ${JSON.stringify(previousSuggestions)}` : ''}`
    : '';

  const userPrompt = `Catatan singkat kegiatan dari siswa:
"${text}"

${contextLines.length > 0 ? `Konteks formulir saat ini:\n${contextLines.join('\n')}` : ''}
${instruction ? `\nInstruksi tambahan dari user: "${instruction}"` : ''}
${regenerateHint}

Hasilkan respon HANYA berupa JSON valid (tanpa markdown \`\`\` atau teks di luar JSON) dengan 4 properti berikut:
{
  "formal": "Pilihan 1 (Standar Laporan): 1-2 kalimat formal baku yang menjelaskan kegiatan beserta konteks/tujuannya secara mengalir dan profesional.",
  "detailed": "Pilihan 2 (Detail Teknis & Hasil): Penjelasan komprehensif mencakup proses pengecekan/eksekusi teknis, pengujian, serta hasil akhirnya.",
  "bulletPoints": "Pilihan 3 (Format Poin Rinci): 2 sampai 4 poin spesifik kegiatan menggunakan awalan '- ' dipisah dengan \\n.",
  "concise": "Pilihan 4 (Ringkas & Padat): 1 kalimat efektif, langsung ke inti pekerjaan, tetap baku untuk tabel logbook."
}`;

  return { systemPrompt, userPrompt };
}

async function callOpenAiCompatible(
  url: string,
  apiKey: string,
  model: string,
  systemPrompt: string,
  userPrompt: string,
  temperature: number,
  extraHeaders: Record<string, string> = {}
): Promise<{ text: string; modelUsed: string }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);

  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...extraHeaders
    };
    if (apiKey) {
      headers['Authorization'] = `Bearer ${apiKey}`;
    }

    const res = await fetch(url, {
      method: 'POST',
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        model,
        temperature,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ]
      })
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      throw new Error(`HTTP ${res.status}: ${errBody.slice(0, 200)}`);
    }

    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content;
    if (!content) {
      throw new Error('Respons AI kosong atau format tidak dikenali.');
    }
    return { text: content, modelUsed: data?.model || model };
  } finally {
    clearTimeout(timeout);
  }
}

async function callGemini(
  apiKey: string,
  model: string,
  systemPrompt: string,
  userPrompt: string,
  temperature: number
): Promise<{ text: string; modelUsed: string }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);

  try {
    const targetModel = model || PROVIDER_DEFAULTS.gemini.defaultModel;
    const url = `${PROVIDER_DEFAULTS.gemini.url}/${encodeURIComponent(targetModel)}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: {
          temperature,
          responseMimeType: 'application/json'
        }
      })
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      throw new Error(`Gemini HTTP ${res.status}: ${errBody.slice(0, 200)}`);
    }

    const data = await res.json();
    const content = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!content) {
      throw new Error('Respons Gemini kosong.');
    }
    return { text: content, modelUsed: targetModel };
  } finally {
    clearTimeout(timeout);
  }
}

async function executeProviderCall(
  provider: AiProvider,
  apiKey: string,
  model: string,
  customBaseUrl: string,
  systemPrompt: string,
  userPrompt: string,
  temperature: number
): Promise<{ parsed: ParsedAiJson; providerLabel: string; modelUsed: string; source: AiProvider }> {
  if (provider === 'gemini') {
    if (!apiKey) throw new Error('API Key Google Gemini belum diisi.');
    const chosenModel = model || PROVIDER_DEFAULTS.gemini.defaultModel;
    const { text, modelUsed } = await callGemini(apiKey, chosenModel, systemPrompt, userPrompt, temperature);
    const parsed = extractJsonObject(text);
    if (!parsed) throw new Error('Gagal mem-parsing output JSON dari Gemini.');
    return { parsed, providerLabel: PROVIDER_DEFAULTS.gemini.label, modelUsed, source: 'gemini' };
  }

  if (provider === 'openai') {
    if (!apiKey) throw new Error('API Key OpenAI (ChatGPT) belum diisi.');
    const chosenModel = model || PROVIDER_DEFAULTS.openai.defaultModel;
    const { text, modelUsed } = await callOpenAiCompatible(
      PROVIDER_DEFAULTS.openai.url,
      apiKey,
      chosenModel,
      systemPrompt,
      userPrompt,
      temperature
    );
    const parsed = extractJsonObject(text);
    if (!parsed) throw new Error('Gagal mem-parsing output JSON dari OpenAI.');
    return { parsed, providerLabel: PROVIDER_DEFAULTS.openai.label, modelUsed, source: 'openai' };
  }

  if (provider === 'groq') {
    if (!apiKey) throw new Error('API Key Groq belum diisi.');
    const chosenModel = model || PROVIDER_DEFAULTS.groq.defaultModel;
    const { text, modelUsed } = await callOpenAiCompatible(
      PROVIDER_DEFAULTS.groq.url,
      apiKey,
      chosenModel,
      systemPrompt,
      userPrompt,
      temperature
    );
    const parsed = extractJsonObject(text);
    if (!parsed) throw new Error('Gagal mem-parsing output JSON dari Groq.');
    return { parsed, providerLabel: PROVIDER_DEFAULTS.groq.label, modelUsed, source: 'groq' };
  }

  if (provider === 'openrouter') {
    if (!apiKey) throw new Error('API Key OpenRouter belum diisi.');
    const chosenModel = model || PROVIDER_DEFAULTS.openrouter.defaultModel;
    const { text, modelUsed } = await callOpenAiCompatible(
      PROVIDER_DEFAULTS.openrouter.url,
      apiKey,
      chosenModel,
      systemPrompt,
      userPrompt,
      temperature,
      {
        'HTTP-Referer': 'https://pkl-task-tracker.local',
        'X-Title': 'PKL Task Tracker AI'
      }
    );
    const parsed = extractJsonObject(text);
    if (!parsed) throw new Error('Gagal mem-parsing output JSON dari OpenRouter.');
    return { parsed, providerLabel: PROVIDER_DEFAULTS.openrouter.label, modelUsed, source: 'openrouter' };
  }

  if (provider === 'custom') {
    if (!customBaseUrl) throw new Error('Base URL Custom AI belum diisi.');
    const endpoint = customBaseUrl.endsWith('/chat/completions')
      ? customBaseUrl
      : `${customBaseUrl.replace(/\/+$/, '')}/chat/completions`;
    const chosenModel = model || 'gpt-4o-mini';
    const { text, modelUsed } = await callOpenAiCompatible(
      endpoint,
      apiKey,
      chosenModel,
      systemPrompt,
      userPrompt,
      temperature
    );
    const parsed = extractJsonObject(text);
    if (!parsed) throw new Error('Gagal mem-parsing output JSON dari Custom AI.');
    return { parsed, providerLabel: 'Custom AI', modelUsed, source: 'custom' };
  }

  // Pollinations (free community or gen.pollinations.ai with key)
  const pollUrl = apiKey ? 'https://gen.pollinations.ai/v1/chat/completions' : PROVIDER_DEFAULTS.pollinations.url;
  const pollModel = model || (apiKey ? 'openai/gpt-5.4-nano' : 'openai');
  const { text, modelUsed } = await callOpenAiCompatible(
    pollUrl,
    apiKey,
    pollModel,
    systemPrompt,
    userPrompt,
    temperature
  );
  const parsed = extractJsonObject(text);
  if (!parsed) throw new Error('Gagal mem-parsing output JSON dari Pollinations AI.');
  return { parsed, providerLabel: PROVIDER_DEFAULTS.pollinations.label, modelUsed, source: 'pollinations' };
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      action = 'suggest',
      text = '',
      context = {},
      instruction = '',
      mode = 'generate',
      previousSuggestions,
      overrideProvider,
      overrideModel,
      testConfig
    } = body;

    const settings = getSettings();
    const savedAi = settings.ai || {
      provider: 'auto' as AiProvider,
      apiKey: '',
      model: '',
      customBaseUrl: '',
      customPersona: ''
    };

    const fullContext: SuggestContext = {
      sekolah: settings.profile?.sekolah,
      tempatPkl: settings.profile?.tempatPkl,
      ...context
    };

    const effectiveProvider: AiProvider = (testConfig?.provider || overrideProvider || savedAi.provider || 'auto') as AiProvider;
    const rawKeyInput = testConfig?.apiKey && !String(testConfig.apiKey).includes('•')
      ? String(testConfig.apiKey).trim()
      : savedAi.apiKey || '';
    const effectiveModel = String(testConfig?.model ?? overrideModel ?? savedAi.model ?? '').trim();
    const effectiveBaseUrl = String(testConfig?.customBaseUrl ?? savedAi.customBaseUrl ?? '').trim();
    const effectivePersona = String(testConfig?.customPersona ?? savedAi.customPersona ?? '').trim();

    const inputText = action === 'test'
      ? (text || 'install sap dan cek wifi di ruang keuangan untuk bu sinta')
      : String(text || '').trim();

    if (!inputText && !instruction) {
      return NextResponse.json({ success: false, error: 'Teks atau instruksi wajib diisi.' }, { status: 400 });
    }

    const { systemPrompt, userPrompt } = buildPrompts(
      inputText || 'Membantu kegiatan operasional IT harian',
      fullContext,
      String(instruction || '').trim(),
      effectivePersona,
      mode,
      previousSuggestions
    );

    const temperature = mode === 'regenerate' ? 0.85 : 0.6;

    const attempts: Array<{ provider: AiProvider; apiKey: string; model: string; baseUrl: string }> = [];

    if (effectiveProvider !== 'auto') {
      let envFallbackKey = '';
      if (!rawKeyInput) {
        if (effectiveProvider === 'openai') envFallbackKey = process.env.OPENAI_API_KEY || '';
        else if (effectiveProvider === 'gemini') envFallbackKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '';
        else if (effectiveProvider === 'groq') envFallbackKey = process.env.GROQ_API_KEY || '';
        else if (effectiveProvider === 'openrouter') envFallbackKey = process.env.OPENROUTER_API_KEY || '';
      }
      attempts.push({
        provider: effectiveProvider,
        apiKey: rawKeyInput || envFallbackKey,
        model: effectiveModel,
        baseUrl: effectiveBaseUrl
      });
    } else {
      if (rawKeyInput) {
        const guessed = detectProviderFromKey(rawKeyInput) || 'openai';
        attempts.push({ provider: guessed, apiKey: rawKeyInput, model: effectiveModel, baseUrl: effectiveBaseUrl });
      }
      if (effectiveBaseUrl) {
        attempts.push({ provider: 'custom', apiKey: rawKeyInput, model: effectiveModel, baseUrl: effectiveBaseUrl });
      }
      if (process.env.OPENAI_API_KEY) {
        attempts.push({ provider: 'openai', apiKey: process.env.OPENAI_API_KEY, model: '', baseUrl: '' });
      }
      if (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY) {
        attempts.push({
          provider: 'gemini',
          apiKey: process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '',
          model: '',
          baseUrl: ''
        });
      }
      if (process.env.GROQ_API_KEY) {
        attempts.push({ provider: 'groq', apiKey: process.env.GROQ_API_KEY, model: '', baseUrl: '' });
      }
      if (process.env.OPENROUTER_API_KEY) {
        attempts.push({ provider: 'openrouter', apiKey: process.env.OPENROUTER_API_KEY, model: '', baseUrl: '' });
      }
      attempts.push({ provider: 'pollinations', apiKey: '', model: '', baseUrl: '' });
    }

    const errors: string[] = [];
    for (const attempt of attempts) {
      try {
        const result = await executeProviderCall(
          attempt.provider,
          attempt.apiKey,
          attempt.model,
          attempt.baseUrl,
          systemPrompt,
          userPrompt,
          temperature
        );

        return NextResponse.json({
          success: true,
          source: result.source,
          providerLabel: result.providerLabel,
          modelUsed: result.modelUsed,
          suggestions: result.parsed
        });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        errors.push(`${attempt.provider}: ${msg}`);
      }
    }

    const hasAnyKey = !!(
      rawKeyInput ||
      process.env.OPENAI_API_KEY ||
      process.env.GEMINI_API_KEY ||
      process.env.GOOGLE_API_KEY ||
      process.env.GROQ_API_KEY ||
      process.env.OPENROUTER_API_KEY
    );

    return NextResponse.json({
      success: false,
      useClientFallback: true,
      needsApiKey: !hasAnyKey,
      errorDetail: errors.join(' | ') || 'Layanan AI cloud tidak dapat dijangkau.'
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}
