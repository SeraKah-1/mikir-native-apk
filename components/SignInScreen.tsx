import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { LogIn, Loader2, AlertCircle, ShieldCheck } from 'lucide-react';
import { signInWithGoogle, signInWithGoogleToken, signInWithDirectGoogleOAuth } from '../firebase';
import { isNative } from '../services/nativeService';

interface SignInScreenProps {
  onBypass?: () => void;
}

export const SignInScreen: React.FC<SignInScreenProps> = ({ onBypass }) => {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSignIn = async () => {
    setIsLoading(true);
    setError(null);
    try {
      await signInWithDirectGoogleOAuth();
    } catch (err: any) {
      console.error("Sign-in error detail:", err);
      setError(err.message || "Terjadi kesalahan saat masuk dengan Google.");
      setIsLoading(false);
    }
  };

  const [pastedUrl, setPastedUrl] = useState('');
  const [isProcessingToken, setIsProcessingToken] = useState(false);

  const handleNativeSignInRedirect = () => {
    setError(null);
    const redirectUri = 'http://localhost';
    const clientId = "681255809395-oo8ft2oprdrnp9e3aqf6av3hmdib135j.apps.googleusercontent.com"; // Firebase Gemini Client
    const scopes = [
      "openid",
      "profile",
      "email"
    ].join(" ");
    const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${clientId}&response_type=token%20id_token&redirect_uri=${encodeURIComponent(redirectUri)}&scope=${encodeURIComponent(scopes)}&prompt=consent`;
    window.open(authUrl, '_system');
  };

  const handleProcessPastedUrl = async () => {
    if (!pastedUrl.trim()) return alert("Tempel URL redirect terlebih dahulu!");
    setIsProcessingToken(true);
    setError(null);
    try {
      const hashParts = pastedUrl.split('#')[1] || pastedUrl.split('?')[1];
      if (!hashParts) throw new Error("URL tidak mengandung token");
      const params = new URLSearchParams(hashParts);
      const token = params.get('access_token');
      const idToken = params.get('id_token');
      if (!token || !idToken) throw new Error("Access Token atau ID Token tidak ditemukan dalam URL");
      
      await signInWithGoogleToken(idToken, token);
    } catch (e: any) {
      console.error(e);
      setError("Gagal masuk log: " + e.message);
    } finally {
      setIsProcessingToken(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gradient-to-tr from-slate-50 via-indigo-50/30 to-purple-50/40 overflow-hidden font-sans">
      
      {/* Premium Background decorative blur circles */}
      <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-indigo-200/40 rounded-full blur-[120px] pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-purple-200/40 rounded-full blur-[120px] pointer-events-none" />
      <div className="absolute top-[30%] right-[20%] w-[30%] h-[30%] bg-pink-200/20 rounded-full blur-[100px] pointer-events-none" />

      <motion.div 
        initial={{ opacity: 0, scale: 0.95, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.25, 0.1, 0.25, 1] }}
        className="w-full max-w-md bg-white/75 backdrop-blur-2xl border border-white/90 rounded-[2.5rem] p-8 md:p-10 shadow-2xl shadow-indigo-500/5 relative text-center flex flex-col items-center"
      >
        {/* App Logo */}
        <div className="mb-8 select-none">
          <h1 className="text-5xl font-black tracking-tighter">
            <span className="bg-clip-text text-transparent bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-600">
              Mikir
            </span>
            <span className="font-light opacity-40 text-3xl ml-1 text-slate-500">( @_@ )</span>
          </h1>
          <p className="text-xs text-slate-400 font-bold uppercase tracking-widest mt-2">Peta Pemahaman & Simulasi AI</p>
        </div>

        {/* Feature Highlights */}
        <div className="w-full space-y-4 mb-10 text-left bg-slate-50/50 p-5 rounded-3xl border border-slate-200/40">
          <div className="flex items-start gap-3">
            <div className="p-1.5 bg-indigo-100 text-indigo-600 rounded-lg mt-0.5"><ShieldCheck size={16} /></div>
            <div>
              <h3 className="text-xs font-bold text-slate-700">Akses Kuis Terpusat</h3>
              <p className="text-[11px] text-slate-500 mt-0.5">Semua kuis yang dibagikan dan di-generate dapat diakses secara real-time oleh semua anggota.</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <div className="p-1.5 bg-indigo-100 text-indigo-600 rounded-lg mt-0.5"><ShieldCheck size={16} /></div>
            <div>
              <h3 className="text-xs font-bold text-slate-700">Keamanan Cloud</h3>
              <p className="text-[11px] text-slate-500 mt-0.5">Seluruh progress belajar tersimpan aman dalam database cloud Google Firebase.</p>
            </div>
          </div>
        </div>

        {/* Sign In Button */}
        {!isNative() ? (
          <button
            onClick={handleSignIn}
            disabled={isLoading}
            className="w-full py-4 bg-slate-900 text-white font-bold rounded-2xl shadow-xl shadow-slate-900/10 hover:bg-slate-800 hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200 flex items-center justify-center gap-3 disabled:opacity-55 disabled:pointer-events-none"
          >
            {isLoading ? (
              <>
                <Loader2 size={20} className="animate-spin text-white" />
                <span>Menghubungkan Google...</span>
              </>
            ) : (
              <>
                <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                  <path d="M12.24 10.285V14.4h6.887c-.648 2.41-2.519 4.114-5.136 4.114-3.44 0-6.228-2.77-6.228-6.171 0-3.4 2.788-6.171 6.228-6.171 1.56 0 2.977.576 4.074 1.526l3.056-2.972C19.121 2.378 15.937 1 12.24 1 5.866 1 .7 6.035.7 12.229c0 6.193 5.166 11.23 11.54 11.23 6.64 0 11.057-4.526 11.057-11.229 0-.756-.086-1.32-.236-1.943H12.24z"/>
                </svg>
                <span>Masuk dengan Google</span>
              </>
            )}
          </button>
        ) : (
          <div className="w-full space-y-3">
            <button
              onClick={handleNativeSignInRedirect}
              disabled={isLoading || isProcessingToken}
              className="w-full py-4 bg-slate-900 text-white font-bold rounded-2xl shadow-xl shadow-slate-900/10 hover:bg-slate-800 transition-all duration-200 flex items-center justify-center gap-3"
            >
              <LogIn size={20} />
              <span>Login via Browser HP</span>
            </button>

            <div className="p-4 bg-indigo-500/5 border border-indigo-500/10 rounded-2xl space-y-2.5 text-left">
              <p className="text-[10px] text-slate-500 leading-relaxed font-medium">
                💡 **Cara Login di APK:**
                <br />
                1. Klik **Login via Browser HP** (akan membuka Chrome/Safari).
                <br />
                2. Selesaikan login Google. Halaman redirect akan eror localhost (wajar).
                <br />
                3. **Salin seluruh alamat URL** browser tersebut, tempel ke kolom di bawah, lalu klik tombol masuk.
              </p>
              <input
                type="text"
                placeholder="Tempel URL redirect (http://localhost/#access_token=...) di sini"
                value={pastedUrl}
                onChange={(e) => setPastedUrl(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
              />
              <button
                onClick={handleProcessPastedUrl}
                disabled={isProcessingToken || !pastedUrl.trim()}
                className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold rounded-xl text-xs transition-all flex items-center justify-center gap-1.5"
              >
                {isProcessingToken ? <Loader2 size={14} className="animate-spin" /> : null} Masuk & Verifikasi Token
              </button>
            </div>
          </div>
        )}

        {onBypass && (
          <button 
            onClick={onBypass}
            className="w-full mt-3 py-3.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-2xl transition-all duration-200 text-sm flex items-center justify-center gap-2 border border-slate-200/50"
          >
            Gunakan Mode Lokal (Tanpa Login)
          </button>
        )}

        {/* Error Message */}
        <AnimatePresence>
          {error && (
            <motion.div 
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              className="mt-6 p-4 bg-rose-50 border border-rose-100 rounded-2xl text-rose-600 text-xs text-left flex items-start gap-2.5 w-full"
            >
              <AlertCircle size={16} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </motion.div>
          )}
        </AnimatePresence>

        <p className="text-[10px] text-slate-400 mt-8 font-medium">
          Dikelola dan diamankan oleh Firebase Auth
        </p>
      </motion.div>
    </div>
  );
};
