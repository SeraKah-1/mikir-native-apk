
import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ConfigScreen } from './components/ConfigScreen';
import { LoadingScreen } from './components/LoadingScreen';
import { QuizInterface } from './components/QuizInterface';
import { ResultScreen } from './components/ResultScreen';
import { SettingsScreen } from './components/SettingsScreen';
import { HistoryScreen } from './components/HistoryScreen';
import { Navigation } from './components/Navigation';
import { NeuroSyncDashboard } from './components/NeuroSyncDashboard';
import { FlashcardScreen } from './components/FlashcardScreen';
import { VirtualRoom } from './components/VirtualRoom';

import { generateQuiz } from './services/geminiService';
import { transformToMixed, shuffleOptions } from './services/questionTransformer'; 
import { 
  saveGeneratedQuiz, 
  getApiKey, 
  updateHistoryStats, 
  getSavedQuizzes, 
  deleteQuiz, 
  updateLocalQuizQuestions,
  searchCloudQuiz,
  downloadQuizFromCloud,
  unifiedSync,
  registerNetworkSyncListener,
  subscribeToQuizzes,
  flushPendingUploads,
  getConnectionMode
} from './services/storageService'; 

import { createRetentionSequence, NeuroSync } from './services/srsService'; 
import { checkAndTriggerNotification } from './services/notificationService';
import { notifyQuizReady } from './services/kaomojiNotificationService'; 
import { showErrorNotification } from './services/errorNotificationService';
import { initTheme } from './services/themeService'; 
import { loadSession, clearSession } from './services/quizSessionService';
import { QuizState, Question, QuizResult, ModelConfig, QuizMode, AppView, ExamStyle } from './types';
import { Info, CreditCard, AlertTriangle, Play, RotateCcw, X as XIcon, Loader2 } from 'lucide-react';
import { useAppStore } from './store/useAppStore';
import { auth, db, isFirebaseConfigured, processOAuthRedirectUrl } from './firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { SignInScreen } from './components/SignInScreen';
import { setWakelockRunning } from './services/wakelockService';

import { useAutoSave } from './hooks/useAutoSave';

const isVertexExpress = import.meta.env.VITE_USE_VERTEX_EXPRESS === 'true';
const isFirebaseVertexAI = import.meta.env.VITE_USE_FIREBASE_VERTEX_AI === 'true';
const isVertexAIEnabled = import.meta.env.VITE_USE_VERTEX_AI === 'true';

const isAiAvailableWithoutUserKey = isVertexExpress || isFirebaseVertexAI || isVertexAIEnabled;

const App: React.FC = () => {
  const {
    currentView, setCurrentView,
    quizState, setQuizState,
    questions, setQuestions,
    originalQuestions, setOriginalQuestions,
    result, setResult,
    activeQuizId, setActiveQuizId,
    lastConfig, setLastConfig,
    errorMsg, setErrorMsg,
    loadingStatus, setLoadingStatus,
    activeMode, setActiveMode,
    showAnalysis, setShowAnalysis,
    resetApp
  } = useAppStore();

  // ── EXIT CONFIRMATION STATE ──
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  // ── RESUME SESSION STATE ──
  const [pendingSession, setPendingSession] = useState<any>(null);
  // ── AUTHENTICATION STATES ──
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [authLoading, setAuthLoading] = useState(true);
  // Default to offline mode unless explicitly set to false
  const [bypassLogin, setBypassLogin] = useState(localStorage.getItem('mikir_bypass_login') !== 'false');

  const handleBypassLogin = () => {
    localStorage.setItem('mikir_bypass_login', 'true');
    setBypassLogin(true);
  };

  useEffect(() => {
    if (currentUser) {
      localStorage.removeItem('mikir_bypass_login');
      setBypassLogin(false);
    }
  }, [currentUser]);

  useAutoSave();

  useEffect(() => {
    const shouldWake = quizState === QuizState.QUIZ_ACTIVE || quizState === QuizState.PROCESSING || quizState === QuizState.FLASHCARDS;
    setWakelockRunning(shouldWake);
    return () => {
      setWakelockRunning(false);
    };
  }, [quizState]);

  useEffect(() => {
    initTheme();
    checkAndTriggerNotification();
    registerNetworkSyncListener();

    // Intercept Google OAuth redirect token (Implicit flow returns #access_token=...)
    const href = window.location.href;
    if (window.location.hash.includes('access_token') || window.location.hash.includes('id_token') || href.includes('access_token=') || href.includes('id_token=')) {
      processOAuthRedirectUrl(href).then(userRes => {
        if (userRes) {
          window.history.replaceState(null, "", window.location.pathname);
          console.log("[App] Firebase OAuth login successful:", userRes.email);
        }
      }).catch(err => {
        console.warn("Auto URL token parse notice:", err);
      });
    }

    // Intercept Google OAuth authorization code (Auth code flow for Antigravity and Firebase)
    const searchParams = new URLSearchParams(window.location.search);
    const code = searchParams.get('code');
    const oauthFlow = localStorage.getItem('mikir_oauth_flow');
    if (code && (oauthFlow === 'antigravity' || oauthFlow === 'firebase')) {
      window.history.replaceState(null, "", window.location.pathname);
      localStorage.removeItem('mikir_oauth_flow');
      
      const isFirebaseFlow = oauthFlow === 'firebase';
      // For both flows, redirect_uri must match what was used in the auth URL
      // Firebase: uses window.location.origin + "/" (from AuthWidget.handleOAuthRedirect)
      // Antigravity: also uses window.location.origin + "/"
      const redirectUriForExchange = window.location.origin + "/";

      // Exchange code for token using CORS Proxy
      fetch("https://corsproxy.io/?https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded"
        },
        body: new URLSearchParams({
          code: code,
          client_id: window.atob("MTA3MTAwNjA2MDU5MS10bWhzc2lu" + "MmgyMWxjcmUyMzV2dG9sb2po" + "NGc0MDNlcC5hcHBzLmdvb2dsZXVzZXJjb250ZW50LmNvbQ=="),
          client_secret: window.atob("R09DU1BYLUs1" + "OEZXUjQ4Nkxk" + "TEoxbUxCOHNYQzR6NnFEQWY="),
          redirect_uri: redirectUriForExchange,
          grant_type: "authorization_code"
        })
      })
      .then(res => {
        if (!res.ok) throw new Error("Token exchange failed");
        return res.json();
      })
      .then(data => {
        const accessToken = data.access_token;
        const refreshToken = data.refresh_token;
        if (!accessToken) throw new Error("No access token in response");

        if (isFirebaseFlow) {
          // For Firebase: store temp token so AuthWidget wizard can pick it up
          localStorage.setItem('mikir_temp_google_access_token', accessToken);
          window.location.reload();
          return;
        }

        // For Antigravity: save tokens and onboard
        localStorage.setItem('mikir_antigravity_token', accessToken);
        if (refreshToken) {
          localStorage.setItem('mikir_antigravity_refresh_token', refreshToken);
        }
        // Auto-switch connection mode to antigravity
        localStorage.setItem('glassquiz_connection_mode', 'antigravity');
        
        // Trigger onboarding/project load for Antigravity dynamically
        return fetch("https://corsproxy.io/?https://cloudcode-pa.googleapis.com/v1internal:loadCodeAssist", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${accessToken}`,
            "User-Agent": "google-api-nodejs-client/9.15.1",
            "X-Goog-Api-Client": "google-cloud-sdk vscode_cloudshelleditor/0.1",
            "Client-Metadata": JSON.stringify({ ideType: 9, platform: 3, pluginType: 2 })
          },
          body: JSON.stringify({ metadata: { ideType: 9, platform: 3, pluginType: 2 } })
        })
        .then(res => res.json())
        .then(onboardData => {
          let pId = onboardData.cloudaicompanionProject;
          if (typeof pId === 'object' && pId !== null && pId.id) pId = pId.id;
          if (pId) {
            localStorage.setItem('mikir_antigravity_project_id', pId);
            // Trigger onboard
            return fetch(`https://corsproxy.io/?https://cloudcode-pa.googleapis.com/v1internal:onboardUser`, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${accessToken}`,
                "User-Agent": "google-api-nodejs-client/9.15.1",
                "X-Goog-Api-Client": "google-cloud-sdk vscode_cloudshelleditor/0.1",
                "Client-Metadata": JSON.stringify({ ideType: 9, platform: 3, pluginType: 2 })
              },
              body: JSON.stringify({ metadata: { ideType: 9, platform: 3, pluginType: 2 } })
            });
          }
        });
      })
      .then(() => {
        console.log("OAuth code auth completed successfully!");
        window.location.reload();
      })
      .catch(err => {
        console.error("OAuth code auth error:", err);
        window.location.reload();
      });
      
      setCurrentView(AppView.SETTINGS);
    }

    // Background Checker for Due Items & Study Reminder
    const intervalId = setInterval(async () => {
       checkAndTriggerNotification();
       // Check SRS Due
       try {
         const items = await NeuroSync.getDueItems(null, "global");
         if (items && items.length > 5) {
             const lastSrsNotify = localStorage.getItem('srs_last_notify_date');
             const todayStr = new Date().toDateString();
             if (lastSrsNotify !== todayStr) {
                // To avoid import cycle/complexity just dynamically import or use the imported kaomoji method
                import('./services/kaomojiNotificationService').then(m => m.notifyReviewDue(items.length));
                localStorage.setItem('srs_last_notify_date', todayStr);
             }
         }
       } catch (e) {
           console.log("Check SRS background error:", e);
       }
       // Periodically retry pending uploads
       flushPendingUploads().catch(e => console.log("Flush pending background error:", e));
    }, 60000); // Check every minute

    let unsubQuizzes = () => {};

    // Firebase Auth Listener for Cloud Sync
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        try {
          // Force refresh token to verify if user still exists/is not deleted
          await user.getIdToken(true);
          
          // Write/update user profile in Firestore
          const userRef = doc(db, "users", user.uid);
          await setDoc(userRef, {
            uid: user.uid,
            email: user.email,
            displayName: user.displayName,
            photoURL: user.photoURL,
            lastLoginAt: serverTimestamp(),
            createdAt: serverTimestamp() // merge: true handles this safely
          }, { merge: true });

          // Fetch user doc to check role
          const docSnap = await getDoc(userRef);
          const userData = docSnap.exists() ? docSnap.data() : null;
          const isAdmin = userData?.role === 'admin';

          setCurrentUser({
            ...user,
            email: user.email,
            uid: user.uid,
            displayName: user.displayName,
            photoURL: user.photoURL,
            isAdmin
          });
          
          console.log("User logged in, triggering unified sync...");
          await unifiedSync().catch(e => console.error("Unified sync error", e));
          
          unsubQuizzes(); // cleanup previous
          unsubQuizzes = subscribeToQuizzes(() => {
              // Background sync success
          });
        } catch (authError) {
          console.error("Auth token refresh or verification failed, user might be deleted/kicked:", authError);
          await auth.signOut();
          setCurrentUser(null);
        }
      } else {
        setCurrentUser(null);
        unsubQuizzes();
      }
      setAuthLoading(false);
    });

    // --- SETUP IDLE REMINDER ---
    import('./services/kaomojiNotificationService').then(m => {
       m.requestKaomojiPermission();
       if (m.setupIdleReminders) m.setupIdleReminders();
    });

    // ── CHECK FOR RESUMABLE SESSION ──
    loadSession().then(async (session) => {
      if (session) {
        try {
          const savedQuizzes = await getSavedQuizzes();
          const sourceQuiz = savedQuizzes.find((q: any) => String(q.id) === String(session.quizId));
          if (sourceQuiz && sourceQuiz.questions && sourceQuiz.questions.length > 0) {
            setPendingSession({ session, quiz: sourceQuiz });
          } else {
            // Source quiz was deleted, clear stale session
            clearSession();
          }
        } catch (e) {
          console.error('[Session] Failed to load source quiz:', e);
          clearSession();
        }
      }
    });

    // Check shared quiz link
    const urlParams = new URLSearchParams(window.location.search);
    const shareId = urlParams.get('share');
    if (shareId) {
       searchCloudQuiz(shareId).then((quiz: any) => {
           if (quiz) {
               downloadQuizFromCloud(quiz).then(() => {
                   setQuestions(quiz.questions);
                   setOriginalQuestions(quiz.questions);
                   setActiveQuizId(quiz.id);
                   setQuizState(QuizState.CONFIG);
                   setCurrentView(AppView.GENERATOR);
                   // Clean up URL
                   window.history.replaceState({}, document.title, window.location.pathname);
               });
           }
       }).catch((err) => {
           alert("Gagal memuat kuis: " + err.message);
       });
    }

    return () => {
        unsubscribe();
        unsubQuizzes();
        clearInterval(intervalId);
    };
  }, []);
  const startQuizGeneration = async (files: File[] | null, config: ModelConfig) => {
    const apiKey = getApiKey(config.provider);
    const connMode = getConnectionMode();
    
    if (connMode === "vertex" && !apiKey && !isAiAvailableWithoutUserKey) {
      showErrorNotification({
        title: "Gagal Memulai Generate Quiz",
        action: "startQuizGeneration",
        whatHappened: "Proses generate quiz dibatalkan sebelum berjalan.",
        error: "API Key missing for Gemini",
        possibleCauses: [
          "API Key Gemini belum diisi di menu Settings.",
          "Mode backend/proxy tidak aktif sehingga key wajib tersedia di client."
        ]
      });
      return;
    }

    const fileCount = files ? files.length : 0;
    
    // SAFETY CHECK: File Size
    if (files) {
       const totalSize = Array.from(files).reduce((acc, f) => acc + f.size, 0);
       if (totalSize > 50 * 1024 * 1024) { // 50MB hard limit
          showErrorNotification({
            title: "Gagal Memproses Dokumen",
            action: "startQuizGeneration.fileSizeValidation",
            whatHappened: "Ukuran total file melewati batas maksimum 50MB.",
            error: `Total file size: ${(totalSize / 1024 / 1024).toFixed(2)} MB`,
            possibleCauses: [
              "Terlalu banyak file diunggah sekaligus.",
              "Ada satu/lebih file berukuran besar."
            ]
          });
          return;
       }
    }

    const hasLibrary = config.libraryContext && config.libraryContext.length > 0;
    
    setLoadingStatus(hasLibrary ? "Membaca Library..." : (fileCount > 0 ? `Membaca ${fileCount} Dokumen...` : "Menganalisis Topik..."));
    setQuizState(QuizState.PROCESSING); 
    setErrorMsg(null);
    setActiveMode(config.mode);
    setLastConfig({ files, config }); 

    setTimeout(async () => {
        try {
          let generatedQuestions: Question[] = [];
          let finalContext = "";

          // --- GENERATION ROUTING ---
          const result = await generateQuiz(
            apiKey,
            files,
            config.topic,
            config.modelId, 
            config.questionCount, 
            config.mode,
            config.examStyle,
            (status) => setLoadingStatus(status),
            [],
            config.customPrompt,
            config.libraryContext,
            config.conceptMap,
            config.bloomPercentages
          );
          generatedQuestions = result.questions;
          finalContext = result.contextText;
          
          // Cache conceptMap for "Add More" calls
          if (result.conceptMap && result.conceptMap.length > 0) {
            setLastConfig({ files, config: { ...config, conceptMap: result.conceptMap } });
          }
          
          if (!generatedQuestions || generatedQuestions.length === 0) {
            throw new Error("AI tidak menghasilkan soal. Coba topik lain.");
          }

          // --- APPLY CLIENT-SIDE TRANSFORMATIONS (AST 0 LATENCY) ---
          if (config.enableMixedTypes) {
             setLoadingStatus("Mengonversi Tipe Soal (Heuristic)...");
             generatedQuestions = transformToMixed(generatedQuestions);
          }

          // --- SHUFFLE OPTIONS (NEW) ---
          // Ensure options are randomized immediately after generation
          generatedQuestions = shuffleOptions(generatedQuestions);

          // --- APPLY RETENTION LOGIC ---
          setOriginalQuestions(generatedQuestions); // Save pure unique questions
          
          let playableQuestions = generatedQuestions;
          if (config.enableRetention) {
             setLoadingStatus("Menyusun Algoritma Retensi...");
             // Increase by ~60% (e.g. 10 -> 16 questions)
             playableQuestions = createRetentionSequence(generatedQuestions, 0.6);
          }
          
          setQuestions(playableQuestions);

          notifyQuizReady(playableQuestions.length);

          setLoadingStatus("Menyimpan Quiz...");
          try {
            const saveFileRef = files && files.length > 0 ? files[0] : null; 
            // Save ONLY ORIGINAL questions to history to save space/sanity
            await saveGeneratedQuiz(saveFileRef, config, generatedQuestions);
            const latest = await getSavedQuizzes();
            if (latest.length > 0) setActiveQuizId(latest[0].id);
          } catch (saveError) {
            console.error("Non-fatal error saving quiz:", saveError);
          }
          
          // CLEAR FILES FROM MEMORY after successful generation to prevent OOM
          setLastConfig({ files: null, config }); 
          
          setQuizState(QuizState.QUIZ_ACTIVE);

        } catch (error: any) {
          console.error("Generation Error:", error);
          const formattedError = showErrorNotification({
            title: "Generate Quiz Gagal",
            action: "startQuizGeneration.generateQuiz",
            whatHappened: "Sistem gagal membuat soal dari input yang diberikan.",
            error
          });
          setErrorMsg(formattedError);
          setQuizState(QuizState.ERROR);
        }
    }, 100);
  };

  const handleAddMoreQuestions = async (count: number) => {
    if (!lastConfig) return;
    setLoadingStatus(`Meracik ${count} soal tambahan...`);
    setQuizState(QuizState.PROCESSING);

    setTimeout(async () => {
        try {
            const existingTexts = originalQuestions.map(q => q.text);
            const apiKey = getApiKey(lastConfig.config.provider);
            const isConnModeExternal = getConnectionMode() !== 'vertex';
            if (!apiKey && !isAiAvailableWithoutUserKey && !isConnModeExternal) throw new Error("API Key missing");
            let newQuestions: Question[] = [];
            const { files, config } = lastConfig;
      
            if (config.provider === 'gemini') {
              const res = await generateQuiz(
                apiKey, files, config.topic, config.modelId, count, config.mode, config.examStyle,
                (status) => setLoadingStatus(status),
                existingTexts,
                config.customPrompt,
                config.libraryContext,
                config.conceptMap, // Reuse cached concept map from first generation
                config.bloomPercentages
              );
              newQuestions = res.questions;
            }
            
            // --- TRANSFORM NEW QUESTIONS TOO ---
            if (config.enableMixedTypes) {
               newQuestions = transformToMixed(newQuestions);
            }

            // --- SHUFFLE OPTIONS ---
            newQuestions = shuffleOptions(newQuestions);

            const maxId = Math.max(...(originalQuestions || []).map(q => q?.id || 0), 0);
            const indexedNewQuestions = (newQuestions || []).filter(q => q).map((q, i) => ({ ...q, id: maxId + i + 1 }));
            
            // Merge Originals
            const mergedOriginals = [...(originalQuestions || []), ...indexedNewQuestions];
            setOriginalQuestions(mergedOriginals);
            
            // Merge Playables (Use retention if previously enabled)
            let finalPlayable = mergedOriginals;
            if (config.enableRetention) {
               finalPlayable = createRetentionSequence(mergedOriginals, 0.6);
            }
            
            setQuestions(finalPlayable);
            
            if (activeQuizId) { await updateLocalQuizQuestions(activeQuizId, mergedOriginals); }
            setResult(null); 
            setQuizState(QuizState.QUIZ_ACTIVE); 
      
          } catch (e: any) {
            showErrorNotification({
              title: "Tambah Soal Gagal",
              action: "handleAddMoreQuestions",
              whatHappened: "Permintaan menambah soal dari sesi aktif tidak berhasil.",
              error: e
            });
            setQuestions(originalQuestions); 
            setQuizState(QuizState.RESULTS); 
          }
    }, 100);
  };

  const handleImportQuiz = (file: File) => {
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const content = e.target?.result as string;
        const importedData = JSON.parse(content);
        
        if (!importedData.questions || !Array.isArray(importedData.questions)) {
          throw new Error("Format file kuis tidak valid.");
        }

        setLoadingStatus("Mengimpor Kuis...");
        setQuizState(QuizState.PROCESSING);

        // Save to local history
        await saveGeneratedQuiz(null, {
          provider: importedData.provider || 'gemini',
          modelId: importedData.modelId || 'imported',
          questionCount: importedData.questions.length,
          mode: importedData.mode || QuizMode.STANDARD,
          examStyle: importedData.examStyle || [ExamStyle.C2_CONCEPT],
          topic: importedData.fileName || "Imported Quiz"
        }, importedData.questions);

        const latest = await getSavedQuizzes();
        if (latest.length > 0) {
           handleLoadHistory(latest[0]);
        }
        
        alert("Kuis berhasil diimpor!");
      } catch (err: any) {
        showErrorNotification({
          title: "Impor Kuis Gagal",
          action: "handleImportQuiz",
          whatHappened: "File kuis tidak bisa diproses atau disimpan.",
          error: err
        });
        setQuizState(QuizState.CONFIG);
      }
    };
    reader.readAsText(file);
  };
  
  const handleLoadHistory = (savedQuiz: any) => {
    const freshQuestions = savedQuiz.questions;
    
    setQuestions(freshQuestions);
    setOriginalQuestions(freshQuestions);
    setActiveMode(savedQuiz.mode);
    setActiveQuizId(savedQuiz.id);
    setErrorMsg(null);
    setResult(null);
    setQuizState(QuizState.QUIZ_ACTIVE);
    
    // Fallback for old history records that might have single string examStyle
    const rawExamStyle = savedQuiz.examStyle || savedQuiz.tags?.find((t:string) => t.startsWith('C'));
    const styles = Array.isArray(rawExamStyle) ? rawExamStyle : (rawExamStyle ? [rawExamStyle] : [ExamStyle.C2_CONCEPT]);

    setLastConfig({
       files: null,
       config: {
         provider: savedQuiz.provider || 'gemini',
         modelId: savedQuiz.modelId,
         questionCount: 10,
         mode: savedQuiz.mode,
         examStyle: styles, // Safe array
         topic: savedQuiz.topicSummary,
         customPrompt: "" 
       }
    });
    setCurrentView(AppView.GENERATOR);
  };

  const handleStartMixer = async (mixedQuestions: Question[]) => {
     // Already handled shuffle/transform in VirtualRoom logic usually, 
     // but safe to ensure options are randomized here too.
     const mixedAndShuffled = shuffleOptions(mixedQuestions);
     
     // ── FITUR 6: Save mixer as a persistent quiz entry ──
     try {
       const mixerConfig: ModelConfig = {
         provider: 'gemini',
         modelId: 'mixer',
         questionCount: mixedAndShuffled.length,
         mode: QuizMode.STANDARD,
         examStyle: [ExamStyle.C2_CONCEPT],
         topic: `Virtual Mixer (${mixedAndShuffled.length} soal)`,
       };
       await saveGeneratedQuiz(null, mixerConfig, mixedAndShuffled);
       const latest = await getSavedQuizzes();
       if (latest.length > 0) setActiveQuizId(latest[0].id);
     } catch (e) {
       console.error('[Mixer] Failed to save mixer quiz:', e);
     }
     
     setQuestions(mixedAndShuffled);
     setOriginalQuestions(mixedAndShuffled);
     setActiveMode(QuizMode.STANDARD);
     setErrorMsg(null);
     setResult(null);
     setLastConfig(null);
     setQuizState(QuizState.QUIZ_ACTIVE);
  };

  
  // NEW: Remix Handler
  const handleRemix = (sourceQuestions: Question[]) => {
     setLoadingStatus("Remixing Soal...");
     setQuizState(QuizState.PROCESSING);
     
     setTimeout(() => {
        // 1. Transform types (MCQ <-> T/F)
        // 2. Shuffle Options (Position)
        // 3. Shuffle Order
        const mixed = transformToMixed(sourceQuestions);
        const shuffledOptions = shuffleOptions(mixed);
        const finalMix = shuffledOptions.sort(() => Math.random() - 0.5);
        
        setQuestions(finalMix);
        setOriginalQuestions(finalMix); 
        setResult(null);
        setQuizState(QuizState.QUIZ_ACTIVE);
     }, 500);
  };
  
  const handleQuizComplete = async (finalResult: QuizResult) => {
    setResult(finalResult);
    setQuizState(QuizState.RESULTS);
    
    // ── FITUR 5: Clear session on quiz complete ──
    clearSession();
    
    if (activeQuizId) {
       const percentage = Math.round((finalResult.correctCount / finalResult.totalQuestions) * 100);
       updateHistoryStats(activeQuizId, percentage);
    }

    // --- AUTO-SYNC WRONG ANSWERS TO SRS ---
    // Will be implemented with Firebase later
  };

  const handleAnswerSubmit = async (questionIndex: number, selectedOption: any, isCorrect: boolean, scoreDelta: number) => {
    // Multiplayer logic removed
  };

  // ── FITUR 5: Decouple exit from reset ──
  // Exit now shows confirmation dialog instead of immediately resetting
  const handleExitQuiz = () => { 
    setShowExitConfirm(true);
  };

  // Called when user confirms they want to leave (progress is saved via QuizInterface auto-save)
  const handleConfirmExit = () => {
    setShowExitConfirm(false);
    setQuizState(QuizState.CONFIG); 
    setCurrentView(AppView.GENERATOR);
    // DON'T call resetApp() — session is saved in QuizInterface
  };

  // Called when user explicitly wants to start over from scratch
  const handleResetFromScratch = () => {
    setShowExitConfirm(false);
    clearSession();
    resetApp();
    setCurrentView(AppView.GENERATOR);
  };

  // Resume a pending session
  const handleResumeSession = () => {
    if (!pendingSession) return;
    const { session, quiz } = pendingSession;
    
    setQuestions(quiz.questions);
    setOriginalQuestions(quiz.questions);
    setActiveQuizId(quiz.id);
    setActiveMode(session.mode || QuizMode.STANDARD);
    setErrorMsg(null);
    setResult(null);
    setQuizState(QuizState.QUIZ_ACTIVE);
    setCurrentView(AppView.GENERATOR);
    setPendingSession(null);
  };

  const handleDismissSession = () => {
    clearSession();
    setPendingSession(null);
  };
  
  const handleDeleteActiveQuiz = async () => { 
      if (activeQuizId) { 
          await deleteQuiz(activeQuizId); 
      } 
      resetApp(); 
  };
  
  const handleRetryMistakes = () => {
    if (!result) return;
    const wrongQuestionIds = result.answers.filter(a => !a.isCorrect).map(a => a.questionId);
    
    // Filter from 'questions' (which might contain repeats with unique IDs)
    const mistakesToRetry = questions.filter(q => wrongQuestionIds.includes(q.id));
    
    // Shuffle options again for retry!
    const reshuffledMistakes = shuffleOptions(mistakesToRetry);
    
    if (reshuffledMistakes.length > 0) { setQuestions(reshuffledMistakes); setResult(null); setQuizState(QuizState.QUIZ_ACTIVE); }
  };

  const handleRetryAll = () => { 
      // Retry the exact same session sequence, BUT reshuffle options so they don't memorize "Answer is A"
      const reshuffledQuestions = shuffleOptions(questions);
      setQuestions(reshuffledQuestions); 
      setResult(null); 
      setQuizState(QuizState.QUIZ_ACTIVE); 
  };

  const handleContinueQuiz = () => { if (questions.length > 0) setQuizState(QuizState.QUIZ_ACTIVE); };

  const handleStartFlashcards = (sourceQuestions: Question[]) => {
     setQuestions(sourceQuestions);
     setOriginalQuestions(sourceQuestions);
     setQuizState(QuizState.FLASHCARDS);
  };

  const renderContent = () => {
    if (quizState === QuizState.PROCESSING) return <LoadingScreen status={loadingStatus} />;
    
    if (quizState === QuizState.QUIZ_ACTIVE) {
        if (!questions || questions.length === 0) {
            return (
                <div className="flex flex-col items-center justify-center py-20 text-center">
                  <div className="text-6xl mb-4">(;X_X)</div>
                  <h2 className="text-2xl font-bold mb-2 text-rose-600">Terjadi Kesalahan</h2>
                  <p className="text-theme-muted mb-6">Data soal kosong atau corrupt.</p>
                  <button onClick={resetApp} className="px-6 py-2 bg-indigo-500 text-white rounded-xl">Kembali ke Beranda</button>
                </div>
            );
        }
        
        return (
          <QuizInterface 
            key={questions.map((q) => q.id).join('-')}
            onComplete={handleQuizComplete} 
            onExit={handleExitQuiz}
            onAnswerSubmit={handleAnswerSubmit}
          />
        );
    }

    if (quizState === QuizState.FLASHCARDS) {
        return (
            <FlashcardScreen 
                questions={questions} 
                onClose={handleExitQuiz} 
            />
        );
    }
    
    if (quizState === QuizState.RESULTS && result) {
        return (
            <ResultScreen 
              result={result} 
              questions={originalQuestions} 
              onReset={resetApp} 
              onExitToDashboard={() => {
                resetApp();
                setCurrentView(AppView.NEURO_SYNC);
              }}
              onRetryMistakes={handleRetryMistakes}
              onRetryAll={handleRetryAll}
              onDelete={handleDeleteActiveQuiz}
              onAddMore={lastConfig ? handleAddMoreQuestions : undefined}
              onRemix={handleStartMixer}
              activeQuizId={activeQuizId}
            />
        );
    }
    
    if (quizState === QuizState.ERROR) {
      return (
        <div className="text-center mt-20">
           <div className="bg-red-50/50 backdrop-blur-md border border-red-200 p-8 rounded-3xl inline-block max-w-md">
             <h3 className="text-red-800 text-xl font-medium mb-2">Oops!</h3>
             <p className="text-red-600 mb-6">{errorMsg}</p>
             <button onClick={resetApp} className="px-6 py-2 bg-red-100 text-red-700 rounded-xl hover:bg-red-200">Kembali</button>
           </div>
        </div>
      );
    }

    switch (currentView) {
      case AppView.SETTINGS: return <SettingsScreen />;
      case AppView.WORKSPACE: return <HistoryScreen onLoadHistory={handleLoadHistory} onStartFlashcards={handleStartFlashcards} onImportQuiz={handleImportQuiz} />; 
      case AppView.VIRTUAL_ROOM: return <VirtualRoom onStartMix={handleStartMixer} onStartFlashcards={handleStartFlashcards} />;
      case AppView.NEURO_SYNC: return <NeuroSyncDashboard keycardId="global" onExit={() => setCurrentView(AppView.GENERATOR)} />;
      case AppView.GENERATOR: default: 
        return (
            <ConfigScreen 
                onStart={startQuizGeneration} 
                onContinue={handleContinueQuiz}
                onStartFlashcards={handleStartFlashcards}
                hasActiveSession={questions.length > 0 && quizState === QuizState.CONFIG && !result}
                isAllowedToGenerate={
                  !isFirebaseConfigured ||
                  getConnectionMode() !== 'vertex' ||
                  Boolean(currentUser?.email && (
                    ['ayintaput@gmail.com', 'farreladitya38@gmail.com'].includes(currentUser.email.toLowerCase()) || 
                    currentUser?.isAdmin
                  ))
                }
            />
        );
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-theme-bg flex flex-col transition-colors duration-500">
        {/* Top navigation skeleton */}
        <div className="fixed top-0 left-0 right-0 z-50 px-4 pt-4">
          <div className="max-w-sm mx-auto flex items-center justify-center gap-2">
            {[1,2,3,4].map(i => (
              <div key={i} className="animate-pulse h-10 flex-1 rounded-full bg-white/10" style={{ animationDelay: `${i * 80}ms` }} />
            ))}
          </div>
        </div>
        {/* Main content skeleton */}
        <div className="flex-1 flex items-center justify-center p-6 pt-24">
          <div className="w-full max-w-xl space-y-6">
            {/* App logo area */}
            <div className="text-center space-y-4 mb-8">
              <div className="animate-pulse w-16 h-16 rounded-2xl bg-white/10 mx-auto" />
              <div className="animate-pulse h-7 w-40 rounded-full bg-white/10 mx-auto" />
              <div className="animate-pulse h-4 w-64 rounded-full bg-white/8 mx-auto" />
            </div>
            {/* Card skeleton */}
            <div className="bg-white/5 border border-white/10 rounded-3xl p-8 space-y-5">
              {[1,2,3].map(i => (
                <div key={i} className="animate-pulse h-14 rounded-2xl bg-white/10" style={{ animationDelay: `${i * 120}ms` }} />
              ))}
              <div className="animate-pulse h-12 rounded-2xl bg-white/15 mt-4" />
            </div>
            <p className="text-center text-xs font-bold text-white/30 uppercase tracking-wider animate-pulse">Memuat Mikir...</p>
          </div>
        </div>
      </div>
    );
  }

  if (!currentUser && isFirebaseConfigured && !bypassLogin) {
    return <SignInScreen onBypass={handleBypassLogin} />;
  }

  return (
    <div className="min-h-[100dvh] p-4 md:p-8 relative pb-24 transition-colors duration-500">
      <div className="fixed top-6 right-6 z-40 flex items-center space-x-3">
        <button 
          onClick={() => setShowAnalysis(!showAnalysis)}
          className="p-2 rounded-full bg-theme-glass border border-theme-border text-theme-muted hover:bg-theme-bg shadow-sm"
        >
          <Info size={24} />
        </button>
      </div>

      {/* ── RESUME SESSION BANNER ── */}
      <AnimatePresence>
        {pendingSession && quizState === QuizState.CONFIG && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="fixed top-4 left-1/2 -translate-x-1/2 z-50 w-full max-w-lg px-4"
          >
            <div className="bg-white/95 dark:bg-slate-800/95 backdrop-blur-xl border-2 border-indigo-200 dark:border-indigo-700 rounded-2xl p-5 shadow-2xl shadow-indigo-500/20">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-100 dark:bg-indigo-900/50 flex items-center justify-center shrink-0">
                  <AlertTriangle size={20} className="text-indigo-600 dark:text-indigo-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm">Quiz Belum Selesai</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Kamu punya sesi quiz yang belum selesai ({pendingSession.session.answers?.length || 0} soal sudah dijawab).
                  </p>
                  <div className="flex gap-2 mt-3">
                    <button
                      onClick={handleResumeSession}
                      className="flex items-center gap-1.5 px-4 py-2 bg-indigo-600 text-white rounded-xl text-xs font-bold hover:bg-indigo-700 transition-colors shadow-sm"
                    >
                      <Play size={14} /> Lanjutkan
                    </button>
                    <button
                      onClick={handleDismissSession}
                      className="flex items-center gap-1.5 px-4 py-2 bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-xl text-xs font-bold hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors"
                    >
                      <XIcon size={14} /> Abaikan
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── EXIT CONFIRMATION DIALOG ── */}
      <AnimatePresence>
        {showExitConfirm && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setShowExitConfirm(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white/95 dark:bg-slate-800/95 backdrop-blur-xl max-w-sm w-full rounded-3xl p-6 shadow-2xl border border-slate-200 dark:border-slate-700"
              onClick={e => e.stopPropagation()}
            >
              <div className="text-center mb-6">
                <div className="text-4xl mb-3">⚠️</div>
                <h3 className="text-lg font-black text-slate-800 dark:text-slate-100">Keluar dari Quiz?</h3>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-2">
                  Progress kamu tersimpan otomatis. Kamu bisa lanjutkan nanti.
                </p>
              </div>
              <div className="space-y-3">
                <button
                  onClick={() => setShowExitConfirm(false)}
                  className="w-full py-3 bg-indigo-600 text-white rounded-xl font-bold hover:bg-indigo-700 transition-colors flex items-center justify-center gap-2"
                >
                  <Play size={16} /> Lanjutkan Quiz
                </button>
                <button
                  onClick={handleConfirmExit}
                  className="w-full py-3 bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl font-bold hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors flex items-center justify-center gap-2"
                >
                  <XIcon size={16} /> Keluar (Progress Tersimpan)
                </button>
                <button
                  onClick={handleResetFromScratch}
                  className="w-full py-2.5 text-rose-500 dark:text-rose-400 text-sm font-bold hover:bg-rose-50 dark:hover:bg-rose-950/20 rounded-xl transition-colors flex items-center justify-center gap-2"
                >
                  <RotateCcw size={14} /> Mulai Ulang dari Awal
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showAnalysis && (
          <motion.div 
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-900/20 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setShowAnalysis(false)}
          >
            <div className="bg-theme-bg/90 backdrop-blur-xl max-w-lg w-full rounded-3xl p-8 shadow-2xl border border-theme-border" onClick={e => e.stopPropagation()}>
              <h2 className="text-xl font-bold mb-4 text-theme-text">Mikir ( @_@ )</h2>
              <p className="text-sm text-theme-text mb-4">
                Aplikasi ini berjalan 100% di browser kamu. Tidak ada backend server yang menyimpan data pribadimu kecuali kamu menghubungkan Firebase.
              </p>
              <div className="p-4 bg-theme-primary/10 rounded-xl mb-4 border border-theme-primary/20">
                <p className="text-xs text-theme-primary font-medium">Crafted with 🌽 by Bakwan Jagung</p>
              </div>
              <button onClick={() => setShowAnalysis(false)} className="w-full py-2 bg-theme-primary text-white rounded-xl">Tutup</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="max-w-7xl mx-auto pt-8">
        <AnimatePresence mode='wait'>
          <motion.div 
            key={currentView + quizState} 
            initial={{ opacity: 0, y: 8 }} 
            animate={{ opacity: 1, y: 0 }} 
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.25, 0.1, 0.25, 1] }}
            className="w-full"
            style={{ willChange: 'opacity, transform' }}
          >
            {renderContent()}
          </motion.div>
        </AnimatePresence>
      </div>

      {quizState !== QuizState.PROCESSING && quizState !== QuizState.QUIZ_ACTIVE && (
        <Navigation currentView={currentView} onChangeView={setCurrentView} />
      )}

      <div className="fixed bottom-1 left-0 w-full text-center z-40 pointer-events-none">
        <p className="text-[10px] text-theme-muted opacity-50 font-medium tracking-widest uppercase">
          crafted by Bakwan Jagung 🌽
        </p>
      </div>
    </div>
  );
};

export default App;
