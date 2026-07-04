# ⚡ MikirEXP — Pre-Configured Cloud AI & Cross-Device Study Workspace

> **MikirEXP** is the full-featured, pre-configured edition of Mikir App. It comes with built-in Firebase, Firestore database (`mikirexp`), Vertex AI Express Serverless Cloud Backend, and automatic bi-directional cross-device sync ready for immediate deployment out-of-the-box.

<p align="center">
  <a href="https://github.com/SeraKah-1/MIKIREXP/releases">
    <img src="https://img.shields.io/badge/📱_Download_Android_APK-Direct_APK-3DDC84?style=for-the-badge&logo=android&logoColor=white" alt="Download APK" />
  </a>
  <a href="https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FSeraKah-1%2FMIKIREXP.git">
    <img src="https://img.shields.io/badge/🚀_Deploy_to_Vercel-Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white" alt="Deploy with Vercel" />
  </a>
</p>

---

## 📱 Mobile APK & Cross-Device Installation

MikirEXP is **Production Ready** for both Web browsers and Mobile Android devices.

### Option 1: Direct APK Download & GitHub Actions Automation
- Download the latest pre-compiled Android APK directly from GitHub Releases:  
  👉 **[Download MikirEXP TWA Android APK (Releases)](https://github.com/SeraKah-1/MIKIREXP/releases)**
- **Otomatisasi GitHub Actions**: Setiap `push` ke branch `main` secara otomatis memicu `.github/workflows/build-apk.yml` untuk membangun file `.apk` Android TWA dan mempublikasikannya ke halaman Releases.

### Option 2: Building TWA APK via Bubblewrap CLI
```bash
npm install -g @bubblewrap/cli
npx @bubblewrap/cli build --manifest=twa-manifest.json
```
# Build production bundle
npm run build

# Add & Sync Capacitor Android platform
npx cap add android
npx cap copy android

# Open Android Studio to build APK
npx cap open android
```

---

## 🚀 Ready-to-Use Architecture

- ⚡ **Zero-Config Firebase & Vertex AI Express**: Out-of-the-box integration with Vertex AI Express Cloud & Firebase Authentication.
- 🔄 **Automatic Bi-Directional Cross-Device Auto-Sync**: Background periodic sync (60s loop) keeping quizzes, library materials, and settings updated across all devices.
- 📴 **Offline-First Resilience**: Full local IndexedDB persistence ensuring the application remains 100% functional even when offline or unauthenticated.
- 🔑 **Antigravity Google OAuth Direct Client**: Direct Google OAuth login for premium Cloud Code API access.
- 🌐 **Universal Agnostic Model Routing**: Dynamic model fetching (`v1/models`) supporting Gemini, OpenRouter, 9Router, and local LLMs.
- ⚡ **Cloudflare Worker CORS Proxy**: Instant bypass for cross-origin headers via `https://mikir-cors-proxy.mikir-app.workers.dev`.

---

## 🛠️ Local Development & Vercel Deployment

```bash
# Clone private repository
git clone https://github.com/SeraKah-1/MIKIREXP.git
cd MIKIREXP

# Install dependencies
npm install

# Start local server
npm run dev

# Build production bundle
npm run build
```

Pre-configured with `vercel.json` and `.vercelignore` to ensure seamless deployment on Vercel without Express service detection errors.

---

## 🛡️ Maintainer

Maintained by **SeraKah-1**.
