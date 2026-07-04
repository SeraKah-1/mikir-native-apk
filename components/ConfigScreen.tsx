
import React, { useState, useEffect } from 'react';
import { Upload, FileText, Layout, Zap, TrendingUp, Skull, BookOpen, Type, Cloud, RefreshCw, CheckCircle2, X, PlayCircle, Layers, Settings2, Sparkles, Folder, Target, BrainCircuit, Shuffle, Cpu, ChevronDown, MessageSquarePlus, Check, Link as LinkIcon } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { AVAILABLE_MODELS, ANTIGRAVITY_MODELS, ModelConfig, QuizMode, ExamStyle, AiProvider, CloudNote, Question, LibraryItem, ModelOption } from '../types';
import { GlassButton } from './GlassButton';
import { DashboardMascot } from './DashboardMascot';
import { StudyScheduler } from './StudyScheduler';
import { 
  getLibraryItems, 
  getApiKey,
  getConnectionMode,
  getOpenRouterEndpoint,
  getOpenRouterApiKey,
  getCustomEndpoint,
  getCustomApiKey,
  getUseCorsProxy
} from '../services/storageService';
import { fetchUrlContent } from '../services/fileService';
import { fetchAgnosticProviderModels } from '../services/geminiService';
import { getDueItems } from '../services/srsService';
import { notifyReviewDue } from '../services/kaomojiNotificationService';
import { showErrorNotification } from '../services/errorNotificationService';
import { FlashcardScreen } from './FlashcardScreen';


interface PillarNode {
  title: string;
  description: string;
  subtopics: string[];
}

interface ConfigScreenProps {
  onStart: (files: File[], config: ModelConfig) => void;
  onContinue: () => void;
  onStartFlashcards: (questions: Question[]) => void;
  hasActiveSession: boolean;
  isAllowedToGenerate?: boolean;
}

const MODE_CARDS = [
  { id: QuizMode.STANDARD, icon: Layout, label: "Standard", desc: "Santai. Tanpa waktu.", color: "bg-indigo-50 border-indigo-200 text-indigo-600" },
  { id: QuizMode.SURVIVAL, icon: Skull, label: "Survival", desc: "3 Nyawa.", color: "bg-rose-50 border-rose-200 text-rose-600" },
  { id: QuizMode.TIME_RUSH, icon: Zap, label: "Time Rush", desc: "Berpacu dengan waktu.", color: "bg-amber-50 border-amber-200 text-amber-600" }
];

const BLOOM_LEVELS = [
  { id: ExamStyle.C1_RECALL, label: "C1: Mengingat", desc: "Hafalan & Definisi" },
  { id: ExamStyle.C2_CONCEPT, label: "C2: Memahami", desc: "Konsep Dasar" },
  { id: ExamStyle.C3_APPLICATION, label: "C3: Menerapkan", desc: "Studi Kasus" },
  { id: ExamStyle.C4_ANALYSIS, label: "C4: Menganalisis", desc: "Logika & Diagnosa" },
  { id: ExamStyle.C5_EVALUATION, label: "C5: Evaluasi", desc: "Kritik & Banding" },
];

export const ConfigScreen: React.FC<ConfigScreenProps> = ({ 
  onStart, 
  onContinue, 
  onStartFlashcards, 
  hasActiveSession,
  isAllowedToGenerate = false
}) => {
  const [inputMethod, setInputMethod] = useState<'upload' | 'topic'>('upload');
  
  // Direct Upload State
  const [files, setFiles] = useState<File[]>([]);
  
  // Manual Topic State
  const [topic, setTopic] = useState(''); 

  // Curriculum States
  const [pillars, setPillars] = useState<PillarNode[]>([]);
  const [selectedSubtopics, setSelectedSubtopics] = useState<string[]>([]); // format: "pIdx-sIdx"
  const [isCurriculumLoading, setIsCurriculumLoading] = useState(false);
  
  // Config State
  const [provider, setProvider] = useState<AiProvider>('gemini');
  const [modelId, setModelId] = useState(AVAILABLE_MODELS?.[0]?.id || "");
  const [dynamicModels, setDynamicModels] = useState<ModelOption[]>(AVAILABLE_MODELS || []);
  const [questionCount, setQuestionCount] = useState(10);
  const [mode, setMode] = useState<QuizMode>(QuizMode.STANDARD);
  const [examStyles, setExamStyles] = useState<ExamStyle[]>([ExamStyle.C2_CONCEPT]);
  const [bloomPercentages, setBloomPercentages] = useState<Record<string, number>>({
    [ExamStyle.C2_CONCEPT]: 100
  });
  const [customPrompt, setCustomPrompt] = useState('');
  const [enableRetention, setEnableRetention] = useState(false); 
  const [enableMixedTypes, setEnableMixedTypes] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [folder, setFolder] = useState('');
  
  // UI State
  const [dragActive, setDragActive] = useState(false);
  const [dueCards, setDueCards] = useState<Question[]>([]);
  const [isReviewing, setIsReviewing] = useState(false);
  const [isSchedulerOpen, setIsSchedulerOpen] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isLoadingModels, setIsLoadingModels] = useState(false);

  const isAiAvailableWithoutUserKey =
    import.meta.env.VITE_USE_VERTEX_EXPRESS === 'true' ||
    import.meta.env.VITE_USE_FIREBASE_VERTEX_AI === 'true' ||
    import.meta.env.VITE_USE_VERTEX_AI === 'true';
  const isConnModeExternal = getConnectionMode() !== 'vertex';
  const hasApiKey = isConnModeExternal || !!getApiKey('gemini') || isAiAvailableWithoutUserKey;

  useEffect(() => {
    getDueItems().then(items => {
      if (items && items.length > 0) {
        setDueCards(items.map(item => item.content as Question));
        notifyReviewDue(items.length);
      }
    });
  }, []);

  const handleGenerateCurriculum = async () => {
    if (!topic.trim()) return alert("Masukkan topik utama terlebih dahulu!");
    const apiKey = getApiKey(provider);
    if (!hasApiKey) {
      return alert("Pilih model AI terlebih dahulu! Jika opsi kosong, pastikan koneksi AI/API Key sudah diatur di Settings.");
    }
    
    setIsCurriculumLoading(true);
    try {
      const { generateCurriculum } = await import('../services/geminiService');
      const generatedPillars = await generateCurriculum(topic, modelId, apiKey);
      setPillars(generatedPillars);
      
      // Auto-select all subtopics initially
      const initialSelected: string[] = [];
      generatedPillars.forEach((p, pIdx) => {
        p.subtopics.forEach((s, sIdx) => {
          initialSelected.push(`${pIdx}-${sIdx}`);
        });
      });
      setSelectedSubtopics(initialSelected);
    } catch (error: any) {
      showErrorNotification({
        title: "Perancangan Kurikulum Gagal",
        action: "handleGenerateCurriculum",
        whatHappened: "Gagal memproses topik untuk menjadi pilar pembelajaran.",
        error
      });
    } finally {
      setIsCurriculumLoading(false);
    }
  };

  const toggleSubtopic = (pIdx: number, sIdx: number) => {
    const key = `${pIdx}-${sIdx}`;
    setSelectedSubtopics(prev => 
      prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]
    );
  };
  // --- DYNAMIC MODEL FETCHING ---
  const [connectionModeState, setConnectionModeState] = useState(getConnectionMode());

  const fetchCustomModels = async () => {
    setIsLoadingModels(true);
    try {
      const mode = getConnectionMode();
      let endpoint = "";
      let apiKey = "";
      let useProxy = false;
      
      if (mode === "custom") {
        endpoint = getCustomEndpoint() || "";
        useProxy = getUseCorsProxy();
        apiKey = getCustomApiKey() || "";
      } else {
        endpoint = getOpenRouterEndpoint() || "http://localhost:20128/v1";
        apiKey = getOpenRouterApiKey() || "";
      }

      if (!endpoint) throw new Error("Endpoint URL tidak boleh kosong.");

      const mappedModels = await fetchAgnosticProviderModels(endpoint, apiKey, useProxy);
      if (mappedModels.length > 0) {
        setDynamicModels(mappedModels);
        if (!mappedModels.some(m => m.id === modelId)) {
          setModelId(mappedModels[0].id);
        }
      }
    } catch (err: any) {
      console.warn("Dynamic API model fetch notice:", err);
    } finally {
      setIsLoadingModels(false);
    }
  };

  useEffect(() => {
    const loadModels = async () => {
      const mode = getConnectionMode();
      setConnectionModeState(mode);
      if (mode === "antigravity") {
        // Auto-load Antigravity models and set default
        setDynamicModels(ANTIGRAVITY_MODELS);
        setModelId(ANTIGRAVITY_MODELS[0]?.id || "gemini-3.5-flash-agent");
      } else if (mode === "9router" || mode === "custom") {
        await fetchCustomModels();
      } else {
        setDynamicModels(AVAILABLE_MODELS || []);
        if (!AVAILABLE_MODELS?.find(m => m.id === modelId && m.provider === 'gemini')) {
           setModelId(AVAILABLE_MODELS?.[0]?.id || "");
        }
      }
    };
    loadModels();
  }, [provider]);

  const handleProviderChange = (newProvider: AiProvider) => {
      setProvider(newProvider);
      // Auto-select first model of that provider to prevent mismatch
      const firstModel = dynamicModels.find(m => m.provider === newProvider) || AVAILABLE_MODELS.find(m => m.provider === newProvider);
      if (firstModel) {
          setModelId(firstModel.id);
      } else {
          setModelId("");
      }
  };

  const handleFilesUpload = (newFiles: FileList | null) => {
    if (!newFiles) return;
    const validFiles = Array.from(newFiles).filter(f => {
      const lowerName = f.name.toLowerCase();
      const isSupportedDoc =
        lowerName.endsWith('.pdf') ||
        lowerName.endsWith('.ppt') ||
        lowerName.endsWith('.pptx') ||
        lowerName.endsWith('.txt') ||
        lowerName.endsWith('.md');
      const isSupportedImage = f.type.startsWith('image/');
      if (!(isSupportedDoc || isSupportedImage)) {
        return false;
      }
      if (f.size > 15 * 1024 * 1024) {
        showErrorNotification({
          title: "File Ditolak",
          action: "handleFilesUpload",
          whatHappened: `File ${f.name} melewati batas ukuran per file 15MB.`,
          error: `File size ${(f.size / 1024 / 1024).toFixed(2)} MB`
        });
        return false;
      }
      return true;
    });
    setFiles(prev => [...prev, ...validFiles]);
    if (validFiles.length > 0 && !topic) {
       setTopic(validFiles[0].name.replace(/\.[^/.]+$/, ""));
    }
  };



  const toggleExamStyle = (style: ExamStyle) => {
    setExamStyles(prev => {
        let newStyles = [];
        if (prev.includes(style)) {
            // Prevent empty selection, keep at least one
            if (prev.length === 1) return prev;
            newStyles = prev.filter(s => s !== style);
        } else {
            newStyles = [...prev, style];
        }
        
        // Re-distribute percentages equally
        const newPct: Record<string, number> = {};
        const equalShare = Math.floor(100 / newStyles.length);
        let remaining = 100;
        newStyles.forEach((s, idx) => {
            if (idx === newStyles.length - 1) {
                newPct[s] = remaining;
            } else {
                newPct[s] = equalShare;
                remaining -= equalShare;
            }
        });
        setBloomPercentages(newPct);
        
        return newStyles;
    });
  };

  const handlePercentageChange = (styleToChange: string, newTargetVal: number) => {
    const oldVal = bloomPercentages[styleToChange] || 0;
    const diff = newTargetVal - oldVal;
    const otherStyles = examStyles.filter(s => s !== styleToChange);
    if (otherStyles.length === 0) return; 
    
    let currentOthersTotal = 0;
    otherStyles.forEach(s => currentOthersTotal += (bloomPercentages[s] || 0));
    
    const nextPct = { ...bloomPercentages };
    nextPct[styleToChange] = newTargetVal;
    
    let remainingAdjustment = -diff;
    for (let i = 0; i < otherStyles.length; i++) {
        const s = otherStyles[i];
        if (i === otherStyles.length - 1) {
            nextPct[s] = (nextPct[s] || 0) + remainingAdjustment;
        } else {
            const share = currentOthersTotal > 0 
                ? Math.round(( (bloomPercentages[s] || 0) / currentOthersTotal ) * (-diff))
                : Math.round((-diff) / otherStyles.length);
            nextPct[s] = (nextPct[s] || 0) + share;
            remainingAdjustment -= share;
        }
        if (nextPct[s] < 0) {
            remainingAdjustment += nextPct[s]; 
            nextPct[s] = 0;
        }
    }
    
    // Fix rounding errors to ensure exactly 100
    let sum = Object.values(nextPct).reduce((a, b) => a + b, 0);
    if (sum !== 100) {
        for (const s of otherStyles) {
             if (nextPct[s] + (100 - sum) >= 0) {
                 nextPct[s] += (100 - sum);
                 break;
             }
        }
    }
    
    setBloomPercentages(nextPct);
  };

  const handleStart = async () => {
    if (inputMethod === 'upload' && files.length === 0) return alert("Upload file dulu!");
    if (inputMethod === 'topic' && !topic.trim()) return alert("Isi topik dulu!");
    if (inputMethod === 'topic' && pillars.length === 0) {
      return alert("Harap rancang kurikulum terlebih dahulu dengan mengeklik tombol 'Rancang Kurikulum'!");
    }
    if (!modelId) return alert("Pilih model AI terlebih dahulu! Jika opsi kosong, pastikan API Key sudah diatur di Settings.");

    setIsGenerating(true);
    
    let finalTopic = topic.trim();
    if (inputMethod === 'upload' && !finalTopic && files.length > 0) {
      finalTopic = files[0].name.replace(/\.[^/.]+$/, "");
    }
    let finalLibraryContext = "";

    if (inputMethod === 'topic') {
      const activePillars = pillars.map((p, pIdx) => {
        const activeSubs = p.subtopics.filter((_, sIdx) => selectedSubtopics.includes(`${pIdx}-${sIdx}`));
        if (activeSubs.length === 0) return null;
        return {
          pillar: p.title,
          description: p.description,
          subtopics: activeSubs
        };
      }).filter(Boolean);

      if (activePillars.length === 0) {
        setIsGenerating(false);
        return alert("Pilih minimal 1 subtopik untuk diuji!");
      }

      finalLibraryContext = `PILIHAN SUBTOPIK & PILAR AKTIF YANG HARUS DIUJI:\n` + activePillars.map(p => {
        return `- Pilar: ${p!.pillar} (${p!.description})\n  Subtopik: ${p!.subtopics.join(', ')}`;
      }).join('\n');
      
      finalTopic = `Topik: ${topic} (Fokus Pilar: ${activePillars.map(p => p!.pillar).join(', ')})`;
    }

    setTimeout(() => {
        onStart(inputMethod === 'upload' ? files : [], {
            provider,
            modelId,
            questionCount,
            mode,
            examStyle: examStyles,
            bloomPercentages,
            topic: finalTopic,
            customPrompt,
            libraryContext: finalLibraryContext,
            enableRetention,
            enableMixedTypes,
            folder: folder || undefined
        });
        setTimeout(() => setIsGenerating(false), 2000); 
    }, 100);
  };

  const handleFlashcardStart = async () => {
    if (inputMethod === 'upload' && files.length === 0) return alert("Upload file dulu!");
    if (inputMethod === 'topic' && !topic.trim()) return alert("Isi topik dulu!");
    if (inputMethod === 'topic' && pillars.length === 0) {
      return alert("Harap rancang kurikulum terlebih dahulu dengan mengeklik tombol 'Rancang Kurikulum'!");
    }
    if (!modelId) return alert("Pilih model AI terlebih dahulu!");

    setIsGenerating(true);
    
    let finalTopic = topic.trim();
    if (inputMethod === 'upload' && !finalTopic && files.length > 0) {
      finalTopic = files[0].name.replace(/\.[^/.]+$/, "");
    }
    let finalLibraryContext = "";

    if (inputMethod === 'topic') {
      const activePillars = pillars.map((p, pIdx) => {
        const activeSubs = p.subtopics.filter((_, sIdx) => selectedSubtopics.includes(`${pIdx}-${sIdx}`));
        if (activeSubs.length === 0) return null;
        return {
          pillar: p.title,
          description: p.description,
          subtopics: activeSubs
        };
      }).filter(Boolean);

      if (activePillars.length === 0) {
        setIsGenerating(false);
        return alert("Pilih minimal 1 subtopik untuk diuji!");
      }

      finalLibraryContext = `PILIHAN SUBTOPIK & PILAR AKTIF YANG HARUS DIUJI:\n` + activePillars.map(p => {
        return `- Pilar: ${p!.pillar} (${p!.description})\n  Subtopik: ${p!.subtopics.join(', ')}`;
      }).join('\n');
      
      finalTopic = `Topik: ${topic} (Fokus Pilar: ${activePillars.map(p => p!.pillar).join(', ')})`;
    }

    const apiKey = getApiKey(provider);
    const isConnModeExternal = getConnectionMode() !== 'vertex';
    if (!apiKey && !isAiAvailableWithoutUserKey && !isConnModeExternal) {
      showErrorNotification({
        title: "Generate Flashcard Gagal",
        action: "handleFlashcardStart.apiKeyValidation",
        whatHappened: "Proses dibatalkan karena API Key tidak tersedia.",
        error: "API Key missing"
      });
      setIsGenerating(false);
      return;
    }

    const { generateQuiz } = await import('../services/geminiService');
    try {
      const res = await generateQuiz(
        apiKey,
        inputMethod === 'upload' ? files : [],
        finalTopic,
        modelId,
        questionCount,
        mode,
        examStyles,
        () => {},
        [],
        customPrompt,
        finalLibraryContext
      );
      
      if (res.questions && res.questions.length > 0) {
        onStartFlashcards(res.questions);
      } else {
        showErrorNotification({
          title: "Generate Flashcard Gagal",
          action: "handleFlashcardStart.emptyResult",
          whatHappened: "AI selesai memproses tetapi tidak mengembalikan soal.",
          error: "AI tidak menghasilkan soal."
        });
      }
    } catch (err: any) {
      showErrorNotification({
        title: "Generate Flashcard Gagal",
        action: "handleFlashcardStart.generateQuiz",
        whatHappened: "Terjadi kegagalan saat meminta soal flashcard ke AI.",
        error: err
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const isReady = (inputMethod === 'upload' && files.length > 0) || 
                  (inputMethod === 'topic' && pillars.length > 0 && selectedSubtopics.length > 0);

  // --- SEGMENTED CONTROL COMPONENT ---
  const InputTab = ({ id, icon: Icon, label }: { id: typeof inputMethod, icon: any, label: string }) => (
    <button 
        onClick={() => setInputMethod(id)} 
        className={`relative flex items-center justify-center space-x-2 px-4 py-2 md:px-6 md:py-3 rounded-xl transition-all z-10 ${inputMethod === id ? 'text-indigo-700 font-bold' : 'text-slate-500 font-medium hover:text-slate-700'}`}
    >
        {inputMethod === id && (
            <motion.div 
                layoutId="active-tab"
                className="absolute inset-0 bg-white shadow-md border border-indigo-100 rounded-xl"
                initial={false}
                transition={{ type: "spring", stiffness: 300, damping: 30 }}
            />
        )}
        <span className="relative z-10 flex items-center gap-2 text-sm md:text-base"><Icon size={18} /> <span className="hidden md:inline">{label}</span></span>
    </button>
  );

  return (
    <div className="w-full max-w-4xl mx-auto space-y-8 pb-24 text-theme-text">
      
      {/* HERO HEADER */}
      <div className="text-center space-y-2 pt-4">
        <motion.h1 
            initial={{ opacity: 0, y: 20 }} 
            animate={{ opacity: 1, y: 0 }} 
            className="text-6xl font-black tracking-tighter"
        >
            <span className="bg-clip-text text-transparent bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-600">
                Mikir
            </span>
            <span className="font-light opacity-40 text-4xl ml-2 text-slate-500">( @_@ )</span>
        </motion.h1>
      </div>

      <motion.div className="animate-breathe">
         <DashboardMascot onOpenScheduler={() => setIsSchedulerOpen(true)} />
      </motion.div>

      <AnimatePresence>
        {hasActiveSession && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} className="w-full">
            <button onClick={onContinue} className="btn-tactile w-full bg-emerald-500 border-emerald-600 text-white p-4 rounded-3xl shadow-lg shadow-emerald-500/20 flex items-center justify-center space-x-3 mb-4">
              <PlayCircle size={24} /> <span className="text-lg font-bold">Lanjutkan Quiz</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="bg-white/60 backdrop-blur-xl border border-white/80 rounded-[2.5rem] p-6 md:p-8 shadow-xl shadow-indigo-500/5 relative overflow-hidden">
        
        {/* SEGMENTED CONTROL FOR INPUT */}
        <div className="flex p-1.5 bg-slate-100/50 border border-slate-200/50 rounded-2xl mb-8 w-fit mx-auto shadow-inner overflow-x-auto max-w-full no-scrollbar">
          <InputTab id="upload" icon={Upload} label="Upload Files" />
          <InputTab id="topic" icon={Type} label="Kurikulum & Pilar AI" />
        </div>

        {/* --- MAIN INPUT AREA --- */}
        <div className="mb-8">
          <AnimatePresence mode='wait'>
            {inputMethod === 'upload' && (
                <motion.div 
                    key="upload"
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    className="space-y-4"
                >
                    <div
                      className={`relative group h-48 border-2 border-dashed rounded-[2rem] transition-all flex flex-col items-center justify-center text-center overflow-hidden p-6 ${dragActive ? 'border-indigo-500 bg-indigo-50' : 'border-slate-300 hover:border-indigo-400 hover:bg-slate-50'} cursor-pointer`} 
                      onDragEnter={(e)=>{e.preventDefault();setDragActive(true)}} 
                      onDragLeave={(e)=>{e.preventDefault();setDragActive(false)}} 
                      onDragOver={(e)=>{e.preventDefault();setDragActive(true)}} 
                      onDrop={e => {e.preventDefault(); handleFilesUpload(e.dataTransfer.files);}} 
                      onClick={() => document.getElementById('file-upload')?.click()}
                    >
                        <input id="file-upload" type="file" multiple className="hidden" accept=".pdf,.ppt,.pptx,.md,.txt,image/*" onChange={(e) => handleFilesUpload(e.target.files)} />
                        {files.length > 0 ? (
                            <div className="w-full space-y-2 max-h-36 overflow-y-auto">
                                {files.map((f,i) => (
                                    <motion.div initial={{y:10, opacity:0}} animate={{y:0, opacity:1}} key={i} className="bg-white p-3 rounded-xl text-sm flex items-center justify-between text-indigo-700 shadow-sm border border-indigo-100 font-bold">
                                        <span className="flex items-center truncate mr-2">
                                          <CheckCircle2 size={16} className="mr-2 text-emerald-500 shrink-0"/> {f.name}
                                        </span>
                                        <span className="text-xs text-slate-400 font-normal shrink-0">{(f.size / 1024 / 1024).toFixed(1)} MB</span>
                                    </motion.div>
                                ))}
                            </div>
                        ) : (
                            <>
                                <div className="w-14 h-14 bg-white rounded-full flex items-center justify-center shadow-sm mb-3 group-hover:scale-110 transition-transform"><Upload size={24} className="text-indigo-500" /></div>
                                <p className="font-bold text-slate-700 text-sm md:text-base">Klik atau Drop File (PDF / PPT / PPTX / TXT / MD / Gambar)</p>
                                <p className="text-xs text-slate-500 mt-1">Materi di dalam file akan langsung dianalisis oleh AI</p>
                            </>
                        )}
                    </div>

                    {/* NAMA KUIS / TOPIK FOKUS (OPSIONAL) */}
                    <div className="bg-white/70 border border-slate-200/80 rounded-2xl p-4 space-y-2 shadow-xs">
                       <label htmlFor="upload_topic_title" className="block text-xs font-bold text-slate-600">
                          📝 Nama Kuis / Fokus Topik Spesifik <span className="font-normal text-slate-400">(Opsional)</span>
                       </label>
                       <input 
                          id="upload_topic_title"
                          type="text" 
                          value={topic}
                          onChange={(e) => setTopic(e.target.value)}
                          placeholder={files.length > 0 ? `Bila kosong, nama kuis otomatis: "${files[0].name.replace(/\.[^/.]+$/, "")}"` : "Contoh: Bab 4 - Fotosintesis (Kosongkan bila ingin menguji seluruh isi file)"}
                          className="w-full bg-white border border-slate-200 text-slate-800 font-semibold text-sm rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                       />
                       <p className="text-[11px] text-slate-500">
                          Isi jika ingin membatasi soal hanya pada bagian/topik tertentu di dalam dokumen.
                       </p>
                    </div>
                </motion.div>
            )}

            {inputMethod === 'topic' && (
                <motion.div key="topic" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-6">
                    <div className="w-full bg-white border border-slate-200 rounded-[2rem] p-6 shadow-inner space-y-4">
                        <label className="block text-sm font-bold text-slate-500">
                           🎯 Masukkan Topik Pembelajaran Utama
                        </label>
                        <div className="flex gap-3">
                            <input 
                                type="text" 
                                value={topic} 
                                onChange={(e) => setTopic(e.target.value)} 
                                placeholder="e.g. Fotosintesis Tumbuhan, Pembelahan Sel Biologi, Hukum Newton..." 
                                className="flex-1 bg-slate-50 border border-slate-200 rounded-xl p-4 text-slate-700 text-lg font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-shadow" 
                            />
                            <button
                                onClick={handleGenerateCurriculum}
                                disabled={isCurriculumLoading || !topic.trim()}
                                className="px-6 py-4 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl font-bold flex items-center justify-center gap-2 transition-all shadow-md select-none shrink-0"
                            >
                                {isCurriculumLoading ? (
                                    <RefreshCw className="animate-spin" size={20} />
                                ) : (
                                    <Sparkles size={20} />
                                )}
                                Rancang Kurikulum
                            </button>
                        </div>
                        <p className="text-xs text-slate-500">
                            AI akan merancang kurikulum belajar terstruktur (Pilar & Subtopik) dari topik tersebut sebelum membuat soal.
                        </p>
                    </div>

                    {/* RENDER CURRICULUM PILLARS */}
                    {pillars.length > 0 && (
                        <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
                            <div className="flex items-center justify-between px-2">
                                <h3 className="text-lg font-bold text-slate-700 flex items-center gap-2">
                                    📋 Kurikulum Terancang
                                </h3>
                                <button
                                    onClick={() => {
                                        const allKeys: string[] = [];
                                        if (selectedSubtopics.length < pillars.reduce((acc, p) => acc + p.subtopics.length, 0)) {
                                            pillars.forEach((p, pIdx) => {
                                                p.subtopics.forEach((s, sIdx) => {
                                                    allKeys.push(`${pIdx}-${sIdx}`);
                                                });
                                            });
                                        }
                                        setSelectedSubtopics(allKeys);
                                    }}
                                    className="text-xs font-bold text-indigo-600 hover:underline cursor-pointer select-none"
                                >
                                    {selectedSubtopics.length === pillars.reduce((acc, p) => acc + p.subtopics.length, 0) ? 'Kosongkan Semua' : 'Pilih Semua'}
                                </button>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {pillars.map((pillar, pIdx) => (
                                    <div key={pIdx} className="bg-slate-50/70 border border-slate-200/60 rounded-3xl p-5 hover:shadow-md transition-shadow">
                                        <div className="mb-3">
                                            <h4 className="font-bold text-slate-800 text-base">{pillar.title}</h4>
                                            <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">{pillar.description}</p>
                                        </div>
                                        <div className="space-y-2 pt-2 border-t border-slate-200/50">
                                            {pillar.subtopics.map((sub, sIdx) => {
                                                const key = `${pIdx}-${sIdx}`;
                                                const isChecked = selectedSubtopics.includes(key);
                                                return (
                                                    <div 
                                                        key={sIdx} 
                                                        onClick={() => toggleSubtopic(pIdx, sIdx)}
                                                        className="flex items-center space-x-2 text-xs text-slate-600 cursor-pointer select-none"
                                                    >
                                                        <div className={`w-4 h-4 rounded border flex items-center justify-center transition-all ${isChecked ? 'bg-indigo-600 border-indigo-600 text-white' : 'border-slate-300'}`}>
                                                            {isChecked && <CheckCircle2 size={10} />}
                                                        </div>
                                                        <span className={isChecked ? 'font-medium text-indigo-900' : 'text-slate-500'}>
                                                            {sub}
                                                        </span>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </motion.div>
                    )}
                </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* --- COMMON CONTROLS --- */}
        <div className="space-y-6">
           {inputMethod === 'upload' && (
              <div className="bg-indigo-50/50 p-5 rounded-2xl border border-indigo-100">
                 <label className="flex items-center text-xs font-bold text-indigo-600 uppercase tracking-widest mb-2">
                    <Target size={14} className="mr-1" /> Fokus Topik (Wajib)
                 </label>
                 <input 
                   type="text" 
                   value={topic} 
                   onChange={(e) => setTopic(e.target.value)} 
                   placeholder="e.g. Bab 3 Fotosintesis..." 
                   className="w-full bg-white border border-slate-200 rounded-xl p-3 text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent font-medium"
                 />
              </div>
           )}

           {/* --- AI BRAIN CONTROL --- */}
           <div className="bg-white/50 p-4 rounded-3xl border border-white shadow-sm flex flex-col md:flex-row gap-4 items-center">
              {/* Provider Switcher — hide for Antigravity (always Gemini) */}
              {connectionModeState !== 'antigravity' && (
                <div className="flex bg-slate-200/50 p-1.5 rounded-xl shrink-0">
                  <button 
                     onClick={() => handleProviderChange('gemini')}
                     className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center transition-all ${provider === 'gemini' ? 'bg-white shadow-sm text-indigo-600' : 'text-slate-500 hover:text-slate-700'}`}
                  >
                     <Zap size={14} className="mr-1.5" /> Gemini
                  </button>
                </div>
              )}
              {/* Antigravity badge */}
              {connectionModeState === 'antigravity' && (
                <div className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 border border-emerald-200 rounded-xl shrink-0 text-xs font-bold text-emerald-700">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse inline-block" />
                  Antigravity
                </div>
              )}
            {/* Model Selector Row */}
            <div className="flex gap-2 items-center flex-1 w-full">
              {/* Model Dropdown */}
              <div className="relative flex-1 w-full font-bold">
                 <select 
                    value={modelId}
                    onChange={(e) => setModelId(e.target.value)}
                    disabled={isLoadingModels || dynamicModels.length === 0}
                    className="w-full appearance-none bg-white border border-slate-200 text-slate-700 font-bold text-sm rounded-xl px-4 py-2.5 pr-10 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 disabled:opacity-50"
                 >
                    {dynamicModels.length > 0 ? (
                       dynamicModels.map(m => (
                          <option key={m.id || "unknown"} value={m.id || ""}>{m.label || "Unknown Model"}</option>
                       ))
                    ) : (
                       <option value="">{getConnectionMode() !== 'vertex' ? 'Gagal memuat model. Silakan fetch ulang.' : (getApiKey(provider) || import.meta.env.VITE_USE_VERTEX_EXPRESS === 'true' ? 'Gagal memuat model' : 'Masukkan API Key di Settings')}</option>
                    )}
                 </select>
                 <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-slate-500">
                    {isLoadingModels ? <RefreshCw className="animate-spin" size={14} /> : <ChevronDown size={14} />}
                 </div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  setIsLoadingModels(true);
                  try {
                    const mode = getConnectionMode();
                    if (mode === "antigravity") {
                      setDynamicModels(ANTIGRAVITY_MODELS);
                      setModelId(ANTIGRAVITY_MODELS[0]?.id || "gemini-3.5-flash");
                    } else if (mode === "9router" || mode === "custom") {
                      await fetchCustomModels();
                    } else {
                      setDynamicModels(AVAILABLE_MODELS);
                      setModelId(AVAILABLE_MODELS[0]?.id || "gemini-3.5-flash");
                    }
                  } catch (e: any) {
                    console.error("Fetch model error:", e);
                  } finally {
                    setIsLoadingModels(false);
                  }
                }}
                disabled={isLoadingModels}
                className="px-3.5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm active:scale-95 transition-all shrink-0 disabled:opacity-50"
                title="Fetch daftar model AI terbaru dari provider"
              >
                <RefreshCw size={14} className={isLoadingModels ? "animate-spin" : ""} />
                <span className="hidden sm:inline">Fetch Model</span>
              </button>
            </div>
           </div>

           {/* --- FOLDER CONTROL --- */}
           <div className="bg-white/50 p-4 rounded-3xl border border-white shadow-sm flex items-center">
              <div className="flex items-center gap-2 text-slate-500 mr-4">
                 <Folder size={18} />
                 <span className="text-sm font-bold">Folder</span>
              </div>
              <input 
                 type="text" 
                 value={folder}
                 onChange={(e) => setFolder(e.target.value)}
                 placeholder="Opsional: Nama folder (misal: Biologi, UTS)"
                 className="flex-1 bg-white border border-slate-200 text-slate-700 font-medium text-sm rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
              />
           </div>

           {/* Mode Selection with Tactile Cards */}
           <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {MODE_CARDS.map((m) => (
                 <button 
                    key={m.id} 
                    onClick={() => setMode(m.id)} 
                    className={`
                        relative p-4 rounded-3xl text-left transition-all btn-tactile
                        ${mode === m.id 
                            ? `${m.color} bg-white border-b-4 shadow-lg scale-[1.02]` 
                            : 'bg-white border-slate-200 border-b-4 text-slate-500 hover:bg-slate-50 hover:border-slate-300'}
                    `}
                    style={{ borderColor: mode === m.id ? 'currentColor' : undefined }} // Use text color for active border
                 >
                    <div className="flex justify-between mb-2">
                        <m.icon size={24} /> 
                        {mode === m.id && <div className="bg-current rounded-full p-0.5"><CheckCircle2 size={14} className="text-white"/></div>}
                    </div>
                    <div className="font-bold text-sm">{m.label}</div>
                    <div className="text-[10px] opacity-70 font-medium">{m.desc}</div>
                 </button>
              ))}
           </div>

           {/* BLOOM LEVEL SELECTOR (MULTI-SELECT) */}
           <div className="bg-white/50 p-5 rounded-3xl border border-white shadow-sm">
                <label className="flex items-center text-xs font-bold text-slate-500 uppercase tracking-widest mb-3">
                    <TrendingUp size={14} className="mr-1.5" /> Level Kognitif (Bisa pilih &gt; 1)
                </label>
                <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
                    {BLOOM_LEVELS.map(level => {
                        const isSelected = examStyles.includes(level.id);
                        return (
                            <button
                                key={level.id}
                                onClick={() => toggleExamStyle(level.id)}
                                className={`
                                    relative p-2 rounded-xl text-center transition-all 
                                    ${isSelected ? 'bg-indigo-600 text-white shadow-md transform scale-[1.02]' : 'bg-white border border-slate-200 text-slate-500 hover:bg-indigo-50'}
                                `}
                            >
                                {isSelected && (
                                    <div className="absolute top-1 right-1 bg-white text-indigo-600 rounded-full p-0.5">
                                        <Check size={8} strokeWidth={4} />
                                    </div>
                                )}
                                <div className="text-xs font-bold">{level.label.split(':')[0]}</div>
                                <div className={`text-[10px] ${isSelected ? 'opacity-90' : 'opacity-80'}`}>{level.desc}</div>
                            </button>
                        );
                    })}
                </div>

                 {/* PERCENTAGE DISTRIBUTION SLIDERS (shows when >1 level selected) */}
                 {examStyles.length > 1 && (
                     <div className="mt-4 pt-4 border-t border-slate-100">
                         <div className="flex items-center justify-between mb-4">
                             <span className="text-[10px] font-bold text-indigo-500 uppercase tracking-widest">Atur Distribusi Soal per Level</span>
                             <span className="text-[10px] text-slate-400 font-medium">Total: 100% ({questionCount} soal)</span>
                         </div>
                         <div className="space-y-4">
                             {examStyles.map((style, i) => {
                                 const levelInfo = BLOOM_LEVELS.find(l => l.id === style);
                                 const pct = bloomPercentages[style] || 0;
                                 const qCount = Math.round((pct / 100) * questionCount);
                                 const dotColors = ['bg-blue-500', 'bg-indigo-500', 'bg-violet-500', 'bg-purple-500', 'bg-fuchsia-500'];
                                 const txtColors = ['text-blue-600', 'text-indigo-600', 'text-violet-600', 'text-purple-600', 'text-fuchsia-600'];
                                 const colorClass = dotColors[i % dotColors.length].replace('bg-', '');
                                 return (
                                     <div key={style} className="flex flex-col gap-1">
                                         <div className="flex items-center justify-between">
                                             <div className="flex items-center gap-2">
                                                 <div className={`w-2 h-2 rounded-full ${dotColors[i % dotColors.length]} shrink-0`} />
                                                 <span className={`text-xs font-bold ${txtColors[i % txtColors.length]}`}>{levelInfo?.label.split(':')[0]}</span>
                                             </div>
                                             <span className="text-xs font-bold text-slate-600 w-20 text-right">{pct}% ({qCount})</span>
                                         </div>
                                         <input 
                                             type="range" 
                                             min="0" 
                                             max="100" 
                                             value={pct}
                                             onChange={(e) => handlePercentageChange(style, parseInt(e.target.value))}
                                             className={`w-full h-1.5 bg-slate-100 rounded-full appearance-none cursor-pointer accent-${colorClass}`}
                                             style={{
                                                accentColor: `var(--tw-colors-${colorClass.split('-')[0]}-${colorClass.split('-')[1]})`
                                             }}
                                         />
                                     </div>
                                 );
                             })}
                         </div>
                         <p className="text-[10px] text-slate-400 mt-4 text-center">⚡ Geser slider untuk mengatur proporsi soal. Total otomatis 100%.</p>
                     </div>
                 )}
           </div>

           {/* CUSTOM PROMPT */}
           <button onClick={() => setShowAdvanced(!showAdvanced)} className="flex items-center text-xs font-bold text-indigo-500 hover:underline mx-auto">
                <Settings2 size={12} className="mr-1" /> {showAdvanced ? "Sembunyikan Opsi Tambahan" : "Tampilkan Opsi Tambahan (Prompt Khusus)"}
           </button>

           <AnimatePresence>
                {showAdvanced && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden space-y-4">
                        <div className="bg-white p-4 rounded-2xl border border-indigo-100 shadow-sm">
                            <label className="flex items-center text-xs font-bold text-indigo-500 uppercase tracking-widest mb-2">
                                <MessageSquarePlus size={14} className="mr-1.5" /> Custom Instruksi
                            </label>
                            <textarea 
                                value={customPrompt}
                                onChange={(e) => setCustomPrompt(e.target.value)}
                                placeholder="Contoh: Buat soal yang lucu, fokus pada tanggal sejarah, atau gunakan bahasa gaul..."
                                className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/50 resize-none h-24"
                            />
                        </div>

                        {/* --- TOGGLES --- */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <button 
                                onClick={() => setEnableRetention(!enableRetention)}
                                className={`flex items-center justify-between p-4 rounded-2xl border-2 transition-all ${enableRetention ? 'bg-indigo-50 border-indigo-200 shadow-inner' : 'bg-white border-transparent hover:border-slate-200'}`}
                            >
                                <div className="flex items-center">
                                    <div className={`p-2.5 rounded-xl mr-3 ${enableRetention ? 'bg-indigo-500 text-white' : 'bg-slate-100 text-slate-500'}`}>
                                        <BrainCircuit size={20} />
                                    </div>
                                    <div className="text-left">
                                        <span className={`block font-bold text-sm ${enableRetention ? 'text-indigo-900' : 'text-slate-600'}`}>Sticky Mode</span>
                                    </div>
                                </div>
                                <div className={`w-10 h-6 rounded-full p-1 transition-colors ${enableRetention ? 'bg-indigo-500' : 'bg-slate-200'}`}><motion.div className="w-4 h-4 bg-white rounded-full shadow-sm" animate={{ x: enableRetention ? 16 : 0 }} /></div>
                            </button>

                            <button 
                                onClick={() => setEnableMixedTypes(!enableMixedTypes)}
                                className={`flex items-center justify-between p-4 rounded-2xl border-2 transition-all ${enableMixedTypes ? 'bg-fuchsia-50 border-fuchsia-200 shadow-inner' : 'bg-white border-transparent hover:border-slate-200'}`}
                            >
                                <div className="flex items-center">
                                    <div className={`p-2.5 rounded-xl mr-3 ${enableMixedTypes ? 'bg-fuchsia-500 text-white' : 'bg-slate-100 text-slate-500'}`}>
                                        <Shuffle size={20} />
                                    </div>
                                    <div className="text-left">
                                        <span className={`block font-bold text-sm ${enableMixedTypes ? 'text-fuchsia-900' : 'text-slate-600'}`}>Variasi Soal</span>
                                    </div>
                                </div>
                                <div className={`w-10 h-6 rounded-full p-1 transition-colors ${enableMixedTypes ? 'bg-fuchsia-500' : 'bg-slate-200'}`}><motion.div className="w-4 h-4 bg-white rounded-full shadow-sm" animate={{ x: enableMixedTypes ? 16 : 0 }} /></div>
                            </button>
                        </div>
                    </motion.div>
                )}
           </AnimatePresence>

           {/* SLIDER + PRESETS */}
           <div className="bg-white/50 p-5 rounded-3xl border border-white shadow-sm">
               <div className="flex justify-between items-center mb-3">
                   <span className="text-xs font-bold text-slate-500 uppercase tracking-widest">Jumlah Soal</span>
                   <div className="flex items-center gap-2">
                       <button 
                         onClick={() => setQuestionCount(Math.max(5, questionCount - 5))}
                         className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 font-black text-sm flex items-center justify-center transition-colors"
                       >−</button>
                       <input
                         type="number"
                         min="5"
                         max="200"
                         value={questionCount}
                         onChange={(e) => {
                           const val = parseInt(e.target.value);
                           if (!isNaN(val) && val >= 1 && val <= 200) setQuestionCount(val);
                         }}
                         className="w-14 text-center text-xl font-black text-indigo-600 bg-transparent border-b-2 border-indigo-200 focus:border-indigo-500 outline-none"
                       />
                       <button 
                         onClick={() => setQuestionCount(Math.min(200, questionCount + 5))}
                         className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 font-black text-sm flex items-center justify-center transition-colors"
                       >+</button>
                   </div>
               </div>
               <input 
                 type="range" min="5" max="200" step="5" 
                 value={questionCount} 
                 onChange={(e) => setQuestionCount(parseInt(e.target.value))} 
                 className="w-full h-3 bg-slate-200 rounded-full appearance-none cursor-pointer accent-indigo-600 hover:accent-indigo-500" 
               />
               <div className="flex justify-between text-[10px] text-slate-500 mt-2 font-bold px-1">
                   <span>5</span><span>50</span><span>100</span><span>200</span>
               </div>
               
               {/* Quick Presets */}
               <div className="flex gap-2 mt-3">
                 {[10, 25, 50, 100, 200].map(preset => (
                   <button
                     key={preset}
                     onClick={() => setQuestionCount(preset)}
                     className={`flex-1 py-1.5 rounded-xl text-xs font-bold transition-all ${
                       questionCount === preset 
                         ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-500/30' 
                         : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                     }`}
                   >
                     {preset}
                   </button>
                 ))}
               </div>

               {/* Warning for >50 */}
               {questionCount > 50 && (
                 <div className="mt-3 p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-2">
                   <span className="text-amber-500 text-sm shrink-0">⚠️</span>
                   <p className="text-[10px] text-amber-700 font-medium leading-relaxed">
                     Jumlah &gt;50 membutuhkan waktu lebih lama dan kuota AI lebih banyak. Pastikan material yang diberikan cukup kaya untuk menghasilkan soal unik.
                   </p>
                 </div>
               )}
            </div>
         </div>

           <div className="mt-8 space-y-4">
           {!isAllowedToGenerate && (
               <div className="bg-rose-50 border border-rose-200 text-rose-800 p-4 rounded-2xl text-sm flex items-start shadow-sm">
                  <Settings2 className="mr-3 shrink-0 mt-0.5 text-rose-600" size={18} />
                  <div>
                     <span className="font-bold block mb-1">Akses Pembuatan Kuis Terbatas</span>
                     <p className="opacity-90">Hanya akun terdaftar (ayintaput@gmail.com, farreladitya38@gmail.com) yang diizinkan untuk men-generate kuis baru. Anda tetap dapat belajar menggunakan kuis yang sudah ada di Workspace.</p>
                  </div>
               </div>
           )}

           {isAllowedToGenerate && !hasApiKey && (
               <div className="bg-amber-50 border border-amber-200 text-amber-800 p-4 rounded-2xl text-sm flex items-start shadow-sm">
                  <Settings2 className="mr-3 shrink-0 mt-0.5 text-amber-600" size={18} />
                  <div>
                     <span className="font-bold block mb-1">API Key Belum Diatur</span>
                     <p className="opacity-90">Fitur "Generate AI" dinonaktifkan. Silakan atur API Key (Gemini) di menu <b>Settings</b> untuk mulai membuat soal otomatis.</p>
                     <p className="text-xs mt-2 text-amber-700 font-medium">💡 Terdapat tutorial cara mendapatkan API Key di menu Settings.</p>
                  </div>
               </div>
           )}

            <div className="flex gap-4">
              <button 
                onClick={handleFlashcardStart} 
                disabled={!isReady || isGenerating || !hasApiKey || !isAllowedToGenerate} 
                className={`btn-tactile flex-1 py-4 rounded-2xl font-bold text-lg shadow-xl flex items-center justify-center transition-all ${(!hasApiKey || !isAllowedToGenerate) ? 'bg-slate-200 text-slate-500 border-slate-300 cursor-not-allowed shadow-none' : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'}`}
              >
                <Layers className="mr-2" size={20} />
                Flashcard
              </button>
              <button 
                onClick={handleStart} 
                disabled={!isReady || isGenerating || !hasApiKey || !isAllowedToGenerate} 
                className={`btn-tactile flex-[2] py-4 rounded-2xl font-bold text-lg shadow-xl flex items-center justify-center transition-all ${(!hasApiKey || !isAllowedToGenerate) ? 'bg-slate-200 text-slate-500 border-slate-300 cursor-not-allowed shadow-none' : 'bg-slate-900 border-slate-700 text-white shadow-slate-900/10 hover:bg-slate-800'}`}
              >
                 {isGenerating ? <RefreshCw className="animate-spin mr-2" /> : <Sparkles className={`mr-2 ${(!hasApiKey || !isAllowedToGenerate) ? 'text-slate-500 fill-slate-400' : 'fill-yellow-400 text-yellow-400'}`} />}
                 Mulai Quiz
              </button>
            </div>
         </div>

      </motion.div>

      <StudyScheduler isOpen={isSchedulerOpen} onClose={() => setIsSchedulerOpen(false)} defaultTopic={topic} />
      <AnimatePresence>
        {isReviewing && (
          <FlashcardScreen 
            questions={dueCards} 
            onClose={() => { 
              setIsReviewing(false); 
              getDueItems().then(items => {
                if (items) setDueCards(items.map(i => i.content as Question));
              });
            }} 
          />
        )}
      </AnimatePresence>
    </div>
  );
};
