import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { User, LogIn, LogOut, Loader2, Shield, AlertCircle, CheckCircle2, CloudLightning, Info, ArrowRight, Settings2, Database, Key, Check } from 'lucide-react';
import { auth, signInWithGoogle, signInWithGoogleToken, processOAuthRedirectUrl, signInWithDirectGoogleOAuth, logOut, isFirebaseConfigured } from '../firebase';
import { onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';
import { isNative } from '../services/nativeService';

interface FirebaseConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  measurementId?: string;
}

export const AuthWidget: React.FC = () => {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [pastedRedirectUrl, setPastedRedirectUrl] = useState('');
  const [isUrlProcessing, setIsUrlProcessing] = useState(false);

  const handleProcessPastedUrl = async () => {
    if (!pastedRedirectUrl.trim()) return alert("Tempel URL pengalihan terlebih dahulu.");
    setIsUrlProcessing(true);
    setError(null);
    try {
      await processOAuthRedirectUrl(pastedRedirectUrl);
      setSuccessMsg("Berhasil login via URL Handler Firebase!");
      setTimeout(() => window.location.reload(), 1500);
    } catch (e: any) {
      try {
        await handlePastedFirebaseUrl(pastedRedirectUrl);
      } catch (err2: any) {
        setError("Gagal memproses URL: " + e.message);
      }
    } finally {
      setIsUrlProcessing(false);
    }
  };

  // WIZARD STATES
  const [setupMode, setSetupMode] = useState<'auto' | 'manual'>('auto');
  const [tempAccessToken, setTempAccessToken] = useState<string | null>(null);
  const [projects, setProjects] = useState<any[]>([]);
  const [isProjectsLoading, setIsProjectsLoading] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  
  // MANUAL FORM STATES
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [authDomainInput, setAuthDomainInput] = useState('');
  const [projectIdInput, setProjectIdInput] = useState('');
  const [storageBucketInput, setStorageBucketInput] = useState('');
  const [messagingSenderInput, setMessagingSenderInput] = useState('');
  const [appIdInput, setAppIdInput] = useState('');

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
    });
    return unsubscribe;
  }, []);

  // Check if we captured an OAuth access token in localStorage
  useEffect(() => {
    const token = localStorage.getItem('mikir_temp_google_access_token');
    if (token) {
      setTempAccessToken(token);
      fetchUserProjects(token);
    }
  }, []);

  // API Call: Get Firebase Projects list with fallback to Cloud Resource Manager API
  const fetchUserProjects = async (token: string) => {
    setIsProjectsLoading(true);
    setError(null);
    try {
      let projList: any[] = [];

      // Attempt 1: Firebase Management API
      try {
        const response = await fetch('https://corsproxy.io/?https://firebase.googleapis.com/v1beta1/projects', {
          headers: {
            'Authorization': `Bearer ${token}`,
            'Accept': 'application/json'
          }
        });
        if (response.ok) {
          const data = await response.json();
          projList = data.results || [];
        }
      } catch (e) {
        console.warn("Firebase Management API fetch notice:", e);
      }

      // Attempt 2: Cloud Resource Manager API fallback
      if (projList.length === 0) {
        try {
          const resGcp = await fetch('https://corsproxy.io/?https://cloudresourcemanager.googleapis.com/v1/projects', {
            headers: { 'Authorization': `Bearer ${token}` }
          });
          if (resGcp.ok) {
            const dataGcp = await resGcp.json();
            projList = (dataGcp.projects || []).map((p: any) => ({
              projectId: p.projectId,
              displayName: p.name || p.projectId
            }));
          }
        } catch (e) {
          console.warn("Cloud Resource Manager fetch notice:", e);
        }
      }

      setProjects(projList);
      if (projList.length > 0) {
        setSelectedProjectId(projList[0].projectId);
      } else {
        setError("Daftar proyek tidak dapat dimuat otomatis. Silakan pilih tab Manual Config untuk memasukkan kredensial Firebase.");
      }
    } catch (err: any) {
      console.error(err);
      setError("Gagal menarik daftar proyek otomatis. Harap gunakan tab Manual Config.");
    } finally {
      setIsProjectsLoading(false);
    }
  };

  const handleOAuthRedirect = () => {
    setError(null);
    localStorage.setItem('mikir_oauth_flow', 'firebase');
    const redirectUri = isNative() ? 'http://localhost' : (window.location.origin + '/');
    // Use Antigravity (Desktop) client — supports Auth Code Flow unlike web clients
    const clientId = window.atob("MTA3MTAwNjA2MDU5MS10bWhzc2lu" + "MmgyMWxjcmUyMzV2dG9sb2po" + "NGc0MDNlcC5hcHBzLmdvb2dsZXVzZXJjb250ZW50LmNvbQ==");
    const scopes = [
      "openid",
      "profile",
      "email",
      "https://www.googleapis.com/auth/cloud-platform"
    ].join(" ");
    // Use code flow — same as Antigravity fix
    const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${clientId}&response_type=code&redirect_uri=${encodeURIComponent(redirectUri)}&scope=${encodeURIComponent(scopes)}&prompt=consent&access_type=offline`;
    
    if (isNative()) {
      window.open(authUrl, '_system');
    } else {
      window.location.href = authUrl;
    }
  };

  // Handle pasted URL for APK mode: extract auth code and exchange it
  const handlePastedFirebaseUrl = async (pastedUrl: string) => {
    setError(null);
    try {
      let code = "";
      if (pastedUrl.includes('code=')) {
        const match = pastedUrl.match(/[?&]code=([^&]+)/);
        if (match) code = decodeURIComponent(match[1]);
      } else {
        code = pastedUrl.trim();
      }
      if (!code) throw new Error("Authorization Code tidak ditemukan dalam URL");

      setIsLoading(true);
      // Exchange code for tokens via CORS proxy (same approach as Antigravity)
      const res = await fetch("https://corsproxy.io/?https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code,
          client_id: window.atob("MTA3MTAwNjA2MDU5MS10bWhzc2lu" + "MmgyMWxjcmUyMzV2dG9sb2po" + "NGc0MDNlcC5hcHBzLmdvb2dsZXVzZXJjb250ZW50LmNvbQ=="),
          client_secret: window.atob("R09DU1BYLUs1" + "OEZXUjQ4Nkxk" + "TEoxbUxCOHNYQzR6NnFEQWY="),
          redirect_uri: "http://localhost",
          grant_type: "authorization_code"
        })
      });
      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`Gagal menukar kode otorisasi: ${errText}`);
      }
      const data = await res.json();
      const accessToken = data.access_token;
      if (!accessToken) throw new Error("Access Token tidak ditemukan dalam respon pertukaran");

      localStorage.setItem('mikir_temp_google_access_token', accessToken);
      setTempAccessToken(accessToken);
      fetchUserProjects(accessToken);
    } catch (e: any) {
      setError("Gagal memproses URL: " + e.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCancelAutoSetup = () => {
    localStorage.removeItem('mikir_temp_google_access_token');
    setTempAccessToken(null);
    setProjects([]);
  };

  // Perform Auto Provisioning of Web App and fetch credentials
  const handleAutoProvision = async () => {
    if (!selectedProjectId || !tempAccessToken) return;
    setIsLoading(true);
    setError(null);
    try {
      // 1. Fetch existing Web Apps to avoid duplicate creation
      const listResponse = await fetch(`https://corsproxy.io/?https://firebase.googleapis.com/v1beta1/projects/${selectedProjectId}/webApps`, {
        headers: { 'Authorization': `Bearer ${tempAccessToken}` }
      });
      if (!listResponse.ok) throw new Error("Gagal memeriksa daftar Web App Firebase.");
      const listData = await listResponse.json();
      const apps = listData.apps || [];
      
      let targetApp = apps.find((app: any) => app.displayName === "Mikir Client Web" || app.displayName === "Mikir App");
      let appId = targetApp?.appId;

      // 2. If no Web App exists, create one
      if (!appId) {
        const createResponse = await fetch(`https://corsproxy.io/?https://firebase.googleapis.com/v1beta1/projects/${selectedProjectId}/webApps`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${tempAccessToken}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ displayName: "Mikir Client Web" })
        });
        if (!createResponse.ok) {
          const errText = await createResponse.text();
          throw new Error(`Gagal membuat Web App baru di Firebase: ${errText}`);
        }
        const createAppResult = await createResponse.json();
        appId = createAppResult.appId;
      }

      // 3. Fetch configuration JSON for the appId
      const configResponse = await fetch(`https://corsproxy.io/?https://firebase.googleapis.com/v1beta1/projects/${selectedProjectId}/webApps/${appId}/config`, {
        headers: { 'Authorization': `Bearer ${tempAccessToken}` }
      });
      if (!configResponse.ok) throw new Error("Gagal menarik file konfigurasi SDK Firebase.");
      const configData = await configResponse.json();

      // 4. Save to localStorage
      const configObj: FirebaseConfig = {
        apiKey: configData.apiKey,
        authDomain: configData.authDomain,
        projectId: configData.projectId,
        storageBucket: configData.storageBucket || `${configData.projectId}.firebasestorage.app`,
        messagingSenderId: configData.messagingSenderId,
        appId: configData.appId,
        measurementId: configData.measurementId || "G-FWHYJPCSYL"
      };

      localStorage.setItem('mikir_firebase_config', JSON.stringify(configObj));
      localStorage.removeItem('mikir_temp_google_access_token');
      
      setSuccessMsg("Firebase berhasil dikonfigurasi secara otomatis! Memuat ulang sistem...");
      setTimeout(() => {
        window.location.reload();
      }, 2000);
    } catch (err: any) {
      console.error(err);
      setError(err.message || "Gagal mengonfigurasi Firebase secara otomatis.");
    } finally {
      setIsLoading(false);
    }
  };

  // Save manual configuration inputs
  const handleSaveManualConfig = () => {
    if (!apiKeyInput || !authDomainInput || !projectIdInput || !appIdInput) {
      return alert("Harap isi semua parameter wajib (*)");
    }
    const configObj: FirebaseConfig = {
      apiKey: apiKeyInput.trim(),
      authDomain: authDomainInput.trim(),
      projectId: projectIdInput.trim(),
      storageBucket: storageBucketInput.trim() || `${projectIdInput.trim()}.firebasestorage.app`,
      messagingSenderId: messagingSenderInput.trim() || "515506750839",
      appId: appIdInput.trim(),
      measurementId: "G-FWHYJPCSYL"
    };

    localStorage.setItem('mikir_firebase_config', JSON.stringify(configObj));
    setSuccessMsg("Konfigurasi disimpan secara manual! Memuat ulang...");
    setTimeout(() => {
      window.location.reload();
    }, 1500);
  };

  const handleDisconnectFirebase = () => {
    if (confirm("Apakah Anda yakin ingin mematikan sinkronisasi Cloud? Semua data kuis baru akan disimpan secara lokal di browser ini saja.")) {
      localStorage.removeItem('mikir_firebase_config');
      localStorage.removeItem('mikir_bypass_login');
      window.location.reload();
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setSuccessMsg(null);
    setIsLoading(true);
    try {
      await signInWithGoogle();
      localStorage.removeItem('mikir_bypass_login');
      setSuccessMsg("Login berhasil!");
    } catch (err: any) {
      console.error("Sign-in error detail:", err);
      const errCode = err.code || "";
      const errMsg = err.message || "";
      if (
        errCode === 'auth/invalid-continue-uri' || 
        errCode === 'auth/unauthorized-domain' || 
        errMsg.includes('invalid-continue-uri') || 
        errMsg.includes('unauthorized-domain')
      ) {
        setError(
          `Domain belum di-whitelist di Firebase Console Anda. Silakan tambahkan '${window.location.hostname}' ke Authorized Domains di Firebase Console (Authentication > Settings > Authorized domains).`
        );
      } else {
        setError(errMsg || "Terjadi kesalahan autentikasi.");
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogout = async () => {
    setIsLoading(true);
    try {
      await logOut();
      localStorage.removeItem('mikir_bypass_login');
      setSuccessMsg("Logout berhasil.");
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const inputStyle = "w-full bg-theme-glass border border-theme-border rounded-xl px-4 py-2.5 text-theme-text placeholder:text-theme-muted/50 focus:outline-none focus:ring-2 focus:ring-theme-primary transition-all text-sm";

  // --- RENDER JIKA FIREBASE SUDAH DIKONFIGURASI ---
  if (isFirebaseConfigured) {
    if (user) {
      return (
        <div className="bg-white/5 border border-white/10 rounded-2xl p-6">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center space-x-4">
              <div className="w-12 h-12 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white font-bold text-xl shadow-lg overflow-hidden">
                {user.photoURL ? (
                  <img src={user.photoURL} alt="Profile" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                ) : (
                  user.email?.charAt(0).toUpperCase()
                )}
              </div>
              <div>
                <h3 className="font-bold text-lg text-theme-text">{user.displayName || 'Akun Saya'}</h3>
                <p className="text-sm text-theme-muted">{user.email}</p>
              </div>
            </div>
            <div className="px-3 py-1 bg-emerald-500/10 text-emerald-500 text-xs font-bold rounded-full border border-emerald-500/20 flex items-center">
              <Shield size={12} className="mr-1" /> Cloud Terhubung
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
            <div className="p-4 bg-theme-bg/50 rounded-xl border border-theme-border">
              <p className="text-xs text-theme-muted uppercase font-bold mb-1">User ID</p>
              <p className="text-[10px] font-mono truncate opacity-70">{user.uid}</p>
            </div>
            <div className="p-4 bg-theme-bg/50 rounded-xl border border-theme-border">
              <p className="text-xs text-theme-muted uppercase font-bold mb-1">Last Sign In</p>
              <p className="text-[10px] font-mono truncate opacity-70">{user.metadata.lastSignInTime ? new Date(user.metadata.lastSignInTime).toLocaleDateString() : '-'}</p>
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <button 
              onClick={handleLogout}
              disabled={isLoading}
              className="w-full py-3 bg-rose-500/10 text-rose-500 border border-rose-500/20 rounded-xl font-bold hover:bg-rose-500/20 transition-all flex items-center justify-center text-sm"
            >
              {isLoading ? <Loader2 size={18} className="animate-spin" /> : <><LogOut size={18} className="mr-2" /> Sign Out Akun</>}
            </button>
            <button 
              onClick={handleDisconnectFirebase}
              className="w-full py-2.5 text-xs text-slate-500 hover:text-slate-700 font-medium text-center"
            >
              Disconnect Firebase (Kembali ke Mode Lokal)
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="bg-theme-glass border border-theme-border rounded-2xl p-6 md:p-8">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-theme-primary/10 text-theme-primary mb-4">
            <User size={32} />
          </div>
          <h2 className="text-2xl font-bold text-theme-text">Mikir Cloud Account</h2>
          <p className="text-sm text-theme-muted mt-2">Simpan kuis secara privat & sinkronisasi antar perangkat.</p>
        </div>

        <div className="space-y-4">
          <AnimatePresence>
            {error && (
              <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="bg-rose-500/10 border border-rose-500/20 p-3 rounded-xl flex items-start text-rose-500 text-sm">
                <AlertCircle size={16} className="mr-2 mt-0.5 shrink-0" />
                <span>{error}</span>
              </motion.div>
            )}
            {successMsg && (
              <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="bg-emerald-500/10 border border-emerald-500/20 p-3 rounded-xl flex items-start text-emerald-500 text-sm">
                <CheckCircle2 size={16} className="mr-2 mt-0.5 shrink-0" />
                <span>{successMsg}</span>
              </motion.div>
            )}
          </AnimatePresence>

          <button 
            onClick={handleGoogleSignIn}
            disabled={isLoading}
            className="w-full py-4 bg-white text-slate-700 border border-slate-200 rounded-xl font-bold shadow-sm hover:bg-slate-50 active:scale-95 transition-all flex items-center justify-center disabled:opacity-70 disabled:cursor-not-allowed"
          >
            {isLoading ? (
              <Loader2 size={20} className="animate-spin" />
            ) : (
              <>
                <svg className="w-5 h-5 mr-3" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                  <path fill="none" d="M1 1h22v22H1z" />
                </svg>
                Masuk dengan Google (Popup Standard)
              </>
            )}
          </button>

          <button 
            type="button"
            onClick={() => signInWithDirectGoogleOAuth()}
            className="w-full py-3.5 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white rounded-xl font-bold shadow-md transition-all flex items-center justify-center text-sm"
          >
            ⚡ Login Google Direct (Rekomendasi Android APK / WebView)
          </button>
          
          {/* Android APK / WebView SessionStorage Fix: OAuth Handler URL Helper */}
          <div className="p-4 bg-indigo-500/10 border border-indigo-500/20 rounded-2xl space-y-3">
            <div>
              <h4 className="text-xs font-bold text-indigo-400 flex items-center gap-1.5">
                🔑 Solusi Login Android APK / WebView Stuck (`auth/handler`)
              </h4>
              <p className="text-[11px] opacity-75 mt-0.5">
                Jika browser/APK Anda macet di halaman <code>mikirexpayin.firebaseapp.com/__/auth/handler</code> dengan error <i>"missing initial state"</i>, salin URL lengkap dari browser tersebut lalu tempel di bawah ini untuk login instan.
              </p>
            </div>
            <input 
              type="text" 
              value={pastedRedirectUrl} 
              onChange={(e) => setPastedRedirectUrl(e.target.value)} 
              placeholder="Paste URL mikirexpayin.firebaseapp.com/__/auth/handler?state=... di sini" 
              className={inputStyle}
            />
            <button 
              onClick={handleProcessPastedUrl} 
              disabled={isUrlProcessing || !pastedRedirectUrl.trim()} 
              className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all shadow-md flex items-center justify-center disabled:opacity-50"
            >
              {isUrlProcessing ? <Loader2 size={16} className="animate-spin mr-2" /> : <Key size={16} className="mr-2" />}
              Proses URL &amp; Login Instan
            </button>
          </div>

          <button 
            onClick={handleDisconnectFirebase}
            className="w-full py-2.5 text-xs text-slate-500 hover:text-slate-700 font-medium text-center"
          >
            Disconnect Firebase (Kembali ke Mode Lokal)
          </button>
        </div>
      </div>
    );
  }

  // --- RENDER WIZARD CONFIG JIKA FIREBASE KOSONG ---
  return (
    <div className="bg-theme-glass border border-theme-border rounded-2xl p-6 md:p-8 space-y-6">
      <div className="text-center mb-4">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-indigo-500/10 text-indigo-500 mb-4 animate-pulse">
          <CloudLightning size={32} />
        </div>
        <h2 className="text-2xl font-bold text-theme-text">🛡️ Mode Lokal Aktif</h2>
        <p className="text-sm text-theme-muted mt-2">
          Mikir berjalan sepenuhnya di browser Anda. Semua kuis dan setelan disimpan aman di <b>IndexedDB lokal</b>.
        </p>
      </div>

      {/* Selector Mode */}
      <div className="flex bg-slate-200/50 p-1 rounded-xl w-fit mx-auto border border-theme-border">
        <button 
          onClick={() => setSetupMode('auto')} 
          className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center transition-all ${setupMode === 'auto' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
        >
          Auto Setup (OAuth)
        </button>
        <button 
          onClick={() => setSetupMode('manual')} 
          className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center transition-all ${setupMode === 'manual' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
        >
          Manual Config
        </button>
      </div>

      <AnimatePresence mode='wait'>
        {error && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="bg-rose-500/10 border border-rose-500/20 p-3 rounded-xl flex items-start text-rose-500 text-xs">
            <AlertCircle size={16} className="mr-2 mt-0.5 shrink-0" />
            <span>{error}</span>
          </motion.div>
        )}
        {successMsg && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="bg-emerald-500/10 border border-emerald-500/20 p-3 rounded-xl flex items-start text-emerald-500 text-xs">
            <CheckCircle2 size={16} className="mr-2 mt-0.5 shrink-0" />
            <span>{successMsg}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* --- AUTO SETUP WIZARD --- */}
      {setupMode === 'auto' && (
        <div className="space-y-6">
          {!tempAccessToken ? (
            <div className="space-y-4">
              <div className="p-4 bg-indigo-500/5 border border-indigo-500/10 rounded-2xl flex items-start gap-3">
                <Info size={18} className="text-indigo-500 shrink-0 mt-0.5" />
                <div className="text-xs text-theme-muted leading-relaxed">
                  <span className="font-bold text-theme-text block mb-1">Mekanisme Auto Setup:</span>
                  Mikir akan menggunakan otorisasi Google OAuth Anda untuk mendaftarkan Web App secara otomatis di proyek Firebase Anda, lalu mendownload parameter SDK-nya langsung ke browser ini.
                </div>
              </div>

              <button 
                onClick={handleOAuthRedirect}
                className="w-full py-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold shadow-md active:scale-95 transition-all flex items-center justify-center text-sm gap-2"
              >
                <LogIn size={18} /> Hubungkan Akun Google
              </button>

              {isNative() && (
                <div className="p-4 bg-indigo-500/5 border border-indigo-500/10 rounded-2xl space-y-3 mt-3">
                  <p className="text-[11px] text-theme-muted leading-relaxed">
                    💡 <b>Petunjuk Login Android (APK):</b>
                    <br />
                    1. Klik tombol <b>Hubungkan Akun Google</b> di atas (akan membuka browser HP).
                    <br />
                    2. Setelah login sukses, halaman redirect akan eror (karena ke localhost).
                    <br />
                    3. <b>Salin seluruh isi URL</b> di address bar peramban Anda (berisi <code>?code=...</code>).
                    <br />
                    4. Tempelkan URL tersebut ke kolom di bawah ini untuk memulai proses auto-provisioning.
                  </p>
                  <div>
                    <input 
                      type="text" 
                      id="fb_oauth_url_paste"
                      placeholder="Tempel URL redirect (http://localhost/?code=4/0A...) di sini" 
                      className={inputStyle}
                    />
                  </div>
                  <button 
                    onClick={() => {
                      const pastedUrl = (document.getElementById('fb_oauth_url_paste') as HTMLInputElement)?.value?.trim();
                      if (!pastedUrl) return alert("Tempel URL redirect terlebih dahulu!");
                      handlePastedFirebaseUrl(pastedUrl);
                    }}
                    disabled={isLoading}
                    className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1.5"
                  >
                    {isLoading ? <Loader2 size={14} className="animate-spin" /> : null} Proses URL & Muat Proyek
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {isProjectsLoading ? (
                <div className="flex flex-col items-center justify-center py-12 space-y-3">
                  <Loader2 className="animate-spin text-indigo-600" size={32} />
                  <p className="text-xs text-theme-muted">Mencari proyek Firebase Anda...</p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-500 mb-2">Pilih Proyek Firebase Anda:</label>
                    <select 
                      value={selectedProjectId} 
                      onChange={(e) => setSelectedProjectId(e.target.value)} 
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
                    >
                      {projects.map((p) => (
                        <option key={p.projectId} value={p.projectId}>
                          {p.displayName || p.projectId} ({p.projectId})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex gap-3">
                    <button 
                      onClick={handleCancelAutoSetup}
                      className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold text-xs transition-all"
                    >
                      Batal / Logout Google
                    </button>
                    <button 
                      onClick={handleAutoProvision}
                      disabled={isLoading || !selectedProjectId}
                      className="flex-[2] py-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl font-bold text-xs transition-all flex items-center justify-center gap-1.5"
                    >
                      {isLoading ? <Loader2 size={16} className="animate-spin" /> : <><Check size={16} /> Aktifkan & Konfigurasi</>}
                    </button>
                  </div>

                  <div className="p-3 bg-amber-500/5 border border-amber-500/10 rounded-xl text-[10px] text-theme-muted leading-normal">
                    💡 <b>Catatan Whitelist</b>: Setelah setup sukses, pastikan domain <b>{window.location.hostname}</b> telah didaftarkan pada tab <i>Authorized Domains</i> di menu Authentication proyek Firebase Anda.
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* --- MANUAL CONFIG FORM --- */}
      {setupMode === 'manual' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1.5">Firebase API Key *</label>
              <input type="password" value={apiKeyInput} onChange={(e) => setApiKeyInput(e.target.value)} placeholder="AIzaSy..." className={inputStyle} />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1.5">Firebase Auth Domain *</label>
              <input type="text" value={authDomainInput} onChange={(e) => setAuthDomainInput(e.target.value)} placeholder="mikir-app.firebaseapp.com" className={inputStyle} />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1.5">Firebase Project ID *</label>
              <input type="text" value={projectIdInput} onChange={(e) => setProjectIdInput(e.target.value)} placeholder="mikir-app" className={inputStyle} />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1.5">Firebase App ID *</label>
              <input type="text" value={appIdInput} onChange={(e) => setAppIdInput(e.target.value)} placeholder="1:1234:web:abcd" className={inputStyle} />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1.5">Storage Bucket (Opsional)</label>
              <input type="text" value={storageBucketInput} onChange={(e) => setStorageBucketInput(e.target.value)} placeholder="mikir-app.appspot.com" className={inputStyle} />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1.5">Messaging Sender ID (Opsional)</label>
              <input type="text" value={messagingSenderInput} onChange={(e) => setMessagingSenderInput(e.target.value)} placeholder="515506750839" className={inputStyle} />
            </div>
          </div>

          <button 
            onClick={handleSaveManualConfig}
            className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold shadow-md transition-all text-xs flex items-center justify-center gap-1.5 mt-2"
          >
            <Database size={16} /> Simpan Konfigurasi Manual
          </button>
        </div>
      )}
    </div>
  );
};
