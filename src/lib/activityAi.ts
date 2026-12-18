import { AiProvider } from '@/types';

export interface AiSuggestionResult {
  formal: string;
  detailed: string;
  bulletPoints: string;
  concise: string;
}

export interface AiSuggestResponse {
  suggestions: AiSuggestionResult;
  source: AiProvider | 'offline';
  providerLabel: string;
  modelUsed: string;
  isCloudAi: boolean;
  needsApiKey?: boolean;
  errorDetail?: string;
}

export interface AiSuggestContext {
  tempat?: string;
  user?: string;
  kendala?: string;
  tindakan?: string;
}

export interface AiSuggestOptions {
  text: string;
  context?: AiSuggestContext;
  instruction?: string;
  mode?: 'generate' | 'regenerate';
  previousSuggestions?: Partial<AiSuggestionResult>;
  overrideProvider?: AiProvider;
  overrideModel?: string;
}

const VERB_NORMALIZATIONS: Array<[RegExp, string]> = [
  [/^(benerin|betulin|perbaiki|service|servis|troubleshoot|ngatasin|atasi|solve|fix)\s+/i, 'Melakukan troubleshooting dan perbaikan terhadap '],
  [/^(setting|seting|konfigurasi|config|atur|ngatur|setup|set up)\s+/i, 'Melakukan konfigurasi dan penyesuaian pada '],
  [/^(install|instal|pasang|masang|deploy)\s+/i, 'Melakukan instalasi dan penyiapan '],
  [/^(cek|ngecek|periksa|meriksa|pemeriksaan|pantau|monitoring|audit)\s+/i, 'Melakukan pemeriksaan dan pemantauan terhadap '],
  [/^(uji|nguji|test|testing|cobain|coba)\s+/i, 'Melakukan pengujian fungsi dan performa pada '],
  [/^(buat|bikin|bikinin|tambah|create|generate)\s+/i, 'Membuat dan mengonfigurasi '],
  [/^(ikut|ikutan|hadir|menghadiri|pelatihan|training|meeting|rapat)\s+/i, 'Mengikuti kegiatan '],
  [/^(ganti|tukar|upgrade|replace)\s+/i, 'Melakukan penggantian serta pembaruan pada '],
  [/^(tarik|pasang kabel|crimping)\s+/i, 'Melakukan instalasi dan penataan kabel '],
  [/^(bersihin|bersihkan|maintenance|rawat|beresin)\s+/i, 'Melakukan pemeliharaan berkala dan pembersihan '],
  [/^(bantu|membantu|support|pendampingan|dampingi)\s+/i, 'Memberikan dukungan teknis dalam '],
  [/^(serah terima|kasih|bagi|distribusi|antar)\s+/i, 'Melaksanakan serah terima dan verifikasi '],
  [/^(reset|pulihkan|restore|recovery)\s+/i, 'Melakukan pemulihan serta verifikasi akses '],
  [/^(update|perbarui|patch)\s+/i, 'Melakukan pembaruan sistem dan verifikasi pada ']
];

function normalizePhrase(raw: string): string {
  let s = raw.trim().replace(/[.]+$/, '');
  if (!s) return 'Melakukan kegiatan operasional teknis harian';

  for (const [pattern, replacement] of VERB_NORMALIZATIONS) {
    if (pattern.test(s)) {
      s = s.replace(pattern, replacement);
      return s.charAt(0).toUpperCase() + s.slice(1);
    }
  }

  if (!/^(Melakukan|Mengikuti|Membuat|Melaksanakan|Memberikan|Membantu|Menyusun|Mengelola)/i.test(s)) {
    s = `Melakukan ${s.charAt(0).toLowerCase() + s.slice(1)}`;
  }
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/**
 * Dynamic contextual local composer used only when no Cloud LLM is reachable.
 * Never overrides user input with unrelated static templates; preserves all names, places, and clauses.
 */
function composeContextualFallback(
  rawInput: string,
  context: AiSuggestContext = {},
  instruction = '',
  variationSeed = 0
): AiSuggestionResult {
  const clean = rawInput.trim();
  const locationSuffix =
    context.tempat && context.tempat !== '-' && !clean.toLowerCase().includes(context.tempat.toLowerCase())
      ? ` di area ${context.tempat}`
      : '';
  const userSuffix =
    context.user && context.user !== 'Staf IT' && context.user !== '-' && !clean.toLowerCase().includes(context.user.toLowerCase())
      ? ` untuk mendukung kebutuhan ${context.user}`
      : '';

  if (!clean) {
    return {
      formal: `Melaksanakan tugas operasional dan dukungan teknis harian${locationSuffix}${userSuffix} guna menjaga kelancaran aktivitas kerja.`,
      detailed: `Melakukan pemeriksaan kesiapan perangkat kerja, penanganan permintaan dukungan teknis${locationSuffix}, serta verifikasi fungsi sistem agar operasional harian berjalan optimal.`,
      bulletPoints: `- Melakukan pemantauan dan dukungan teknis harian${locationSuffix || ' di lingkungan kerja'}.\n- Memastikan seluruh perangkat dan akses layanan pengguna berfungsi dengan baik.\n- Mendokumentasikan hasil pengerjaan sesuai standar operasional.`,
      concise: `Melaksanakan dukungan teknis dan pemeliharaan operasional harian${locationSuffix}.`
    };
  }

  const clauses = clean
    .split(/(?:\n+|;\s*|,\s+|\s+dan\s+(?=[a-zA-Z]))/i)
    .map((c) => c.trim())
    .filter(Boolean);

  const normalizedClauses = clauses.map(normalizePhrase);
  const primaryAction = normalizedClauses[0];
  const combinedText = normalizedClauses.length > 1
    ? `${normalizedClauses[0]} serta ${normalizedClauses.slice(1).map((c) => c.charAt(0).toLowerCase() + c.slice(1)).join(', ')}`
    : primaryAction;

  const formalOpeners = [
    `${combinedText}${locationSuffix}${userSuffix} guna memastikan kelancaran aktivitas operasional kerja.`,
    `${combinedText}${locationSuffix}${userSuffix} agar sistem dan perangkat dapat berjalan secara optimal.`
  ];

  const kendalaNote =
    context.kendala && context.kendala !== '-'
      ? ` Penanganan difokuskan untuk mengatasi kendala (${context.kendala}) hingga kondisi kembali normal.`
      : '';
  const tindakanNote =
    context.tindakan && context.tindakan !== '-'
      ? ` Langkah penyelesaian dilakukan melalui ${context.tindakan.charAt(0).toLowerCase() + context.tindakan.slice(1)}.`
      : '';
  const instructionNote = instruction
    ? ` (${instruction.trim()})`
    : '';

  const formal = `${formalOpeners[variationSeed % formalOpeners.length]}${instructionNote}`;
  const detailed = `${combinedText}${locationSuffix}${userSuffix}.${kendalaNote}${tindakanNote} Setelah proses selesai, dilakukan pengujian fungsi dan verifikasi langsung bersama pengguna untuk memastikan tidak ada kendala lanjutan.`;

  const bulletList = normalizedClauses.map((item) => `- ${item}${locationSuffix && item === primaryAction ? locationSuffix : ''}.`);
  if (context.kendala && context.kendala !== '-') {
    bulletList.push(`- Menangani kendala yang ditemukan: ${context.kendala}.`);
  }
  bulletList.push(`- Melakukan pengujian akhir untuk memastikan hasil pekerjaan berjalan normal${userSuffix}.`);

  const concise = `${combinedText}${locationSuffix}${userSuffix}.`;

  return {
    formal,
    detailed,
    bulletPoints: bulletList.join('\n'),
    concise
  };
}

/**
 * Calls the multi-provider LLM API route, returning generated variations + provider metadata.
 */
export async function getAiActivitySuggestions(options: AiSuggestOptions): Promise<AiSuggestResponse> {
  const trimmed = options.text.trim();

  try {
    const res = await fetch('/api/ai/suggest', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'suggest',
        text: trimmed,
        context: options.context,
        instruction: options.instruction,
        mode: options.mode || 'generate',
        previousSuggestions: options.previousSuggestions,
        overrideProvider: options.overrideProvider,
        overrideModel: options.overrideModel
      })
    });

    const data = await res.json();
    if (res.ok && data.success && data.suggestions) {
      return {
        suggestions: {
          formal: data.suggestions.formal || '',
          detailed: data.suggestions.detailed || data.suggestions.formal || '',
          bulletPoints: data.suggestions.bulletPoints || '',
          concise: data.suggestions.concise || data.suggestions.formal || ''
        },
        source: data.source || 'auto',
        providerLabel: data.providerLabel || 'Cloud AI',
        modelUsed: data.modelUsed || 'default',
        isCloudAi: true
      };
    }

    // Cloud AI unavailable or needs API key -> transparent local contextual fallback
    return {
      suggestions: composeContextualFallback(
        trimmed,
        options.context,
        options.instruction,
        options.mode === 'regenerate' ? 1 : 0
      ),
      source: 'offline',
      providerLabel: 'Mode Lokal (Non-LLM)',
      modelUsed: 'contextual-composer',
      isCloudAi: false,
      needsApiKey: !!data?.needsApiKey,
      errorDetail: data?.errorDetail || data?.error || 'AI Cloud belum merespons.'
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      suggestions: composeContextualFallback(
        trimmed,
        options.context,
        options.instruction,
        options.mode === 'regenerate' ? 1 : 0
      ),
      source: 'offline',
      providerLabel: 'Mode Lokal (Offline)',
      modelUsed: 'contextual-composer',
      isCloudAi: false,
      needsApiKey: true,
      errorDetail: msg || 'Gagal menghubungi server AI.'
    };
  }
}

export const AI_PROVIDER_CATALOG: Array<{
  id: AiProvider;
  name: string;
  badge: string;
  desc: string;
  defaultModel: string;
  models: string[];
  requiresKey: boolean;
  keyHint?: string;
}> = [
  {
    id: 'auto',
    name: 'Otomatis (Pintar)',
    badge: 'Default',
    desc: 'Otomatis memakai API Key yang tersimpan / .env, atau mencoba Pollinations AI gratis jika belum ada key.',
    defaultModel: '',
    models: [],
    requiresKey: false
  },
  {
    id: 'openai',
    name: 'ChatGPT (OpenAI)',
    badge: 'Populer',
    desc: 'Kualitas bahasa paling natural dan sadar konteks layaknya ChatGPT.',
    defaultModel: 'gpt-4o-mini',
    models: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini', 'gpt-4.1-nano'],
    requiresKey: true,
    keyHint: 'Dapatkan API key di platform.openai.com'
  },
  {
    id: 'gemini',
    name: 'Google Gemini',
    badge: 'Gratis / Cepat',
    desc: 'Model cerdas dari Google (memiliki tier gratis di Google AI Studio).',
    defaultModel: 'gemini-2.0-flash',
    models: ['gemini-2.0-flash', 'gemini-2.5-flash', 'gemini-1.5-flash'],
    requiresKey: true,
    keyHint: 'Dapatkan API key gratis di aistudio.google.com'
  },
  {
    id: 'groq',
    name: 'Groq (Llama 3.3 70B)',
    badge: 'Gratis & Kilat',
    desc: 'Respon super cepat (<1 detik) dengan model Llama 3.3 70B dan tier gratis.',
    defaultModel: 'llama-3.3-70b-versatile',
    models: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant', 'meta-llama/llama-4-scout-17b-16e-instruct'],
    requiresKey: true,
    keyHint: 'Dapatkan API key gratis di console.groq.com'
  },
  {
    id: 'openrouter',
    name: 'OpenRouter (Multi-AI)',
    badge: 'Banyak Model',
    desc: 'Satu API key untuk akses DeepSeek, Claude, GPT-4o, Gemini, dan model gratis (:free).',
    defaultModel: 'openai/gpt-4o-mini',
    models: ['openai/gpt-4o-mini', 'deepseek/deepseek-chat-v3-0324:free', 'google/gemini-2.0-flash-001', 'meta-llama/llama-3.3-70b-instruct:free'],
    requiresKey: true,
    keyHint: 'Dapatkan API key di openrouter.ai/keys'
  },
  {
    id: 'pollinations',
    name: 'Pollinations AI',
    badge: 'Komunitas',
    desc: 'Endpoint AI berbasis komunitas (bisa tanpa key atau pakai key dari enter.pollinations.ai).',
    defaultModel: 'openai',
    models: ['openai', 'openai/gpt-5.4-nano'],
    requiresKey: false,
    keyHint: 'Opsional: API key dari enter.pollinations.ai'
  },
  {
    id: 'custom',
    name: 'Custom / Ollama (Lokal)',
    badge: 'Lokal / Custom',
    desc: 'Sambungkan ke Ollama lokal (http://localhost:11434/v1) atau API DeepSeek / OpenAI-compatible lainnya.',
    defaultModel: 'llama3.2',
    models: ['llama3.2', 'qwen2.5', 'deepseek-chat'],
    requiresKey: false
  }
];

/**
 * Starter inspiration chips (clearly labeled as quick examples, NOT used to override AI generation).
 */
export const QUICK_ACTIVITY_CHIPS = [
  { label: 'Instalasi SAP', text: 'install sap di komputer user' },
  { label: 'Troubleshoot Wi-Fi', text: 'benerin wifi yang sering putus nyambung' },
  { label: 'Konfigurasi DNS & VPN', text: 'setting dns dan koneksi vpn p2p' },
  { label: 'Perbaikan Scanner', text: 'scanner tidak terhubung ke laptop user' },
  { label: 'Serah Terima Laptop', text: 'serah terima laptop untuk anak magang keuangan' },
  { label: 'Uji Fungsi Mini PC', text: 'uji fungsi dan performa mini pc baru' },
  { label: 'TV Monitoring', text: 'setting tv media monitoring bagian customer care' },
  { label: 'Verifikasi Email', text: 'cek dan verifikasi password email mk' }
];
