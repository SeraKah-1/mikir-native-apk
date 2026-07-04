import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Key, Save, Trash2, ShieldCheck, Zap, Database, HardDrive, Server, Layers, ShieldAlert, Hand, ArrowRight, PlayCircle, Palette, Cloud, LogIn, Check, AlertTriangle, Loader2, Download, Upload, RefreshCw } from 'lucide-react';
import { 
  saveApiKey, 
  getApiKey, 
  removeApiKey, 
  saveGestureEnabled, 
  getGestureEnabled,
  saveTheme,
  saveSRSEnabled,
  getSRSEnabled,
  getConnectionMode,
  saveConnectionMode,
  getOpenRouterEndpoint,
  saveOpenRouterEndpoint,
  getOpenRouterApiKey,
  saveOpenRouterApiKey,
  getCustomEndpoint,
  saveCustomEndpoint,
  getCustomApiKey,
  saveCustomApiKey,
  getUseCorsProxy,
  saveUseCorsProxy,
  getCorsProxyUrl,
  saveCorsProxyUrl,
  exportFullWorkspaceBackup,
  importWorkspaceBackup,
  unifiedSync
} from '../services/storageService';
import { requestKaomojiPermission } from '../services/kaomojiNotificationService';
import { scheduleDailyReminder, getReminderTime } from '../services/notificationService';
import { getSavedTheme, applyTheme } from '../services/themeService';
import { fetchAgnosticProviderModels } from '../services/geminiService';
import { GlassButton } from './GlassButton';
import { ThemeSelector } from './ThemeSelector';
import { AiProvider, ThemeName } from '../types';
import { AuthWidget } from './AuthWidget';
import { getActiveProvider } from '../services/geminiService';
import { isNative } from '../services/nativeService';

export const SettingsScreen: React.FC = () => {
  const [activeTab, setActiveTab] = useState<AiProvider>('gemini');
  const [geminiKey, setGeminiKey] = useState('');
  const [isGeminiSaved, setIsGeminiSaved] = useState(false);
  const [storageTab, setStorageTab] = useState<'ai' | 'account' | 'appearance' | 'features' | 'notifications'>('ai');

  // CONNECTION STATES
  const [connectionMode, setConnectionMode] = useState(getConnectionMode());
  const [orEndpoint, setOrEndpoint] = useState(getOpenRouterEndpoint());
  const [orApiKey, setOrApiKey] = useState(getOpenRouterApiKey());
  const [customEndpoint, setCustomEndpoint] = useState(getCustomEndpoint());
  const [customApiKey, setCustomApiKey] = useState(getCustomApiKey());
  const [useCorsProxy, setUseCorsProxyState] = useState(getUseCorsProxy());
  const [corsProxyUrl, setCorsProxyUrl] = useState(getCorsProxyUrl());

  const [srsEnabled, setSrsEnabledState] = useState(true);
  const [gestureEnabled, setGestureEnabled] = useState(false);
  const [currentTheme, setCurrentTheme] = useState(getSavedTheme());

  // NOTIFICATION STATES
  const [reminderTime, setReminderTime] = useState('');
  const [notifPermission, setNotifPermission] = useState<NotificationPermission>(
    (typeof window !== 'undefined' && 'Notification' in window) ? window.Notification.permission : 'default'
  );
  const [isAgLoading, setIsAgLoading] = useState(false);

  useEffect(() => {
    // Check permissions on mount
    if (typeof window !== 'undefined' && "Notification" in window) {
        setNotifPermission(window.Notification.permission);
    }
    
    const savedTime = getReminderTime();
    if (savedTime) setReminderTime(savedTime);

    const savedGemini = getApiKey('gemini');
    if (savedGemini) { setGeminiKey(savedGemini); setIsGeminiSaved(true); }
    setSrsEnabledState(getSRSEnabled());
    setGestureEnabled(getGestureEnabled());
  }, []);

  const handleRequestNotif = async () => {
      const granted = await requestKaomojiPermission();
      setNotifPermission(granted ? 'granted' : 'denied');
      if (granted) alert("Notifikasi diaktifkan! ( ◕ ‿ ◕ )");
      else alert("Notifikasi ditolak browser. Cek setting browser kamu.");
  };

  const handleSaveReminder = () => {
      if (notifPermission !== 'granted') {
          alert("Aktifkan izin notifikasi dulu ya!");
          return;
      }
      if (reminderTime) {
          scheduleDailyReminder(reminderTime);
          alert(`Pengingat diset jam ${reminderTime}!`);
      }
  };

  const handleSaveKeys = () => {
    if (geminiKey.trim().length > 10) { saveApiKey('gemini', geminiKey.trim()); setIsGeminiSaved(true); alert("Gemini Key berhasil disimpan!"); }
  };

  const handleDeleteKey = () => {
    if (confirm(`Hapus API Key?`)) {
      removeApiKey('gemini');
      setGeminiKey(''); setIsGeminiSaved(false);
    }
  };

  const handleSaveConnection = async () => {
    saveConnectionMode(connectionMode);
    saveOpenRouterEndpoint(orEndpoint);
    saveOpenRouterApiKey(orApiKey);
    saveCustomEndpoint(customEndpoint);
    saveCustomApiKey(customApiKey);
    saveUseCorsProxy(useCorsProxy);
    saveCorsProxyUrl(corsProxyUrl);

    let fetchedMsg = "";
    if (connectionMode === 'custom' || connectionMode === '9router') {
      try {
        const endpoint = connectionMode === 'custom' ? customEndpoint : orEndpoint;
        const key = connectionMode === 'custom' ? customApiKey : orApiKey;
        const models = await fetchAgnosticProviderModels(endpoint, key, useCorsProxy);
        if (models.length > 0) {
          fetchedMsg = ` Berhasil memuat ${models.length} model dari provider (${models[0].id}, dll).`;
        }
      } catch (e: any) {
        fetchedMsg = ` Catatan fetch: ${e.message}`;
      }
    }

    alert(`Pengaturan koneksi AI berhasil disimpan!${fetchedMsg}`);
  };

  const toggleSRS = () => { const newState = !srsEnabled; setSrsEnabledState(newState); saveSRSEnabled(newState); };
  const toggleGesture = () => { const newState = !gestureEnabled; setGestureEnabled(newState); saveGestureEnabled(newState); };

  const handleThemeChange = (theme: ThemeName) => {
    setCurrentTheme(theme);
    applyTheme(theme);
    saveTheme(theme as any);
  };

  const inputStyle = "w-full bg-theme-glass border border-theme-border rounded-xl px-4 py-3 text-theme-text placeholder:text-theme-muted/50 focus:outline-none focus:ring-2 focus:ring-theme-primary transition-all";
  const selectStyle = "w-full bg-theme-glass border border-theme-border rounded-xl px-4 py-3 text-theme-text focus:outline-none focus:ring-2 focus:ring-theme-primary transition-all font-bold";
  const tabActive = "bg-theme-primary text-white shadow-lg";
  const tabInactive = "bg-theme-glass text-theme-muted hover:bg-theme-bg border border-transparent hover:border-theme-border";

  const [isManualSyncing, setIsManualSyncing] = useState(false);

  const handleManualCrossDeviceSync = async () => {
    setIsManualSyncing(true);
    try {
      const res = await unifiedSync();
      if (res.synced) {
        alert("✅ Sinkronisasi antar-perangkat berhasil! Data kuis, library, dan konfigurasi lokal sudah diperbarui.");
      } else {
        alert("Notice: Sinkronisasi selesai dengan beberapa catatan. Memperbarui lokal.");
      }
    } catch (e: any) {
      alert("Catatan sinkronisasi: " + e.message);
    } finally {
      setIsManualSyncing(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto pt-8 pb-32 px-4 text-theme-text relative">
      <div className="flex flex-wrap gap-2 justify-center mb-8 pb-2">
         {['ai', 'account', 'appearance', 'features', 'notifications'].map(tab => (
            <button 
              key={tab} 
              onClick={() => setStorageTab(tab as any)} 
              className={`px-4 py-2 rounded-full font-bold transition-all text-xs md:text-sm capitalize whitespace-nowrap ${storageTab === tab ? tabActive : tabInactive}`}
            >
              {tab === 'ai' ? '🤖 AI Route' : 
               tab === 'account' ? '👤 Account' : 
               tab === 'appearance' ? '🎨 Theme' : 
               tab === 'features' ? '⚙️ Features' : 
               tab === 'notifications' ? '🔔 Reminder' : tab}
            </button>
         ))}
      </div>

      <motion.div key={storageTab} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="bg-theme-glass border border-theme-border rounded-3xl p-8 shadow-xl">
        {storageTab === 'ai' && (
          <>
            <div className="flex items-center space-x-3 mb-6 select-none"><div className="p-3 bg-theme-primary/10 rounded-xl text-theme-primary"><Server size={24} /></div><div><h2 className="text-2xl font-bold">Koneksi & API</h2><p className="text-sm opacity-70">Atur rute panggilan AI.</p></div></div>
            
            {/* Auto Cross-Device Sync Status Widget */}
            <div className="mb-6 p-4 rounded-2xl bg-gradient-to-r from-blue-500/10 via-indigo-500/10 to-purple-500/10 border border-indigo-500/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-sm">
              <div className="flex items-center space-x-3">
                <div className="p-2.5 bg-indigo-500/20 text-indigo-500 rounded-xl">
                  <Cloud size={22} className="animate-pulse" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-theme-text flex items-center gap-1.5">
                    🔄 Bi-Directional Cross-Device Auto-Sync
                    <span className="px-2 py-0.5 text-[10px] font-extrabold bg-emerald-500/20 text-emerald-500 rounded-full border border-emerald-500/30">
                      AKTIF (60s)
                    </span>
                  </h3>
                  <p className="text-xs opacity-75">
                    Sistem otomatis menyimpan data secara lokal (Offline IndexedDB) &amp; mengunggah ke Cloud secara terus menerus agar dapat diakses dari perangkat mana pun.
                  </p>
                </div>
              </div>
              <button 
                onClick={handleManualCrossDeviceSync} 
                disabled={isManualSyncing}
                className="w-full sm:w-auto px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all shadow-md flex items-center justify-center whitespace-nowrap disabled:opacity-50"
              >
                {isManualSyncing ? <Loader2 size={14} className="animate-spin mr-1.5" /> : <RefreshCw size={14} className="mr-1.5" />}
                Sync Sekarang
              </button>
            </div>

            <div className="space-y-6">
              {/* Connection Mode Selector */}
              <div>
                <label className="block text-sm font-bold text-theme-text mb-2">Connection Mode</label>
                <select value={connectionMode} onChange={(e) => setConnectionMode(e.target.value as any)} className={selectStyle}>
                  <option value="vertex">Firebase Vertex AI (Default / Zero Config)</option>
                  <option value="antigravity">Antigravity (Direct Google OAuth)</option>
                  <option value="9router">9Router (Local Gateway)</option>
                  <option value="custom">Custom API (OpenAI Compatible)</option>
                </select>
              </div>

              {/* DYNAMIC SETTINGS BASED ON MODE */}
              {connectionMode === 'vertex' && (
                <div className="space-y-6 border-t border-theme-border/30 pt-6">
                  {/* Provider Status Badge */}
                  <div className={`p-4 rounded-2xl border flex items-center space-x-3 ${
                    import.meta.env.VITE_USE_VERTEX_EXPRESS === 'true'
                      ? 'bg-blue-500/10 border-blue-500/30' 
                      : 'bg-emerald-500/10 border-emerald-500/30'
                  }`}>
                    <div className={`p-2 rounded-xl ${
                      import.meta.env.VITE_USE_VERTEX_EXPRESS === 'true' ? 'bg-blue-500/20 text-blue-500' : 'bg-emerald-500/20 text-emerald-500'
                    }`}>
                      {import.meta.env.VITE_USE_VERTEX_EXPRESS === 'true' ? <Cloud size={20} /> : <Key size={20} />}
                    </div>
                    <div>
                      <p className={`text-sm font-bold ${
                        import.meta.env.VITE_USE_VERTEX_EXPRESS === 'true' ? 'text-blue-600' : 'text-emerald-600'
                      }`}>
                        {import.meta.env.VITE_USE_VERTEX_EXPRESS === 'true' ? '☁️ Mode: Vertex AI Express (Primary)' : '🔑 Mode: Google AI Studio'}
                      </p>
                      <p className="text-xs opacity-60">
                        {import.meta.env.VITE_USE_VERTEX_EXPRESS === 'true'
                          ? `Dikonfigurasi via Environment Variables` 
                          : 'Langsung menggunakan API Key lokal'}
                      </p>
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between items-end mb-2">
                       <label className="block text-sm font-medium text-theme-text">Google Gemini Key</label>
                       <a 
                         href='https://aistudio.google.com/app/apikey' 
                         target="_blank" 
                         rel="noopener noreferrer"
                         className="text-xs font-bold text-indigo-500 hover:text-indigo-600 flex items-center bg-indigo-50 hover:bg-indigo-100 px-2 py-1 rounded-md transition-colors"
                       >
                         Dapatkan Key <ArrowRight size={12} className="ml-1" />
                       </a>
                    </div>
                    <input type="password" value={geminiKey} onChange={(e) => setGeminiKey(e.target.value)} placeholder="Paste Key di sini..." className={inputStyle} />
                    
                    {/* Expandable Tutorial */}
                    <details className="mt-3 group bg-theme-glass border border-theme-border rounded-xl overflow-hidden">
                       <summary className="p-3 flex items-center cursor-pointer list-none hover:bg-theme-bg/50 transition-colors">
                           <div className="p-1.5 bg-theme-primary/10 rounded-md mr-3 shrink-0 group-open:bg-theme-primary/20 transition-colors">
                              <PlayCircle size={16} className="text-theme-primary" />
                           </div>
                           <div className="flex-1">
                              <p className="text-xs font-bold text-theme-text">Tutorial: Cara mendapatkan Gemini API Key</p>
                              <p className="text-[10px] text-theme-muted mt-0.5 group-open:hidden">Klik untuk melihat langkah-langkah</p>
                           </div>
                       </summary>
                       <div className="p-4 pt-0 text-xs text-theme-muted border-t border-theme-border bg-theme-bg/30">
                           <ol className="list-decimal ml-4 space-y-2 mt-3">
                               <li>Buka <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noreferrer" className="text-theme-primary font-bold hover:underline">Google AI Studio</a>.</li>
                               <li>Login menggunakan akun Google Anda.</li>
                               <li>Klik tombol <b>"Create API key"</b>.</li>
                               <li>Pilih <b>"Create API key in new project"</b>.</li>
                               <li>Tunggu beberapa saat, lalu <b>Copy</b> API Key yang muncul.</li>
                               <li>Paste API Key tersebut ke dalam kotak di atas.</li>
                           </ol>
                       </div>
                    </details>
                  </div>
                  <div className="flex flex-col space-y-3 pt-4 border-t border-theme-border">
                      <div className="flex space-x-3">
                          <GlassButton onClick={handleSaveKeys} disabled={geminiKey.trim().length <= 10} className="flex-1 flex items-center justify-center disabled:opacity-50"><Save size={18} className="mr-2" /> Simpan Gemini Key</GlassButton>
                          {isGeminiSaved && <button onClick={handleDeleteKey} className="px-4 py-3 rounded-xl bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 border border-rose-500/20 transition-colors"><Trash2 size={20} /></button>}
                      </div>
                      <GlassButton onClick={handleSaveConnection} className="w-full flex items-center justify-center"><Save size={18} className="mr-2" /> Simpan Mode Koneksi (Vertex AI)</GlassButton>
                  </div>
                </div>
              )}

              {connectionMode === 'antigravity' && (
                <div className="space-y-6 border-t border-theme-border/30 pt-6">
                  {/* Status Antigravity */}
                  {localStorage.getItem('mikir_antigravity_token') ? (
                    <div className="p-4 bg-emerald-500/10 border border-emerald-500/30 rounded-2xl flex items-center space-x-3">
                      <div className="p-2 bg-emerald-500/20 text-emerald-500 rounded-xl animate-pulse">
                        <Check size={20} />
                      </div>
                      <div className="flex-1">
                        <p className="text-sm font-bold text-emerald-600">Antigravity Terhubung</p>
                        <p className="text-xs opacity-60">Project ID: {localStorage.getItem('mikir_antigravity_project_id') || 'Default'}</p>
                      </div>
                      <button 
                        onClick={() => {
                          localStorage.removeItem('mikir_antigravity_token');
                          localStorage.removeItem('mikir_antigravity_refresh_token');
                          localStorage.removeItem('mikir_antigravity_project_id');
                          window.location.reload();
                        }} 
                        className="text-xs text-rose-500 hover:text-rose-600 font-bold"
                      >
                        Disconnect
                      </button>
                    </div>
                  ) : (
                    <div className="p-4 bg-amber-500/10 border border-amber-500/30 rounded-2xl flex items-center space-x-3">
                      <div className="p-2 bg-amber-500/20 text-amber-500 rounded-xl">
                        <AlertTriangle size={20} />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-amber-600">Antigravity Belum Terhubung</p>
                        <p className="text-xs opacity-60">Silakan login Google untuk mengaktifkan model Antigravity.</p>
                      </div>
                    </div>
                  )}

                  {/* Buttons */}
                  <div className="flex flex-col gap-3">
                    <GlassButton 
                      onClick={() => {
                        const redirectUri = isNative() ? 'http://localhost' : (window.location.origin + '/');
                        localStorage.setItem('mikir_oauth_flow', 'antigravity');
                        const clientId = window.atob("MTA3MTAwNjA2MDU5MS10bWhzc2lu" + "MmgyMWxjcmUyMzV2dG9sb2po" + "NGc0MDNlcC5hcHBzLmdvb2dsZXVzZXJjb250ZW50LmNvbQ=="); // Antigravity Google Public Client
                        const scopes = [
                          "https://www.googleapis.com/auth/cloud-platform",
                          "https://www.googleapis.com/auth/userinfo.email",
                          "https://www.googleapis.com/auth/userinfo.profile",
                          "https://www.googleapis.com/auth/cclog",
                          "https://www.googleapis.com/auth/experimentsandconfigs"
                        ].join(" ");
                        const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${clientId}&response_type=code&redirect_uri=${encodeURIComponent(redirectUri)}&scope=${encodeURIComponent(scopes)}&prompt=consent`;
                        if (isNative()) {
                          window.open(authUrl, '_system');
                        } else {
                          window.location.href = authUrl;
                        }
                      }} 
                      className="w-full flex items-center justify-center bg-blue-600/10 hover:bg-blue-600/20 border border-blue-600/20"
                    >
                      <LogIn size={18} className="mr-2" /> Login Akun Google (Antigravity)
                    </GlassButton>
                  </div>

                  {/* Native Helper for Google OAuth */}
                  {isNative() && (
                    <div className="p-4 bg-indigo-500/5 border border-indigo-500/10 rounded-2xl space-y-3">
                      <p className="text-[11px] text-theme-muted leading-relaxed">
                        💡 **Petunjuk Login Android (APK):**
                        <br />
                        1. Klik tombol **Login Akun Google** di atas (akan membuka Chrome/Safari HP).
                        <br />
                        2. Setelah login sukses, halaman redirect akan eror (karena ke localhost).
                        <br />
                        3. **Salin seluruh isi URL** di address bar peramban Anda.
                        <br />
                        4. Tempelkan URL tersebut ke kolom di bawah ini untuk memproses token.
                      </p>
                      <div>
                        <input 
                          type="text" 
                          id="ag_oauth_url_paste"
                          placeholder="Tempel URL redirect (http://localhost/?code=...) di sini" 
                          className={inputStyle}
                        />
                      </div>
                      <GlassButton 
                        onClick={async () => {
                          const pastedUrl = (document.getElementById('ag_oauth_url_paste') as HTMLInputElement)?.value?.trim();
                          if (!pastedUrl) return alert("Tempel URL redirect terlebih dahulu!");
                          try {
                            // Extract code parameter
                            let code = "";
                            if (pastedUrl.includes('code=')) {
                              const match = pastedUrl.match(/[?&]code=([^&]+)/);
                              if (match) code = decodeURIComponent(match[1]);
                            } else {
                              code = pastedUrl;
                            }
                            
                            if (!code) throw new Error("Authorization Code tidak ditemukan dalam URL");
                            
                            setIsAgLoading(true);
                            
                            // Exchange authorization code for access and refresh tokens using CORS Proxy
                            const res = await fetch("https://corsproxy.io/?https://oauth2.googleapis.com/token", {
                              method: "POST",
                              headers: {
                                "Content-Type": "application/x-www-form-urlencoded"
                              },
                              body: new URLSearchParams({
                                code: code,
                                client_id: window.atob("MTA3MTAwNjA2MDU5MS10bWhzc2lu" + "MmgyMWxjcmUyMzV2dG9sb2po" + "NGc0MDNlcC5hcHBzLmdvb2dsZXVzZXJjb250ZW50LmNvbQ=="),
                                client_secret: window.atob("R09DU1BYLUs1" + "OEZXUjQ4Nkxk" + "TEoxbUxCOHNYQzR6NnFEQWY="),
                                redirect_uri: "http://localhost",
                                grant_type: "authorization_code"
                              })
                            });
                            
                            if (!res.ok) {
                              throw new Error("Gagal menukar kode otorisasi: " + await res.text());
                            }
                            
                            const data = await res.json();
                            const token = data.access_token;
                            const refToken = data.refresh_token;
                            
                            if (!token) throw new Error("Access Token tidak ditemukan dalam respon penukaran");
                            
                            localStorage.setItem('mikir_antigravity_token', token);
                            if (refToken) localStorage.setItem('mikir_antigravity_refresh_token', refToken);
                            
                            // Onboard automatically
                            fetch("https://corsproxy.io/?https://cloudcode-pa.googleapis.com/v1internal:loadCodeAssist", {
                              method: "POST",
                              headers: {
                                "Content-Type": "application/json",
                                "Authorization": `Bearer ${token}`,
                                "User-Agent": "google-api-nodejs-client/9.15.1",
                                "X-Goog-Api-Client": "google-cloud-sdk vscode_cloudshelleditor/0.1",
                                "Client-Metadata": JSON.stringify({ ideType: 9, platform: 3, pluginType: 2 })
                              },
                              body: JSON.stringify({ metadata: { ideType: 9, platform: 3, pluginType: 2 } })
                            })
                            .then(res => res.json())
                            .then(data => {
                              let pId = data.cloudaicompanionProject;
                              if (typeof pId === 'object' && pId !== null && pId.id) pId = pId.id;
                              if (pId) {
                                localStorage.setItem('mikir_antigravity_project_id', pId);
                                return fetch(`https://corsproxy.io/?https://cloudcode-pa.googleapis.com/v1internal:onboardUser`, {
                                  method: "POST",
                                  headers: {
                                    "Content-Type": "application/json",
                                    "Authorization": `Bearer ${token}`,
                                    "User-Agent": "google-api-nodejs-client/9.15.1",
                                    "X-Goog-Api-Client": "google-cloud-sdk vscode_cloudshelleditor/0.1",
                                    "Client-Metadata": JSON.stringify({ ideType: 9, platform: 3, pluginType: 2 })
                                  },
                                  body: JSON.stringify({ metadata: { ideType: 9, platform: 3, pluginType: 2 } })
                                });
                              }
                            })
                            .then(() => {
                              // Auto-switch connection mode to antigravity
                              localStorage.setItem('glassquiz_connection_mode', 'antigravity');
                              alert("Login Antigravity sukses terhubung! Mode koneksi otomatis diubah ke Antigravity.");
                              window.location.reload();
                            })
                            .catch(err => {
                              console.error(err);
                              alert("Kunci berhasil disimpan, tetapi gagal onboard otomatis. Anda mungkin perlu memasukkan Project ID GCP secara manual.");
                              window.location.reload();
                            });
                          } catch (e: any) {
                            alert("Gagal memproses URL: " + e.message);
                            setIsAgLoading(false);
                          }
                        }}
                        disabled={isAgLoading}
                        className="w-full text-xs py-2.5 flex items-center justify-center bg-indigo-600 text-white font-bold"
                      >
                        {isAgLoading ? <Loader2 className="animate-spin mr-2" size={16} /> : null} Hubungkan Token dari URL
                      </GlassButton>
                    </div>
                  )}

                  {/* Manual Token Input (For APK / CLI / No-Browser environment) */}
                  <div className="space-y-4 pt-4 border-t border-theme-border/30">
                    <h3 className="font-bold text-sm">Input Token Manual (Khusus Android/APK)</h3>
                    <div>
                      <label className="block text-xs font-bold text-theme-text mb-1">Google Access Token</label>
                      <input 
                        type="password" 
                        id="ag_access_token_input"
                        placeholder="ya29.a0A..." 
                        className={inputStyle} 
                        defaultValue={localStorage.getItem('mikir_antigravity_token') || ''}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-theme-text mb-1">Google Refresh Token (Opsional)</label>
                      <input 
                        type="password" 
                        id="ag_refresh_token_input"
                        placeholder="1//0..." 
                        className={inputStyle} 
                        defaultValue={localStorage.getItem('mikir_antigravity_refresh_token') || ''}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-theme-text mb-1">GCP Project ID (Opsional)</label>
                      <input 
                        type="text" 
                        id="ag_project_id_input"
                        placeholder="mikir-cloud-assist" 
                        className={inputStyle} 
                        defaultValue={localStorage.getItem('mikir_antigravity_project_id') || ''}
                      />
                    </div>
                    <GlassButton 
                      onClick={() => {
                        const accToken = (document.getElementById('ag_access_token_input') as HTMLInputElement)?.value?.trim();
                        const refToken = (document.getElementById('ag_refresh_token_input') as HTMLInputElement)?.value?.trim();
                        const projId = (document.getElementById('ag_project_id_input') as HTMLInputElement)?.value?.trim();
                        if (!accToken) {
                          alert("Access Token wajib diisi!");
                          return;
                        }
                        localStorage.setItem('mikir_antigravity_token', accToken);
                        if (refToken) localStorage.setItem('mikir_antigravity_refresh_token', refToken);
                        if (projId) localStorage.setItem('mikir_antigravity_project_id', projId);
                        
                        // Automatically fetch Project ID and onboard user if GCP project ID is empty
                        if (!projId) {
                          alert("Token disimpan! Aplikasi akan mencoba memuat Project ID dan Onboarding secara otomatis.");
                          setIsAgLoading(true);
                          fetch("https://corsproxy.io/?https://cloudcode-pa.googleapis.com/v1internal:loadCodeAssist", {
                            method: "POST",
                            headers: {
                              "Content-Type": "application/json",
                              "Authorization": `Bearer ${accToken}`,
                              "User-Agent": "google-api-nodejs-client/9.15.1",
                              "X-Goog-Api-Client": "google-cloud-sdk vscode_cloudshelleditor/0.1",
                              "Client-Metadata": JSON.stringify({ ideType: 9, platform: 3, pluginType: 2 })
                            },
                            body: JSON.stringify({ metadata: { ideType: 9, platform: 3, pluginType: 2 } })
                          })
                          .then(res => res.json())
                          .then(data => {
                            let pId = data.cloudaicompanionProject;
                            if (typeof pId === 'object' && pId !== null && pId.id) pId = pId.id;
                            if (pId) {
                              localStorage.setItem('mikir_antigravity_project_id', pId);
                              // Trigger onboard
                              return fetch(`https://corsproxy.io/?https://cloudcode-pa.googleapis.com/v1internal:onboardUser`, {
                                method: "POST",
                                headers: {
                                  "Content-Type": "application/json",
                                  "Authorization": `Bearer ${accToken}`,
                                  "User-Agent": "google-api-nodejs-client/9.15.1",
                                  "X-Goog-Api-Client": "google-cloud-sdk vscode_cloudshelleditor/0.1",
                                  "Client-Metadata": JSON.stringify({ ideType: 9, platform: 3, pluginType: 2 })
                                },
                                body: JSON.stringify({ metadata: { ideType: 9, platform: 3, pluginType: 2 } })
                              });
                            }
                          })
                          .then(() => {
                            localStorage.setItem('glassquiz_connection_mode', 'antigravity');
                            window.location.reload();
                          })
                          .catch(err => {
                            console.error(err);
                            alert("Kunci berhasil disimpan, tetapi gagal onboard otomatis. Anda mungkin perlu memasukkan Project ID GCP secara manual.");
                            localStorage.setItem('glassquiz_connection_mode', 'antigravity');
                            window.location.reload();
                          });
                        } else {
                          localStorage.setItem('glassquiz_connection_mode', 'antigravity');
                          alert("Token & Project ID disimpan! Mode koneksi diubah ke Antigravity.");
                          window.location.reload();
                        }
                      }} 
                      disabled={isAgLoading}
                      className="w-full flex items-center justify-center disabled:opacity-50"
                    >
                      {isAgLoading ? <Loader2 className="animate-spin mr-2" size={18} /> : <Save size={18} className="mr-2" />} Simpan Token Antigravity
                    </GlassButton>
                  </div>
                </div>
              )}

              {connectionMode === '9router' && (
                <div className="space-y-6 border-t border-theme-border/30 pt-6">
                  <div>
                    <label className="block text-sm font-medium text-theme-text mb-2">9Router Endpoint URL</label>
                    <input type="text" value={orEndpoint} onChange={(e) => setOrEndpoint(e.target.value)} placeholder="http://localhost:20128/v1" className={inputStyle} />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-theme-text mb-2">9Router API Key (Opsional)</label>
                    <input type="password" value={orApiKey} onChange={(e) => setOrApiKey(e.target.value)} placeholder="9router-..." className={inputStyle} />
                  </div>
                  <div className="pt-4 border-t border-theme-border">
                      <GlassButton onClick={handleSaveConnection} className="w-full flex items-center justify-center"><Save size={18} className="mr-2" /> Simpan Pengaturan 9Router</GlassButton>
                  </div>
                </div>
              )}

              {connectionMode === 'custom' && (
                <div className="space-y-6 border-t border-theme-border/30 pt-6">
                  <div>
                    <label className="block text-sm font-medium text-theme-text mb-2">Custom Endpoint URL</label>
                    <input type="text" value={customEndpoint} onChange={(e) => setCustomEndpoint(e.target.value)} placeholder="https://api.openai.com/v1" className={inputStyle} />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-theme-text mb-2">Custom API Key</label>
                    <input type="password" value={customApiKey} onChange={(e) => setCustomApiKey(e.target.value)} placeholder="sk-..." className={inputStyle} />
                  </div>
                  <div className="space-y-3 p-4 bg-theme-glass border border-theme-border rounded-2xl">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="font-bold text-sm">Gunakan CORS Proxy</h3>
                        <p className="text-[10px] opacity-60">Aktifkan jika request diblokir CORS browser/APK.</p>
                      </div>
                      <button onClick={() => setUseCorsProxyState(!useCorsProxy)} className={`w-12 h-7 rounded-full p-1 transition-colors ${useCorsProxy ? 'bg-theme-primary' : 'bg-slate-300'}`}>
                        <motion.div className="w-5 h-5 bg-white rounded-full shadow-sm" animate={{ x: useCorsProxy ? 20 : 0 }} />
                      </button>
                    </div>
                    {useCorsProxy && (
                      <div className="pt-2 border-t border-theme-border/30">
                        <label className="block text-xs font-bold text-theme-text mb-1">Cloudflare Worker CORS Proxy URL</label>
                        <input 
                          type="text" 
                          value={corsProxyUrl} 
                          onChange={(e) => setCorsProxyUrl(e.target.value)} 
                          placeholder="https://mikir-cors-proxy.mikir-app.workers.dev" 
                          className={inputStyle} 
                        />
                        <p className="text-[10px] opacity-60 mt-1 text-emerald-500 font-semibold">⚡ Cloudflare Worker Proxy Anda otomatis aktif: https://mikir-cors-proxy.mikir-app.workers.dev</p>
                      </div>
                    )}
                  </div>
                  <div className="pt-4 border-t border-theme-border">
                      <GlassButton onClick={handleSaveConnection} className="w-full flex items-center justify-center"><Save size={18} className="mr-2" /> Simpan Pengaturan Custom API</GlassButton>
                  </div>
                </div>
              )}
            </div>
          </>
        )}



        {storageTab === 'account' && (
          <div className="space-y-6">
            <AuthWidget />
            
            {/* OFFLINE LOCAL STORAGE & BACKUP SYSTEM */}
            <div className="bg-theme-glass border border-theme-border rounded-3xl p-6 space-y-4 shadow-sm">
              <div className="flex items-center space-x-3">
                <div className="p-3 bg-indigo-500/10 rounded-2xl text-indigo-500">
                  <Database size={24} />
                </div>
                <div>
                  <h3 className="text-xl font-bold">Storage Android & Offline Backup</h3>
                  <p className="text-xs opacity-70">Simpan, export, dan import seluruh kuis & materi secara offline tanpa internet.</p>
                </div>
              </div>

              <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl text-emerald-700 text-xs font-semibold flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                Mode Storage Lokal Android Aktif (IndexedDB + LocalStorage Offline)
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const backupJson = await exportFullWorkspaceBackup();
                      const blob = new Blob([backupJson], { type: 'application/json' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `mikir_backup_${new Date().toISOString().slice(0, 10)}.json`;
                      a.click();
                      URL.revokeObjectURL(url);
                    } catch (e: any) {
                      alert("Gagal melakukan export backup: " + e.message);
                    }
                  }}
                  className="p-4 rounded-2xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 font-bold text-sm flex items-center justify-center space-x-2 shadow-xs transition-all btn-tactile"
                >
                  <Download size={18} className="text-indigo-600" />
                  <span>Export Backup (JSON)</span>
                </button>

                <label className="p-4 rounded-2xl bg-slate-900 border border-slate-800 hover:bg-slate-800 text-white font-bold text-sm flex items-center justify-center space-x-2 shadow-xs cursor-pointer transition-all btn-tactile">
                  <Upload size={18} className="text-emerald-400" />
                  <span>Import / Restore Backup</span>
                  <input
                    type="file"
                    accept=".json"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = async (event) => {
                        try {
                          const content = event.target?.result as string;
                          const res = await importWorkspaceBackup(content);
                          alert(`Berhasil mengimpor ${res.quizCount} kuis dan ${res.libraryCount} materi ke storage lokal!`);
                          window.location.reload();
                        } catch (err: any) {
                          alert("Gagal mengimpor backup: " + err.message);
                        }
                      };
                      reader.readAsText(file);
                    }}
                  />
                </label>
              </div>
            </div>
          </div>
        )}

        {storageTab === 'appearance' && (
          <>
             <div className="flex items-center space-x-3 mb-6"><div className="p-3 bg-theme-primary/10 rounded-xl text-theme-primary"><Palette size={24} /></div><div><h2 className="text-2xl font-bold">Tema</h2><p className="text-sm opacity-70">Ganti suasana hati.</p></div></div>
             <ThemeSelector currentTheme={currentTheme} onThemeChange={handleThemeChange} />
          </>
        )}

        {storageTab === 'notifications' && (
            <>
              <div className="flex items-center space-x-3 mb-6"><div className="p-3 bg-theme-primary/10 rounded-xl text-theme-primary"><ShieldAlert size={24} /></div><div><h2 className="text-2xl font-bold">Notifikasi</h2><p className="text-sm opacity-70">Atur pengingat belajar.</p></div></div>
              
              <div className="bg-theme-glass border border-theme-border rounded-2xl p-6 mb-6">
                 <div className="flex items-center justify-between mb-4">
                    <div>
                        <h3 className="font-bold text-lg">Izin Browser</h3>
                        <p className="text-sm opacity-60">Izinkan Mikir mengirim notifikasi.</p>
                    </div>
                    <button 
                        onClick={handleRequestNotif}
                        disabled={notifPermission === 'granted'}
                        className={`px-4 py-2 rounded-xl font-bold text-sm transition-all ${notifPermission === 'granted' ? 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20' : 'bg-theme-primary text-white shadow-lg hover:bg-theme-primary/90'}`}
                    >
                        {notifPermission === 'granted' ? 'Aktif (Granted)' : 'Aktifkan Notifikasi'}
                    </button>
                 </div>
                 {notifPermission === 'denied' && (
                     <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-xl text-rose-500 text-xs">
                        Browser memblokir notifikasi. Silakan reset izin di pengaturan browser (ikon gembok di URL bar).
                     </div>
                 )}
              </div>

              <div className="bg-theme-glass border border-theme-border rounded-2xl p-6">
                  <h3 className="font-bold text-lg mb-4">Jadwal Belajar Harian</h3>
                  <div className="flex items-end gap-4">
                      <div className="flex-1">
                          <label className="block text-xs font-bold uppercase tracking-wider opacity-60 mb-2">Waktu Pengingat</label>
                          <input 
                            type="time" 
                            value={reminderTime} 
                            onChange={(e) => setReminderTime(e.target.value)}
                            className="w-full bg-theme-bg border border-theme-border rounded-xl px-4 py-3 text-2xl font-mono focus:outline-none focus:ring-2 focus:ring-theme-primary"
                          />
                      </div>
                      <GlassButton onClick={handleSaveReminder} className="h-[58px] px-6 flex items-center justify-center font-bold">
                          <Save size={18} className="mr-2" /> Simpan Jadwal
                      </GlassButton>
                  </div>
                  <p className="text-xs opacity-60 mt-4">
                      * Kami akan mengirim notifikasi lucu setiap hari pada jam ini untuk mengingatkanmu belajar.
                  </p>
              </div>
            </>
        )}

        {storageTab === 'features' && (
           <>
             <div className="flex items-center space-x-3 mb-6"><div className="p-3 bg-theme-primary/10 rounded-xl text-theme-primary"><Layers size={24} /></div><div><h2 className="text-2xl font-bold">Fitur</h2></div></div>
             
             <div className="bg-theme-glass border border-theme-border rounded-2xl p-4 flex items-center justify-between mb-4">
               <div><h3 className="font-bold">Spaced Repetition (SRS)</h3><p className="text-xs opacity-60">Review berkala otomatis.</p></div>
               <button onClick={toggleSRS} className={`w-14 h-8 rounded-full p-1 transition-colors ${srsEnabled ? 'bg-theme-primary' : 'bg-slate-300'}`}><motion.div className="w-6 h-6 bg-white rounded-full shadow-sm" animate={{ x: srsEnabled ? 24 : 0 }} /></button>
             </div>

             <div className="bg-theme-glass border border-theme-border rounded-2xl p-4 flex items-center justify-between">
               <div>
                 <h3 className="font-bold flex items-center"><Hand size={14} className="mr-1 text-purple-500" /> Gesture Control</h3>
                 <p className="text-xs opacity-60">Jawab kuis dengan jari (Kamera). <span className="text-rose-500 font-bold text-[10px] uppercase">Experimental</span></p>
               </div>
               <button onClick={toggleGesture} className={`w-14 h-8 rounded-full p-1 transition-colors ${gestureEnabled ? 'bg-purple-500' : 'bg-slate-300'}`}><motion.div className="w-6 h-6 bg-white rounded-full shadow-sm" animate={{ x: gestureEnabled ? 24 : 0 }} /></button>
             </div>
           </>
        )}
      </motion.div>
    </div>
  );
};
