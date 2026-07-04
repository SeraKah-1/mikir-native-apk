/// <reference types="vite/client" />
import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged, signInWithCredential } from 'firebase/auth';
import { getFirestore, collection, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, query, where, onSnapshot } from 'firebase/firestore';
import { getAI, getGenerativeModel, VertexAIBackend, type ModelParams, type GenerationConfig } from 'firebase/ai';

// Load from localStorage or fallback to import.meta.env
const getFirebaseConfig = () => {
  const localConfigStr = localStorage.getItem('mikir_firebase_config');
  if (localConfigStr) {
    try {
      const parsed = JSON.parse(localConfigStr);
      if (parsed && parsed.apiKey) {
        return parsed;
      }
    } catch (e) {
      console.error("Gagal membaca konfigurasi Firebase dari localStorage:", e);
    }
  }
  return {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "",
    authDomain: "mikirexpayin.firebaseapp.com",
    projectId: "mikirexpayin",
    storageBucket: "mikirexpayin.firebasestorage.app",
    messagingSenderId: "515506750839",
    appId: "1:515506750839:web:f2cd083c525a783ad4cd72",
    measurementId: "G-FWHYJPCSYL"
  };
};

const firebaseConfig = getFirebaseConfig();

// Cek apakah Firebase Config terisi (terutama API Key)
export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
  firebaseConfig.apiKey !== 'YOUR_FIREBASE_API_KEY' &&
  firebaseConfig.apiKey.trim() !== ""
);

let appInstance: any = null;
let authInstance: any = null;
let dbInstance: any = null;

if (isFirebaseConfigured) {
  try {
    appInstance = initializeApp(firebaseConfig);
    authInstance = getAuth(appInstance);
    dbInstance = getFirestore(appInstance, "mikirexp");
  } catch (error) {
    console.error("Gagal inisialisasi Firebase:", error);
  }
}

// Fallback Mock jika Firebase tidak dikonfigurasi
if (!authInstance) {
  authInstance = {
    currentUser: null,
    onAuthStateChanged: (callback: any) => {
      // Panggil callback segera dengan null (mode tamu/lokal)
      callback(null);
      return () => {};
    },
    signOut: async () => {}
  };
}

export const app = appInstance;
export const auth = authInstance;
export const db = dbInstance;

// Google Auth Provider
const googleProvider = new GoogleAuthProvider();

export const signInWithGoogle = async () => {
  if (!isFirebaseConfigured) {
    alert("Firebase tidak dikonfigurasi. Fitur Cloud Sync dinonaktifkan.");
    throw new Error("Firebase not configured");
  }
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
  } catch (error) {
    console.error("Error signing in with Google", error);
    throw error;
  }
};

export const signInWithGoogleToken = async (idToken: string, accessToken: string) => {
  if (!isFirebaseConfigured) {
    throw new Error("Firebase not configured");
  }
  try {
    const credential = GoogleAuthProvider.credential(idToken, accessToken);
    const result = await signInWithCredential(auth, credential);
    return result.user;
  } catch (error) {
    console.error("Error signing in with Google token", error);
    throw error;
  }
};

export const signInWithDirectGoogleOAuth = async () => {
  if (!isFirebaseConfigured) throw new Error("Firebase tidak dikonfigurasi.");
  
  const redirectUri = window.location.origin;
  const clientId = import.meta.env.VITE_GOOGLE_OAUTH_CLIENT_ID || "872639092488-1q90b3u7bemul8t1t5k549uf3ielquvt.apps.googleusercontent.com";
  const scopes = encodeURIComponent("openid profile email");
  const state = Math.random().toString(36).substring(2) + Date.now().toString(36);
  const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${clientId}&response_type=token&redirect_uri=${encodeURIComponent(redirectUri)}&scope=${scopes}&prompt=select_account&state=${state}&include_granted_scopes=true`;
  
  window.location.href = authUrl;
};

export const processOAuthRedirectUrl = async (urlStr: string) => {
  if (!isFirebaseConfigured) {
    throw new Error("Firebase tidak dikonfigurasi.");
  }

  try {
    const rawUrl = urlStr.trim();
    if (!rawUrl) throw new Error("URL atau token kosong");

    // Case 1: Raw token string (ya29... or JWT token eyJ...)
    if (rawUrl.startsWith('ya29.') || rawUrl.startsWith('eyJ') || (!rawUrl.includes('/') && !rawUrl.includes('='))) {
      try {
        const credential = GoogleAuthProvider.credential(rawUrl, null);
        const result = await signInWithCredential(auth, credential);
        return result.user;
      } catch (e) {
        const credential = GoogleAuthProvider.credential(null, rawUrl);
        const result = await signInWithCredential(auth, credential);
        return result.user;
      }
    }

    // Case 2: URL with query parameters or hash
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(rawUrl);
    } catch (e) {
      parsedUrl = new URL(`https://localhost?${rawUrl.replace(/^\?/, '')}`);
    }

    const params = new URLSearchParams(parsedUrl.search);
    const hashParams = new URLSearchParams(parsedUrl.hash.replace(/^#/, ''));

    const idToken = params.get('id_token') || hashParams.get('id_token');
    const accessToken = params.get('access_token') || hashParams.get('access_token');
    const code = params.get('code') || hashParams.get('code');

    if (idToken || accessToken) {
      const credential = GoogleAuthProvider.credential(idToken || null, accessToken || null);
      const result = await signInWithCredential(auth, credential);
      return result.user;
    }

    if (code) {
      try {
        const res = await fetch("https://corsproxy.io/?https://oauth2.googleapis.com/token", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            code: code,
            client_id: import.meta.env.VITE_GOOGLE_OAUTH_CLIENT_ID || "872639092488-1q90b3u7bemul8t1t5k549uf3ielquvt.apps.googleusercontent.com",
            client_secret: import.meta.env.VITE_GOOGLE_OAUTH_CLIENT_SECRET || "",
            redirect_uri: window.location.origin,
            grant_type: "authorization_code"
          })
        });
        if (res.ok) {
          const data = await res.json();
          if (data.id_token || data.access_token) {
            const credential = GoogleAuthProvider.credential(data.id_token || null, data.access_token || null);
            const result = await signInWithCredential(auth, credential);
            return result.user;
          }
        }
      } catch (err) {
        console.warn("Code exchange attempt notice:", err);
      }
    }

    throw new Error("Gunakan tombol 'Direct Google Sign-In' atau masukkan Google Access Token (ya29...) secara langsung.");
  } catch (error: any) {
    console.error("Error processing OAuth redirect URL:", error);
    throw error;
  }
};

export const logOut = async () => {
  if (!isFirebaseConfigured) return;
  try {
    await signOut(auth);
  } catch (error) {
    console.error("Error signing out", error);
    throw error;
  }
};

// Error Handling Wrapper
export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string;
    email?: string | null;
    emailVerified?: boolean;
    isAnonymous?: boolean;
    tenantId?: string | null;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  }
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData.map(provider => ({
        providerId: provider.providerId,
        displayName: provider.displayName,
        email: provider.email,
        photoUrl: provider.photoURL
      })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// ==========================================
// VERTEX AI IN FIREBASE
// ==========================================

// Cached AI instance (Vertex AI backend) to avoid recreating on every call
let _firebaseAI: ReturnType<typeof getAI> | null = null;

function getFirebaseAI() {
  if (!isFirebaseConfigured) {
    throw new Error("Firebase tidak dikonfigurasi. Tidak dapat menggunakan Vertex AI SDK.");
  }
  if (!_firebaseAI) {
    const vertexLocation =
      import.meta.env.VITE_GCP_LOCATION ||
      import.meta.env.GOOGLE_CLOUD_LOCATION ||
      'global';
    _firebaseAI = getAI(app, { backend: new VertexAIBackend(vertexLocation) });
  }
  return _firebaseAI;
}

/**
 * Returns a GenerativeModel instance backed by Vertex AI in Firebase.
 * Secured by Firebase App Check; no API key exposure needed on the client.
 */
export function getFirebaseVertexAIModel(
  modelName: string,
  generationConfig?: Partial<GenerationConfig>,
  systemInstruction?: string
) {
  const modelParams: ModelParams = { model: modelName };
  if (generationConfig && Object.keys(generationConfig).length > 0) {
    modelParams.generationConfig = generationConfig;
  }
  if (systemInstruction) {
    modelParams.systemInstruction = systemInstruction;
  }
  return getGenerativeModel(getFirebaseAI(), modelParams);
}
