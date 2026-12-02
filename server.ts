import express from 'express';
import path from 'path';
import fs from 'fs';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type } from '@google/genai';
import dotenv from 'dotenv';

dotenv.config();

// Lazy-initialized GoogleGenAI client helper
let aiClient: GoogleGenAI | null = null;
function getAiClient(): GoogleGenAI {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_GENAI_API_KEY || process.env.VITE_GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY environment variable is not defined on the server. Please add GEMINI_API_KEY in your hosting environment variables (e.g. Netlify Site configuration -> Environment variables or AI Studio settings).');
    }
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });
  }
  return aiClient;
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // Health check endpoint for uptime monitors and load balancers
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'scrubadub', timestamp: new Date().toISOString() });
  });

  // Google Cloud Fraud Defense / reCAPTCHA verification endpoint
  app.post('/api/verify-recaptcha', async (req, res) => {
    try {
      const { token } = req.body;
      if (!token) {
        res.status(400).json({ success: false, error: 'Token is required' });
        return;
      }

      const secretKey =
        process.env.RECAPTCHA_SECRET_KEY ||
        process.env.RECAPTCHA_ENTERPRISE_API_KEY ||
        process.env.VITE_RECAPTCHA_SECRET_KEY;

      // If secret key is not provided in env, acknowledge token and allow client to proceed
      if (!secretKey) {
        res.json({ success: true, bypassed: true, message: 'reCAPTCHA token accepted.' });
        return;
      }

      const verifyUrl = 'https://www.google.com/recaptcha/api/siteverify';
      const params = new URLSearchParams();
      params.append('secret', secretKey);
      params.append('response', token);

      const verifyRes = await fetch(verifyUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params.toString()
      });

      const data = await verifyRes.json();
      res.json(data);
    } catch (err: any) {
      console.warn('reCAPTCHA verification error on server:', err);
      // Fail open to avoid blocking legitimate users on network hiccups
      res.json({ success: true, fallback: true });
    }
  });

  // AI Regex generation endpoint (publicly accessible to all users, signed in or anonymous)
  app.post('/api/ai/generate-regex', async (req, res) => {
    try {
      const { prompt, sampleText } = req.body;
      if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
        res.status(400).json({ error: 'Prompt is required and must be a valid non-empty string.' });
        return;
      }

      const client = getAiClient();

      const userPrompt = `Generate a structured regular expression pattern based on this description:
Description: "${prompt}"
${sampleText ? `Optional sample text that the regex should match or be tested against: "${sampleText}"` : ''}

Provide a robust regular expression with appropriate flags and replacement strategy (or empty replacement to strip/remove matches).
Make sure backslashes in the pattern are escaped properly for a valid JSON string (e.g., use \\d instead of \d, \\w instead of \w, etc.).`;

      const systemInstruction = `You are an expert software engineer and regex designer.
You must construct a highly accurate and robust regular expression based on the user's description.
You must return your output ONLY as a JSON object matching this schema. Do not include markdown formatting or backticks around the JSON.

Rules for fields:
- "name": a short 2-4 word Title Case name for this rule (e.g., "Email Redactor", "Strip Newlines")
- "pattern": the raw regular expression pattern. Must be properly escaped for a JSON string. Do not wrap in forward slashes.
- "replacement": the string to substitute the matches with. Use an empty string if the goal is to remove/strip the matches.
- "global": true if we should find all matches (g flag)
- "caseInsensitive": true if matching should ignore case (i flag)
- "multiline": true if ^ and $ should match start/end of lines (m flag)
- "dotAll": true if dot (.) should match newline characters (s flag)
- "explanation": a clear, 1-2 sentence explanation of how the pattern works.`;

      const responseSchema = {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          pattern: { type: Type.STRING },
          replacement: { type: Type.STRING },
          global: { type: Type.BOOLEAN },
          caseInsensitive: { type: Type.BOOLEAN },
          multiline: { type: Type.BOOLEAN },
          dotAll: { type: Type.BOOLEAN },
          explanation: { type: Type.STRING },
        },
        required: ['name', 'pattern', 'replacement', 'global', 'caseInsensitive', 'multiline', 'dotAll', 'explanation'],
      };

      const modelsToTry = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'];
      let lastError: any = null;
      let textOutput: string | undefined;

      for (const model of modelsToTry) {
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            const response = await client.models.generateContent({
              model,
              contents: userPrompt,
              config: {
                systemInstruction,
                responseMimeType: 'application/json',
                responseSchema,
              },
            });
            textOutput = response.text;
            if (textOutput) break;
          } catch (err: any) {
            lastError = err;
            const status = err?.status || err?.code;
            const msg = String(err?.message || '');
            const isTransient = status === 503 || status === 429 || msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('429');
            if (isTransient && attempt === 0) {
              await new Promise((r) => setTimeout(r, 600));
              continue;
            }
            break;
          }
        }
        if (textOutput) break;
      }

      if (!textOutput) {
        throw lastError || new Error('Gemini model did not return any output text.');
      }

      const data = JSON.parse(textOutput.trim());
      res.json(data);
    } catch (error: any) {
      console.error('AI regex generation failed:', error);
      let message = error?.message || 'An error occurred while generating the regular expression.';
      try {
        const parsed = JSON.parse(message);
        if (parsed?.error?.message) {
          message = parsed.error.message;
        }
      } catch {
        // Not a JSON string, keep original message
      }
      res.status(500).json({ error: message });
    }
  });

  // Serve frontend assets
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = fs.existsSync(path.join(process.cwd(), 'dist'))
      ? path.join(process.cwd(), 'dist')
      : path.resolve(__dirname);

    app.use(express.static(distPath, {
      maxAge: '1d',
      index: false,
    }));

    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Scrubadub server running on http://0.0.0.0:${PORT}`);
  });

  // Graceful shutdown
  const shutdown = () => {
    server.close(() => {
      console.log('Server shut down successfully.');
      process.exit(0);
    });
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
});
