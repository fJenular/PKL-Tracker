'use client';

import React, { useState, useEffect, useRef } from 'react';
import { 
  X, 
  Save, 
  Calendar, 
  Clock, 
  MapPin, 
  User, 
  AlertCircle, 
  CheckCircle2,
  Sparkles,
  RotateCcw,
  Check,
  Lightbulb,
  RefreshCw,
  Send,
  Bot,
  SlidersHorizontal
} from 'lucide-react';
import { Task, TaskStatus, AppSettings, AiProvider } from '@/types';
import { getHariFromDate, getCurrentDateString, getCurrentTimeString } from '@/lib/dateUtils';
import { 
  getAiActivitySuggestions, 
  QUICK_ACTIVITY_CHIPS, 
  AI_PROVIDER_CATALOG,
  AiSuggestionResult,
  AiSuggestResponse
} from '@/lib/activityAi';

interface TaskFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (taskData: Partial<Task>) => Promise<void>;
  initialTask?: Task | null;
  settings: AppSettings | null;
}

export default function TaskFormModal({
  isOpen,
  onClose,
  onSave,
  initialTask,
  settings
}: TaskFormModalProps) {
  const [tanggal, setTanggal] = useState('');
  const [hari, setHari] = useState('');
  const [jamMulai, setJamMulai] = useState('');
  const [jamSelesai, setJamSelesai] = useState('');
  const [isRange, setIsRange] = useState(false);
  const [tugas, setTugas] = useState('');
  const [user, setUser] = useState('Staf IT');
  const [tempat, setTempat] = useState(settings?.profile.defaultTempat || 'Ruang IT / Server');
  const [kendala, setKendala] = useState('-');
  const [tindakan, setTindakan] = useState('-');
  const [status, setStatus] = useState<TaskStatus>('Selesai');
  const [catatan, setCatatan] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // AI Assistant States
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);
  const [aiResponse, setAiResponse] = useState<AiSuggestResponse | null>(null);
  const [showAiDrawer, setShowAiDrawer] = useState(false);
  const [aiInstruction, setAiInstruction] = useState('');
  const [selectedProvider, setSelectedProvider] = useState<AiProvider>('auto');
  const [originalUserText, setOriginalUserText] = useState<string | null>(null);
  const [appliedSuggestionIdx, setAppliedSuggestionIdx] = useState<number | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const aiSuggestions: AiSuggestionResult | null = aiResponse?.suggestions || null;

  useEffect(() => {
    if (initialTask) {
      setTanggal(initialTask.tanggal);
      setHari(initialTask.hari);
      const w = initialTask.waktu || '';
      if (w.includes(' - ')) {
        const [start, end] = w.split(' - ');
        setJamMulai(start.trim().slice(0, 5));
        setJamSelesai(end.trim().slice(0, 5));
        setIsRange(true);
      } else {
        setJamMulai(w.length >= 5 ? w.slice(0, 5) : w || getCurrentTimeString());
        setJamSelesai('');
        setIsRange(false);
      }
      setTugas(initialTask.tugas);
      setUser(initialTask.user);
      setTempat(initialTask.tempat || settings?.profile.defaultTempat || 'Ruang IT / Server');
      setKendala(initialTask.kendala || '-');
      setTindakan(initialTask.tindakan || '-');
      setStatus(initialTask.status);
      setCatatan(initialTask.catatan || '');
    } else {
      const today = getCurrentDateString();
      setTanggal(today);
      setHari(getHariFromDate(today));
      setJamMulai(getCurrentTimeString());
      setJamSelesai('');
      setIsRange(false);
      setTugas('');
      setUser('Staf IT');
      setTempat(settings?.profile.defaultTempat || 'Ruang IT / Server');
      setKendala('-');
      setTindakan('-');
      setStatus('Selesai');
      setCatatan('');
    }
    setErrorMsg('');
    setAiResponse(null);
    setShowAiDrawer(false);
    setAiInstruction('');
    setSelectedProvider(settings?.ai?.provider || 'auto');
    setOriginalUserText(null);
    setAppliedSuggestionIdx(null);
  }, [initialTask, isOpen, settings]);

  const handleGenerateAi = async (
    options: { mode?: 'generate' | 'regenerate'; customInstruction?: string; providerOverride?: AiProvider } = {}
  ) => {
    const mode = options.mode || 'generate';
    const instr = options.customInstruction !== undefined ? options.customInstruction : aiInstruction;
    const provider = options.providerOverride || selectedProvider;

    try {
      setIsGeneratingAi(true);
      setShowAiDrawer(true);
      const response = await getAiActivitySuggestions({
        text: tugas,
        context: {
          tempat,
          user,
          kendala,
          tindakan
        },
        instruction: instr,
        mode,
        previousSuggestions: mode === 'regenerate' && aiSuggestions ? aiSuggestions : undefined,
        overrideProvider: provider
      });
      setAiResponse(response);
    } catch (err) {
      console.error('AI Generation Error:', err);
    } finally {
      setIsGeneratingAi(false);
    }
  };

  const handleApplySuggestion = (text: string, idx: number) => {
    if (originalUserText === null) {
      setOriginalUserText(tugas);
    }
    setTugas(text);
    setAppliedSuggestionIdx(idx);
    setShowAiDrawer(false);
    // Focus back to textarea so user can immediately edit words and sentences
    setTimeout(() => {
      textareaRef.current?.focus();
    }, 50);
  };

  const handleRevertText = () => {
    if (originalUserText !== null) {
      setTugas(originalUserText);
      setOriginalUserText(null);
      setAppliedSuggestionIdx(null);
    }
  };

  const handleUseChip = (chipText: string) => {
    if (originalUserText === null && tugas.trim()) {
      setOriginalUserText(tugas);
    }
    setTugas(chipText);
    setShowAiDrawer(false);
    setTimeout(() => {
      textareaRef.current?.focus();
    }, 50);
  };

  if (!isOpen) return null;

  const handleDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setTanggal(val);
    setHari(getHariFromDate(val));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tugas.trim()) {
      setErrorMsg('Deskripsi tugas / kegiatan wajib diisi.');
      return;
    }

    try {
      setIsSubmitting(true);
      setErrorMsg('');
      const finalWaktu = isRange && jamSelesai ? `${jamMulai} - ${jamSelesai}` : (jamMulai || getCurrentTimeString());
      await onSave({
        tanggal,
        hari,
        waktu: finalWaktu,
        tugas: tugas.trim(),
        user: user.trim() || 'Staf IT',
        tempat: tempat.trim() || 'Ruang IT / Server',
        kendala: kendala.trim() || '-',
        tindakan: tindakan.trim() || '-',
        status,
        catatan: catatan.trim()
      });
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || 'Gagal menyimpan tugas.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const commonLocations = [
    'Ruang IT / Server',
    'Ruang Rapat',
    'Gedung Utama',
    'Poliklinik / Ruang Pelayanan',
    'Meja Kerja Staf'
  ];

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50 shrink-0">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {initialTask ? 'Edit Tugas PKL' : 'Tambah Tugas Baru'}
            </h2>
            <p className="text-xs text-slate-500">
              Data akan dicatat ke Task Tracker dan otomatis ditambahkan ke Google Spreadsheet
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto flex-1">
          {errorMsg && (
            <div className="p-3 bg-red-50 text-red-700 text-xs rounded-lg flex items-center gap-2 border border-red-200">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Row 1: Tanggal, Hari, Waktu */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tanggal
              </label>
              <div className="relative">
                <input
                  type="date"
                  value={tanggal}
                  onChange={handleDateChange}
                  required
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:outline-hidden cursor-pointer"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Hari
              </label>
              <input
                type="text"
                value={hari}
                onChange={(e) => setHari(e.target.value)}
                placeholder="Senin, Selasa..."
                className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg bg-slate-50 text-slate-700 focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-700 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-emerald-600" />
                  Jam Pelaksanaan
                </label>
                <button
                  type="button"
                  onClick={() => setIsRange(!isRange)}
                  className="text-[10px] text-emerald-600 hover:text-emerald-700 font-medium transition-colors cursor-pointer hover:underline"
                >
                  {isRange ? 'Jam Tunggal' : '+ Rentang'}
                </button>
              </div>

              {!isRange ? (
                <div className="flex items-center gap-1.5">
                  <div className="relative flex-1">
                    <input
                      type="time"
                      value={jamMulai}
                      onChange={(e) => setJamMulai(e.target.value)}
                      required
                      className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:outline-hidden bg-white font-mono cursor-pointer"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setJamMulai(getCurrentTimeString())}
                    title="Gunakan jam sekarang secara otomatis"
                    className="px-2.5 py-2 text-[11px] font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors flex items-center gap-1 shrink-0 cursor-pointer shadow-2xs"
                  >
                    <span>Otomatis</span>
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-1">
                  <input
                    type="time"
                    value={jamMulai}
                    onChange={(e) => setJamMulai(e.target.value)}
                    required
                    className="w-full text-xs px-2 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:outline-hidden bg-white font-mono cursor-pointer"
                  />
                  <span className="text-xs text-slate-400 font-semibold">-</span>
                  <input
                    type="time"
                    value={jamSelesai}
                    onChange={(e) => setJamSelesai(e.target.value)}
                    required
                    className="w-full text-xs px-2 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:outline-hidden bg-white font-mono cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() => setJamMulai(getCurrentTimeString())}
                    title="Set jam mulai ke waktu sekarang"
                    className="p-2 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors shrink-0 cursor-pointer"
                  >
                    <Clock className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Row 2: Tugas / Kegiatan (Required) with AI Assistant */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-semibold text-slate-700">
                Kegiatan / Tugas yang Dilakukan <span className="text-red-500">*</span>
              </label>

              <div className="flex items-center gap-2">
                {originalUserText !== null && (
                  <button
                    type="button"
                    onClick={handleRevertText}
                    className="flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
                    title="Kembalikan ke ketikan singkat awal Anda"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Kembalikan teks awal</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => handleGenerateAi({ mode: 'generate' })}
                  disabled={isGeneratingAi}
                  className="flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-bold text-violet-700 bg-violet-50 hover:bg-violet-100 border border-violet-300 rounded-lg transition-all cursor-pointer shadow-2xs hover:shadow-xs disabled:opacity-50"
                  title="AI akan merangkai kalimat baru yang menjelaskan kegiatan Anda sesuai konteks"
                >
                  <Sparkles className={`w-3.5 h-3.5 text-violet-600 ${isGeneratingAi ? 'animate-spin' : 'animate-pulse'}`} />
                  <span>{isGeneratingAi ? 'AI sedang berpikir...' : 'Bantu Susun Kata (AI)'}</span>
                </button>
              </div>
            </div>

            <textarea
              ref={textareaRef}
              rows={3}
              value={tugas}
              onChange={(e) => setTugas(e.target.value)}
              placeholder="Ketik singkat saja (misal: benerin wifi ruang keuangan buat bu sinta, atau install sap)..."
              required
              className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:outline-hidden leading-relaxed"
            />

            {/* Quick Inspiration Chips */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 pt-0.5 text-[11px] text-slate-500 no-scrollbar">
              <span className="shrink-0 text-[10px] font-semibold text-slate-400 flex items-center gap-0.5">
                <Lightbulb className="w-3 h-3 text-amber-500" />
                Inspirasi:
              </span>
              {QUICK_ACTIVITY_CHIPS.map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() => handleUseChip(chip.text)}
                  className="shrink-0 px-2 py-0.5 rounded-md bg-slate-100 hover:bg-violet-50 hover:text-violet-700 hover:border-violet-200 border border-transparent transition-all cursor-pointer text-[10px] text-slate-600 font-medium"
                  title={`Isi draf "${chip.text}" lalu klik Bantu Susun Kata (AI)`}
                >
                  + {chip.label}
                </button>
              ))}
            </div>

            {/* Generative AI Assistant Drawer */}
            {showAiDrawer && (
              <div className="mt-2 p-3.5 bg-gradient-to-br from-violet-50/90 via-indigo-50/70 to-emerald-50/60 border border-violet-200 rounded-xl space-y-3 animate-in fade-in zoom-in-95 duration-150">
                {/* Drawer Header + Provider Switcher */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-violet-200/70 pb-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-violet-950">
                    <Bot className="w-4 h-4 text-violet-600" />
                    <span>Asisten AI Generatif</span>
                    {aiResponse && !isGeneratingAi && (
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                          aiResponse.isCloudAi
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                            : 'bg-amber-100 text-amber-800 border border-amber-200'
                        }`}
                      >
                        {aiResponse.isCloudAi
                          ? `${aiResponse.providerLabel} • ${aiResponse.modelUsed}`
                          : aiResponse.providerLabel}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <select
                      value={selectedProvider}
                      onChange={(e) => {
                        const next = e.target.value as AiProvider;
                        setSelectedProvider(next);
                        handleGenerateAi({ mode: 'generate', providerOverride: next });
                      }}
                      title="Pilih mesin AI yang digunakan"
                      className="text-[10px] font-semibold px-2 py-1 rounded-md border border-violet-200 bg-white text-slate-700 focus:outline-hidden cursor-pointer"
                    >
                      {AI_PROVIDER_CATALOG.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => handleGenerateAi({ mode: 'regenerate' })}
                      disabled={isGeneratingAi}
                      className="flex items-center gap-1 px-2 py-1 text-[10px] font-bold text-violet-700 bg-white hover:bg-violet-100 border border-violet-200 rounded-md transition-colors cursor-pointer disabled:opacity-50"
                      title="Generate ulang variasi kalimat baru yang berbeda"
                    >
                      <RefreshCw className={`w-3 h-3 ${isGeneratingAi ? 'animate-spin' : ''}`} />
                      <span>Buat Ulang</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowAiDrawer(false)}
                      className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* ChatGPT-style Custom Instruction Bar */}
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={aiInstruction}
                      onChange={(e) => setAiInstruction(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleGenerateAi({ mode: 'generate' });
                        }
                      }}
                      placeholder="Instruksi tambahan ke AI (opsional): mis. 'buat lebih detail', 'tambahkan sudah normal', 'bahasa korporat'..."
                      className="flex-1 text-[11px] px-2.5 py-1.5 bg-white border border-violet-200 rounded-lg focus:ring-2 focus:ring-violet-400 focus:outline-hidden"
                    />
                    <button
                      type="button"
                      onClick={() => handleGenerateAi({ mode: 'generate' })}
                      disabled={isGeneratingAi}
                      className="flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold bg-violet-600 hover:bg-violet-700 text-white rounded-lg transition-colors cursor-pointer disabled:opacity-50 shrink-0"
                    >
                      <Send className="w-3 h-3" />
                      <span>Kirim</span>
                    </button>
                  </div>

                  {/* Quick Tone / Style Pills */}
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="text-[10px] text-violet-700 font-medium flex items-center gap-0.5 mr-0.5">
                      <SlidersHorizontal className="w-2.5 h-2.5" /> Gaya:
                    </span>
                    {[
                      { label: 'Lebih Detail', instr: 'Jelaskan langkah kerja, pengecekan, dan tujuannya lebih detail' },
                      { label: 'Lebih Singkat', instr: 'Buat satu kalimat ringkas, padat, namun tetap baku dan jelas' },
                      { label: 'Fokus Troubleshooting', instr: 'Fokus pada analisa kendala, penanganan teknis, dan hasil pengujian normal' },
                      { label: 'Gaya Korporat', instr: 'Gunakan bahasa formal profesional standar laporan manajemen IT' }
                    ].map((pill) => (
                      <button
                        key={pill.label}
                        type="button"
                        disabled={isGeneratingAi}
                        onClick={() => {
                          setAiInstruction(pill.instr);
                          handleGenerateAi({ mode: 'generate', customInstruction: pill.instr });
                        }}
                        className="text-[10px] px-2 py-0.5 rounded-full bg-white/80 hover:bg-violet-600 hover:text-white text-violet-800 border border-violet-200 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {pill.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Warning if fell back to offline mode */}
                {aiResponse && !aiResponse.isCloudAi && !isGeneratingAi && (
                  <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-[11px] text-amber-900 space-y-1">
                    <p className="font-semibold flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span>Cloud AI belum aktif ({aiResponse.needsApiKey ? 'Belum ada API Key' : 'Koneksi gagal'}) — memakai Mode Lokal</span>
                    </p>
                    <p className="text-[10px] text-amber-800 leading-snug">
                      Untuk hasil generate secerdas ChatGPT/Gemini sungguhan, masukkan API Key (OpenAI, Gemini, atau Groq gratis) di menu <strong>Pengaturan &rarr; AI Asisten (LLM)</strong>.
                      {aiResponse.errorDetail ? ` (${aiResponse.errorDetail.slice(0, 120)})` : ''}
                    </p>
                  </div>
                )}

                {isGeneratingAi ? (
                  <div className="py-5 text-center text-xs text-violet-800 flex flex-col items-center justify-center gap-2">
                    <Sparkles className="w-5 h-5 animate-spin text-violet-600" />
                    <span>AI sedang menganalisis konteks dan menyusun 4 variasi kalimat baru...</span>
                  </div>
                ) : aiSuggestions ? (
                  <div className="space-y-2 text-xs">
                    {/* Option 1: Standar Laporan (Formal) */}
                    <div className={`bg-white p-2.5 rounded-lg border shadow-2xs transition-all ${appliedSuggestionIdx === 1 ? 'border-emerald-500 ring-1 ring-emerald-400' : 'border-violet-200/80 hover:border-violet-400'}`}>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[10px] font-bold text-violet-800 uppercase tracking-wide">
                          Pilihan 1: Standar Laporan (Formal &amp; Jelas)
                        </span>
                        <button
                          type="button"
                          onClick={() => handleApplySuggestion(aiSuggestions.formal, 1)}
                          className="px-2.5 py-0.5 text-[10px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded cursor-pointer transition-colors flex items-center gap-1"
                        >
                          {appliedSuggestionIdx === 1 && <Check className="w-3 h-3" />}
                          <span>{appliedSuggestionIdx === 1 ? 'Dipakai' : 'Gunakan'}</span>
                        </button>
                      </div>
                      <p className="text-slate-800 text-[11px] leading-relaxed">
                        {aiSuggestions.formal}
                      </p>
                    </div>

                    {/* Option 2: Detail Teknis & Hasil */}
                    <div className={`bg-white p-2.5 rounded-lg border shadow-2xs transition-all ${appliedSuggestionIdx === 2 ? 'border-emerald-500 ring-1 ring-emerald-400' : 'border-violet-200/80 hover:border-violet-400'}`}>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[10px] font-bold text-indigo-800 uppercase tracking-wide">
                          Pilihan 2: Detail Teknis &amp; Hasil
                        </span>
                        <button
                          type="button"
                          onClick={() => handleApplySuggestion(aiSuggestions.detailed, 2)}
                          className="px-2.5 py-0.5 text-[10px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded cursor-pointer transition-colors flex items-center gap-1"
                        >
                          {appliedSuggestionIdx === 2 && <Check className="w-3 h-3" />}
                          <span>{appliedSuggestionIdx === 2 ? 'Dipakai' : 'Gunakan'}</span>
                        </button>
                      </div>
                      <p className="text-slate-800 text-[11px] leading-relaxed">
                        {aiSuggestions.detailed}
                      </p>
                    </div>

                    {/* Option 3: Format Poin Terstruktur */}
                    <div className={`bg-white p-2.5 rounded-lg border shadow-2xs transition-all ${appliedSuggestionIdx === 3 ? 'border-emerald-500 ring-1 ring-emerald-400' : 'border-violet-200/80 hover:border-violet-400'}`}>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[10px] font-bold text-teal-800 uppercase tracking-wide">
                          Pilihan 3: Format Poin Rinci (Bullet Points)
                        </span>
                        <button
                          type="button"
                          onClick={() => handleApplySuggestion(aiSuggestions.bulletPoints, 3)}
                          className="px-2.5 py-0.5 text-[10px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded cursor-pointer transition-colors flex items-center gap-1"
                        >
                          {appliedSuggestionIdx === 3 && <Check className="w-3 h-3" />}
                          <span>{appliedSuggestionIdx === 3 ? 'Dipakai' : 'Gunakan'}</span>
                        </button>
                      </div>
                      <p className="text-slate-800 text-[11px] leading-relaxed whitespace-pre-line font-normal">
                        {aiSuggestions.bulletPoints}
                      </p>
                    </div>

                    {/* Option 4: Ringkas & Padat */}
                    <div className={`bg-white p-2.5 rounded-lg border shadow-2xs transition-all ${appliedSuggestionIdx === 4 ? 'border-emerald-500 ring-1 ring-emerald-400' : 'border-violet-200/80 hover:border-violet-400'}`}>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[10px] font-bold text-slate-700 uppercase tracking-wide">
                          Pilihan 4: Ringkas &amp; Padat
                        </span>
                        <button
                          type="button"
                          onClick={() => handleApplySuggestion(aiSuggestions.concise, 4)}
                          className="px-2.5 py-0.5 text-[10px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded cursor-pointer transition-colors flex items-center gap-1"
                        >
                          {appliedSuggestionIdx === 4 && <Check className="w-3 h-3" />}
                          <span>{appliedSuggestionIdx === 4 ? 'Dipakai' : 'Gunakan'}</span>
                        </button>
                      </div>
                      <p className="text-slate-800 text-[11px] leading-relaxed">
                        {aiSuggestions.concise}
                      </p>
                    </div>
                  </div>
                ) : null}
              </div>
            )}
          </div>

          {/* Row 3: Tempat & User/PIC */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tempat Pelaksanaan
              </label>
              <input
                type="text"
                value={tempat}
                onChange={(e) => setTempat(e.target.value)}
                placeholder="Ruang IT / Server"
                className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
              />
              <div className="flex flex-wrap gap-1 mt-1.5">
                {commonLocations.slice(0, 3).map((loc) => (
                  <button
                    key={loc}
                    type="button"
                    onClick={() => setTempat(loc)}
                    className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 hover:bg-emerald-50 hover:text-emerald-700 transition-colors"
                  >
                    + {loc}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                User / PIC Terkait
              </label>
              <input
                type="text"
                value={user}
                onChange={(e) => setUser(e.target.value)}
                placeholder="Nama staf / Divisi yang meminta bantuan"
                className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
              />
            </div>
          </div>

          {/* Row 4: Status & Catatan */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Status Tugas
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as TaskStatus)}
                className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:outline-hidden bg-white"
              >
                <option value="Selesai">Selesai</option>
                <option value="Sedang Berjalan">Sedang Berjalan</option>
                <option value="Pending">Pending</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Catatan Tambahan (Opsional)
              </label>
              <input
                type="text"
                value={catatan}
                onChange={(e) => setCatatan(e.target.value)}
                placeholder="Catatan hasil atau hal penting lainnya"
                className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
              />
            </div>
          </div>

          {/* Row 5: Kendala & Tindakan */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-slate-100">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Kendala (Jika ada)
              </label>
              <input
                type="text"
                value={kendala}
                onChange={(e) => setKendala(e.target.value)}
                placeholder="Isi '-' jika tidak ada kendala"
                className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tindakan / Solusi
              </label>
              <input
                type="text"
                value={tindakan}
                onChange={(e) => setTindakan(e.target.value)}
                placeholder="Solusi atau tindakan yang diambil"
                className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
              />
            </div>
          </div>

          {/* Footer actions */}
          <div className="flex items-center justify-between pt-4 border-t border-slate-100">
            <span className="text-[11px] text-slate-500 flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              Otomatis terhubung ke Spreadsheet & format Docs BAZMA
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-sm transition-all disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>{isSubmitting ? 'Menyimpan...' : 'Simpan Tugas'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
