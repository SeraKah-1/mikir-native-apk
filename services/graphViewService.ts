
/**
 * ==========================================
 * GRAPH VIEW SERVICE (Knowledge Graph)
 * ==========================================
 * Generates interactive knowledge graphs from quiz questions.
 * 
 * 2-Phase Pipeline (consistent with visualizationService):
 * Phase 1: Extract graph data (nodes + edges) via Gemini Flash
 * Phase 2: Generate self-contained interactive HTML via Gemini Pro
 * 
 * Data source: Bank Soal (Question[])
 * Output: Interactive HTML graph + raw GraphData for caching
 */

import type { Question } from '../types';
import { getFirebaseVertexAIModel } from '../firebase';
import type { GenerationConfig as FirebaseGenerationConfig } from 'firebase/ai';

// ── TYPES ──

export interface GraphNode {
  id: string;
  label: string;           // Concept name
  category: string;        // Grouping
  importance: 'core' | 'supporting' | 'detail';
  questionCount: number;   // Related questions
  accuracy?: number;       // % correct answers (if result available)
}

export interface GraphEdge {
  source: string;          // Node ID
  target: string;          // Node ID
  relationship: string;    // "menyebabkan", "bagian dari", etc.
  strength: 'strong' | 'moderate' | 'weak';
}

export interface GraphData {
  nodes: GraphNode[];
  edges: GraphEdge[];
  summary: string;         // AI summary
  generatedAt: string;
}

export interface GraphViewResult {
  data: GraphData;
  htmlCode: string;        // Self-contained interactive HTML
  status: 'success' | 'error';
  error?: string;
}

// ── AI CONFIG ──

const EXTRACT_MODEL = 'gemini-3.5-flash';
const RENDER_MODEL = 'gemini-3.1-pro-preview';

// Internal AI call wrapper (consistent with visualizationService pattern)
async function callGraphAI(payload: {
  modelName: string;
  contents: any[];
  systemInstruction?: string;
  responseSchema?: any;
  temperature?: number;
  maxOutputTokens?: number;
  responseMimeType?: string;
}): Promise<{ result: string; error?: string }> {
  const { modelName, contents, systemInstruction, responseSchema, temperature, maxOutputTokens, responseMimeType } = payload;

  try {
    const generationConfig: Partial<FirebaseGenerationConfig> = {
      temperature: temperature ?? 0.3,
      maxOutputTokens: maxOutputTokens ?? 8192,
    };
    if (responseMimeType) {
      generationConfig.responseMimeType = responseMimeType;
    }
    if (responseSchema) {
      generationConfig.responseSchema = responseSchema;
      generationConfig.responseMimeType = 'application/json';
    }

    const model = getFirebaseVertexAIModel(
      modelName,
      generationConfig,
      systemInstruction
    );
    const response = await model.generateContent({ contents });
    return { result: response.response.text() };
  } catch (err: any) {
    console.error(`[GraphView AI] Error with ${modelName}:`, err);
    return { result: '', error: err.message || 'AI call failed' };
  }
}

// ── PHASE 1: EXTRACT GRAPH DATA ──

export async function extractGraphData(
  questions: Question[],
  materialContext?: string,
  onProgress?: (msg: string) => void
): Promise<GraphData> {
  onProgress?.('🔍 Menganalisis konsep dan relasi antar soal...');

  if (questions.length < 3) {
    throw new Error('Minimal 3 soal diperlukan untuk membuat knowledge graph.');
  }

  // Build question summary for AI
  const questionSummary = questions.slice(0, 100).map((q, i) => {
    return `Soal ${i + 1}: ${q.text}\nKey Point: ${q.keyPoint || 'N/A'}\nPenjelasan: ${q.explanation || 'N/A'}`;
  }).join('\n\n');

  const prompt = `Analisis soal-soal berikut dan buat peta konsep (knowledge graph) dari materi yang diujikan.

SOAL-SOAL:
"""
${questionSummary}
"""

${materialContext ? `KONTEKS MATERI TAMBAHAN:\n"""\n${materialContext.substring(0, 50000)}\n"""` : ''}

INSTRUKSI:
1. Identifikasi semua konsep utama yang dibahas dalam soal-soal di atas.
2. Tentukan hubungan (relasi) antar konsep tersebut.
3. Kelompokkan konsep ke dalam kategori yang sesuai.
4. Hitung berapa soal yang berkaitan dengan setiap konsep.
5. Tentukan tingkat kepentingan (core/supporting/detail) berdasarkan frekuensi dan sentralitas.
6. Maksimal 40 nodes dan 60 edges.

Kembalikan response dalam format JSON yang tepat.`;

  const schema = {
    type: 'object',
    properties: {
      nodes: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            label: { type: 'string' },
            category: { type: 'string' },
            importance: { type: 'string', enum: ['core', 'supporting', 'detail'] },
            questionCount: { type: 'integer' }
          },
          required: ['id', 'label', 'category', 'importance', 'questionCount']
        }
      },
      edges: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            source: { type: 'string' },
            target: { type: 'string' },
            relationship: { type: 'string' },
            strength: { type: 'string', enum: ['strong', 'moderate', 'weak'] }
          },
          required: ['source', 'target', 'relationship', 'strength']
        }
      },
      summary: { type: 'string' }
    },
    required: ['nodes', 'edges', 'summary']
  };

  const data = await callGraphAI({
    modelName: EXTRACT_MODEL,
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    responseSchema: schema as any,
    temperature: 0.2,
    maxOutputTokens: 8192
  });

  if (data.error) {
    throw new Error(`AI analysis failed: ${data.error}`);
  }

  const text = data.result;

  try {
    const parsed = JSON.parse(text);
    return {
      nodes: parsed.nodes || [],
      edges: parsed.edges || [],
      summary: parsed.summary || '',
      generatedAt: new Date().toISOString()
    };
  } catch (err) {
    // Try to extract JSON from text
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start !== -1 && end !== -1) {
      try {
        const parsed = JSON.parse(text.substring(start, end + 1));
        return {
          nodes: parsed.nodes || [],
          edges: parsed.edges || [],
          summary: parsed.summary || '',
          generatedAt: new Date().toISOString()
        };
      } catch (innerErr) {
        console.warn("Failed inner JSON parse for graph data:", innerErr);
      }
    }
    throw new Error('Gagal parse graph data dari AI response.');
  }
}

// ── PHASE 2: GENERATE INTERACTIVE HTML ──

export async function generateGraphHTML(
  graphData: GraphData,
  title: string,
  onProgress?: (msg: string) => void
): Promise<string> {
  onProgress?.('🎨 Membuat visualisasi knowledge graph interaktif...');

  const prompt = `Buat halaman HTML interaktif premium yang menampilkan knowledge graph (peta konsep) menggunakan library Vis.js Network.

DATA GRAPH (JSON):
"""
${JSON.stringify(graphData, null, 2)}
"""

JUDUL: "${title}"

REQUIREMENTS:
1. Gunakan library Vis.js Network via CDN untuk visualisasi:
   - Sediakan script tag: <script type="text/javascript" src="https://unpkg.com/vis-network/standalone/umd/vis-network.min.js"></script>
2. Desain bertema **Light Mode** modern, bersih, dan estetik (background halaman adalah Slate-50: \`#f8fafc\`, layout sans-serif, menggunakan font 'Inter' dari Google Fonts).
3. Layout Graph: Gunakan model fisika force-directed bawaan Vis.js untuk menyusun node secara dinamis dan menstabilkan posisinya (PASTIKAN node tidak saling menumpuk/cluttered).
4. Node Styling (Capsule-Style):
   - Gunakan shape 'box' dengan border-radius (boxBorderRadius: 8) atau styling rounded box.
   - Warna border dan background berbeda per kategori menggunakan palet pastel/indigo/emerald/violet yang elegan (contoh: kategori A background \`#e0e7ff\`, border \`#6366f1\`, text \`#312e81\`).
   - Ukuran font dan padding node diubah sesuai tingkat 'importance' (core = lebih besar, detail = lebih kecil).
   - Tampilkan label teks yang sangat jelas dan terbaca.
5. Edge Styling:
   - Garis halus, tipis berwarna abu-abu/slate terang (\`#cbd5e1\`) dengan panah (\`arrows: { to: { enabled: true, scaleFactor: 0.8 } }\`).
   - Tampilkan label relasi pada garis edge dengan font kecil abu-abu (\`#64748b\`).
   - Ketebalan garis proporsional dengan 'strength' (strong = tebal, weak = tipis).
6. Interaksi & Navigasi:
   - Support zoom (scroll) dan pan (drag background).
   - Node dapat di-drag secara manual untuk reposisi.
   - Sediakan control panel mengambang di pojok bawah: Zoom In, Zoom Out, Fit to Screen, dan Reset.
   - Ketika sebuah node DI-KLIK:
     - Sorot (highlight) node tersebut dan tetangganya yang terhubung langsung.
     - Ubah opacity node dan edge lain menjadi pudar/sangat transparan (misal 15% opacity) agar mata fokus ke hubungan lokal node tersebut.
     - Tampilkan panel detail (sidebar/drawer interaktif di sebelah kanan) yang memuat: nama konsep, kategori, importance, jumlah soal terkait, dan penjelasan detailnya.
     - Ketika background di-klik, hilangkan sorotan (reset opacity) dan sembunyikan sidebar detail.
7. Sediakan widget legenda mengambang yang bersih untuk menjelaskan warna per kategori.
8. Output harus berupa SATU FILE LENGKAP HTML yang valid, mandiri (inline css & js), tanpa penjelasan, tanpa format markdown, diawali dengan <!DOCTYPE html>.`;

  const data = await callGraphAI({
    modelName: RENDER_MODEL,
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    temperature: 0.4,
    maxOutputTokens: 32768
  });

  if (data.error) {
    throw new Error(`Graph HTML generation failed: ${data.error}`);
  }

  let html = data.result;
  
  // Clean up response
  if (html.includes('```html')) {
    html = html.replace(/```html/gi, '').replace(/```/g, '').trim();
  }
  if (html.includes('```')) {
    html = html.replace(/```/g, '').trim();
  }

  // Validate it starts with HTML
  if (!html.includes('<!DOCTYPE') && !html.includes('<html')) {
    const htmlStart = html.indexOf('<!DOCTYPE');
    if (htmlStart !== -1) {
      html = html.substring(htmlStart);
    } else {
      throw new Error('AI tidak menghasilkan HTML yang valid.');
    }
  }

  return html;
}

// ── FULL PIPELINE ──

export async function generateKnowledgeGraph(
  questions: Question[],
  title: string,
  materialContext?: string,
  onProgress?: (msg: string) => void
): Promise<GraphViewResult> {
  try {
    // Phase 1: Extract data
    const graphData = await extractGraphData(questions, materialContext, onProgress);
    
    if (graphData.nodes.length === 0) {
      return {
        data: graphData,
        htmlCode: '',
        status: 'error',
        error: 'AI tidak menemukan konsep yang cukup untuk membuat graph.'
      };
    }

    onProgress?.(`✅ Ditemukan ${graphData.nodes.length} konsep dan ${graphData.edges.length} relasi.`);

    // Skip Phase 2 HTML Generation. Return empty htmlCode as frontend will use react-force-graph
    return {
      data: graphData,
      htmlCode: '',
      status: 'success'
    };
  } catch (err: any) {
    return {
      data: { nodes: [], edges: [], summary: '', generatedAt: new Date().toISOString() },
      htmlCode: '',
      status: 'error',
      error: err.message || 'Gagal membuat knowledge graph.'
    };
  }
}
