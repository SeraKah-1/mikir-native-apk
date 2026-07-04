---
name: cloud-cors-and-apk-playbook
description: Reusable playbook for zero-config Cloudflare CORS proxies, model-agnostic LLM fetchers, Capacitor Android APK packaging, and resilient AI JSON parsing.
---

# Reusable Tech Stack Playbook

This skill playbook extracts proven, production-tested solutions from the Mikir App project for reuse in future web and mobile projects.

---

## 1. Cloudflare Worker Zero-Cold-Start CORS Proxy

### Problem Solved
Browsers and mobile WebViews block cross-origin HTTP requests (CORS). Public proxies like `corsproxy.io` or `allorigins.win` often get rate-limited or go down.

### Solution Architecture
Deploy a lightweight Cloudflare Worker that dynamically proxies any request, adds wildcard CORS headers (`Access-Control-Allow-Origin: *`), and handles HTTP `OPTIONS` preflight requests.

### Worker Source Code (`worker.js`)
```javascript
addEventListener("fetch", (event) => {
  event.respondWith(handleRequest(event.request));
});

async function handleRequest(request) {
  // 1. Handle Preflight OPTIONS
  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
        "Access-Control-Allow-Headers": "*",
        "Access-Control-Max-Age": "86400",
      },
    });
  }

  // 2. Extract Target URL from query param (?url=...) or path
  const url = new URL(request.url);
  let targetUrl = url.searchParams.get("url") || url.pathname.slice(1);

  if (!targetUrl || targetUrl === "/") {
    return new Response(JSON.stringify({ status: "online", message: "Cloudflare CORS Proxy Active" }), {
      status: 200,
      headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
    });
  }

  if (!targetUrl.startsWith("http://") && !targetUrl.startsWith("https://")) {
    targetUrl = "https://" + targetUrl;
  }

  try {
    const modifiedHeaders = new Headers(request.headers);
    modifiedHeaders.delete("Host");
    modifiedHeaders.delete("Origin");

    const response = await fetch(targetUrl, {
      method: request.method,
      headers: modifiedHeaders,
      body: ["GET", "HEAD"].includes(request.method) ? null : await request.blob(),
    });

    const responseHeaders = new Headers(response.headers);
    responseHeaders.set("Access-Control-Allow-Origin", "*");
    responseHeaders.set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
    responseHeaders.set("Access-Control-Allow-Headers", "*");

    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: responseHeaders,
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*",
      },
    });
  }
}
```

### Direct Automated Deployment via Cloudflare REST API (No CLI needed)

```bash
# Step 1: Upload Worker Script
curl -X PUT "https://api.cloudflare.com/client/v4/accounts/<ACCOUNT_ID>/workers/scripts/<SCRIPT_NAME>" \
  -H "Authorization: Bearer <API_TOKEN>" \
  -H "Content-Type: application/javascript" \
  --data-binary @worker.js

# Step 2: Register workers.dev Subdomain (First-time setup only)
curl -X PUT "https://api.cloudflare.com/client/v4/accounts/<ACCOUNT_ID>/workers/subdomain" \
  -H "Authorization: Bearer <API_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{"subdomain": "<SUBDOMAIN_NAME>"}'

# Step 3: Enable workers.dev Route for Script
curl -X POST "https://api.cloudflare.com/client/v4/accounts/<ACCOUNT_ID>/workers/scripts/<SCRIPT_NAME>/subdomain" \
  -H "Authorization: Bearer <API_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{"enabled": true}'
```

---

## 2. Model-Agnostic Dynamic LLM Fetcher (`v1/models`)

### Problem Solved
Hardcoding model names (e.g. `gemini-1.5-flash` or `gpt-4o`) causes app breakage when providers update models or when using custom backends (Ollama, OpenRouter, vLLM, 9Router).

### Universal Model Fetcher Code
```typescript
export interface ModelOption {
  id: string;
  label: string;
  provider: string;
  isVision?: boolean;
}

export async function fetchAgnosticProviderModels(
  baseUrl: string,
  apiKey?: string,
  useProxy?: boolean,
  proxyUrl?: string
): Promise<ModelOption[]> {
  if (!baseUrl || !baseUrl.trim()) {
    throw new Error("Base URL endpoint provider tidak boleh kosong.");
  }

  // Clean trailing endpoints
  let cleanBaseUrl = baseUrl.trim()
    .replace(/\/chat\/completions$/, '')
    .replace(/\/models$/, '')
    .replace(/\/v1$/, '')
    .replace(/\/$/, '');

  const candidateUrls = [
    `${cleanBaseUrl}/v1/models`,
    `${cleanBaseUrl}/models`
  ];

  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (apiKey && apiKey.trim()) {
    headers["Authorization"] = `Bearer ${apiKey.trim()}`;
  }

  let lastError: Error | null = null;

  for (let targetUrl of candidateUrls) {
    const isRemote = !targetUrl.includes("localhost") && !targetUrl.includes("127.0.0.1");
    if (useProxy && isRemote) {
      if (proxyUrl) {
        targetUrl = `${proxyUrl.replace(/\/$/, '')}?url=${encodeURIComponent(targetUrl)}`;
      } else {
        targetUrl = `${window.location.protocol}//${window.location.host}/cors-proxy/${targetUrl}`;
      }
    }

    try {
      const res = await fetch(targetUrl, { headers });
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text()}`);

      const json = await res.json();
      let rawModels: any[] = [];

      if (Array.isArray(json.data)) rawModels = json.data;
      else if (Array.isArray(json.models)) rawModels = json.models;
      else if (Array.isArray(json)) rawModels = json;

      if (rawModels.length > 0) {
        const mappedModels: ModelOption[] = rawModels
          .map((m: any): ModelOption | null => {
            const id = String(m.id || m.name || m.model || "").trim();
            if (!id) return null;
            return {
              id: id,
              label: m.owned_by ? `${id} (${m.owned_by})` : id,
              provider: 'custom',
              isVision: true
            };
          })
          .filter((m): m is ModelOption => m !== null)
          .sort((a, b) => a.id.localeCompare(b.id));

        if (mappedModels.length > 0) return mappedModels;
      }
    } catch (err: any) {
      lastError = err;
    }
  }

  throw new Error(`Gagal mengambil model dari ${baseUrl}. ${lastError?.message || ""}`);
}
```

---

## 3. Capacitor Android APK Conversion & Offline Local Storage Strategy

### Setup Steps for Vite + React to Android APK

1. **Install Capacitor Dependencies**:
   ```bash
   npm install @capacitor/core @capacitor/cli @capacitor/android
   npx cap init "AppName" "com.example.app"
   ```

2. **Configure `capacitor.config.json`**:
   ```json
   {
     "appId": "com.example.app",
     "appName": "AppName",
     "webDir": "dist",
     "bundledWebRuntime": false,
     "server": {
       "androidScheme": "https",
       "cleartext": true
     }
   }
   ```

3. **Build & Sync Pipeline**:
   ```bash
   npm run build
   npx cap add android
   npx cap copy android
   npx cap open android
   ```

4. **100% Offline-First Architecture**:
   - Store primary state in `IndexedDB` or `localStorage` fallback.
   - Avoid hard blocking screens when cloud auth (Firebase/Supabase) fails or is offline.
   - Provide export/import workspace functionality (JSON/ZIP).

---

## 4. Resilient LLM Output JSON Extractor

### Problem Solved
AI models often format JSON responses inside markdown code blocks (```json ... ```), include reasoning tags (`<thinking>...</thinking>`), or produce trailing syntax errors.

### Safe JSON Extraction Utility
```typescript
export function extractJson<T = any>(rawText: string): T {
  if (!rawText || typeof rawText !== "string") {
    throw new Error("Input text is empty or invalid.");
  }

  // 1. Strip thinking tags
  let cleaned = rawText.replace(/<thinking>[\s\S]*?<\/thinking>/gi, "").trim();

  // 2. Extract content inside markdown ```json ... ``` or ``` ... ```
  const codeBlockMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (codeBlockMatch && codeBlockMatch[1]) {
    cleaned = codeBlockMatch[1].trim();
  }

  // 3. Extract JSON object or array bounds
  const startObj = cleaned.indexOf("{");
  const startArr = cleaned.indexOf("[");

  let start = -1;
  let end = -1;

  if (startObj !== -1 && (startArr === -1 || startObj < startArr)) {
    start = startObj;
    end = cleaned.lastIndexOf("}");
  } else if (startArr !== -1) {
    start = startArr;
    end = cleaned.lastIndexOf("]");
  }

  if (start !== -1 && end !== -1 && end > start) {
    cleaned = cleaned.substring(start, end + 1);
  }

  // 4. Parse JSON with fallback
  try {
    return JSON.parse(cleaned);
  } catch (err) {
    // Attempt trailing comma cleanup
    cleaned = cleaned.replace(/,\s*([}\]])/g, "$1");
    return JSON.parse(cleaned);
  }
}
```

---

## 5. Repository Isolation & Git Author Rules

### 1. Public vs Private Repository Isolation
- **Public Repo (`mikir.git` / `MIKIREXP-PUBLIC`)**:
  - Must remain **100% BYOK (Bring Your Own Key)** & template-only.
  - **NEVER** copy hardcoded private Firebase credentials (`mikirexpayin`) or private secrets to this repository.
  - `firebase.ts` must use environment variables (`import.meta.env.VITE_FIREBASE_*`) or `localStorage`.

- **Private Repo (`MIKIREXP.git` / `MIKIREXP`)**:
  - Contains full pre-configured Firebase, Firestore, and Vertex AI Express setup ready for immediate use out-of-the-box.

### 2. Git Author Identity
- Always configure git commits using:
  - `user.name`: `SeraKah-1`
  - `user.email`: `SeraKah-1@users.noreply.github.com`

