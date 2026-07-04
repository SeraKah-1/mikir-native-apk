import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { GoogleGenAI } from "@google/genai";

dotenv.config();

const app = express();
// Enable CORS for frontend requests
app.use(cors());
// Increase payload limit to 50MB (though Cloud Run's proxy limit is typically 32MB)
app.use(express.json({ limit: '50mb' }));

const PORT = process.env.PORT || 8080;

const ALLOWED_ACTIONS = ['summarize', 'generateQuizBatch', 'chat'];

// Preview model identifiers used only for model name normalization
const PREVIEW_MODELS = [
  'gemini-3.5-flash',
  'gemini-3.1-pro-preview',
  'gemini-3.1-flash-lite-preview',
  'gemini-3-flash-preview',
];

// Resolve model name (normalise gemini-3 references to stable aliases)
function resolveModel(modelName) {
  if (!modelName) return 'gemini-3.5-flash';
  // Keep named preview models as-is
  if (PREVIEW_MODELS.includes(modelName)) return modelName;
  if (modelName.startsWith('gemini-3.5')) return 'gemini-3.5-flash';
  if (modelName.startsWith('gemini-3.1-pro')) return 'gemini-3.1-pro-preview';
  if (modelName.startsWith('gemini-3.1-flash')) return 'gemini-3.1-flash-lite-preview';
  if (modelName.startsWith('gemini-3')) return 'gemini-3.5-flash';
  return modelName;
}

app.post('/genai', async (req, res) => {
  const { action, payload } = req.body;

  if (!action || !payload) {
    return res.status(400).json({ error: 'Missing action or payload' });
  }

  if (!ALLOWED_ACTIONS.includes(action)) {
    return res.status(400).json({ error: 'Unknown action' });
  }

  try {
    const isVertexAIEnabled = process.env.VITE_USE_VERTEX_AI === 'true';
    const { modelName, parts, contents, responseSchema, temperature, systemInstruction, maxOutputTokens } = payload;
    const resolvedModel = resolveModel(modelName);
    let result;

    if (isVertexAIEnabled) {
      const project = process.env.VITE_GCP_PROJECT_ID || process.env.GOOGLE_CLOUD_PROJECT;
      if (!project) {
        return res.status(500).json({ error: 'GOOGLE_CLOUD_PROJECT (or VITE_GCP_PROJECT_ID) belum diatur' });
      }

      // Use global location for all Vertex requests
      const location = 'global';

      console.log(`[Backend] Initializing Vertex AI via GoogleGenAI SDK (project=${project}, location=${location}, model=${resolvedModel})...`);

      const ai = new GoogleGenAI({ vertexai: true, project, location });

      // Build generation config per action
      let config = {};
      if (action === 'generateQuizBatch') {
        config = {
          responseMimeType: 'application/json',
          maxOutputTokens: maxOutputTokens ?? 16384,
          ...(responseSchema && { responseSchema }),
          ...(temperature !== undefined && { temperature }),
        };
      } else if (action === 'summarize') {
        config = {
          temperature: temperature ?? 0.2,
          maxOutputTokens: maxOutputTokens ?? 12288,
        };
      } else if (action === 'chat') {
        config = {
          temperature: temperature ?? 0.3,
          maxOutputTokens: maxOutputTokens ?? 8192,
          ...(systemInstruction && { systemInstruction }),
        };
      }

      const requestContents = contents || [{ role: 'user', parts }];

      const response = await ai.models.generateContent({
        model: resolvedModel,
        contents: requestContents,
        config: Object.keys(config).length > 0 ? config : undefined,
      });
      result = response.text;

    } else {
      // Fallback: Google AI Studio
      const apiKey = payload.apiKey || process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(401).json({ error: 'API Key Gemini belum diatur' });
      }

      console.log(`[Backend] Routing to Google AI Studio (model=${resolvedModel})...`);
      const ai = new GoogleGenAI({ apiKey });
      const requestContents = contents || [{ role: 'user', parts }];

      let config = {};
      if (action === 'generateQuizBatch') {
        config = {
          responseMimeType: "application/json",
          responseSchema,
          temperature: temperature ?? 0.5,
          maxOutputTokens: maxOutputTokens ?? 16384,
        };
      } else if (action === 'summarize') {
        config = {
          temperature: temperature ?? 0.2,
          maxOutputTokens: maxOutputTokens ?? 12288,
        };
      } else if (action === 'chat') {
        config = {
          systemInstruction,
          temperature: temperature ?? 0.3,
          maxOutputTokens: maxOutputTokens ?? 8192,
        };
      }

      const response = await ai.models.generateContent({
        model: resolvedModel,
        contents: requestContents,
        config: Object.keys(config).length > 0 ? config : undefined
      });
      result = response.text;
    }

    if (!result) throw new Error('Empty response from AI');
    return res.status(200).json({ result });

  } catch (error) {
    console.error("Cloud Run API Error:", error);
    return res.status(500).json({ error: error.message || "Internal Server Error" });
  }
});

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
