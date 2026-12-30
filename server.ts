import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load Firebase projectId only (verifyIdToken needs no IAM role)
const firebaseConfigPath = path.resolve(__dirname, 'firebase-applet-config.json');
let firebaseProjectId = '';
if (fs.existsSync(firebaseConfigPath)) {
  const parsed = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8'));
  firebaseProjectId = typeof parsed.projectId === 'string' ? parsed.projectId : '';
}

const adminApp =
  firebaseProjectId && firebaseProjectId !== 'remixed-project-id'
    ? getApps().length
      ? getApp()
      : initializeApp({ projectId: firebaseProjectId })
    : null;

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '128kb' }));

interface AnonymizedCycle {
  lengthDays: number;
  periodDays: number | null;
}

interface AnonymizedLogEntry {
  phase: 'menstrual' | 'follicular' | 'ovulation' | 'luteal';
  mood: string | null;
  energy: number | null;
  waterGlasses: number;
  exerciseMinutes: number;
  sleepHours: number;
  sleepQuality: number | null;
}

const VALID_PHASES = new Set(['menstrual', 'follicular', 'ovulation', 'luteal']);
const VALID_MOODS = new Set([
  'calm',
  'happy',
  'energized',
  'tender',
  'tired',
  'low',
  'irritable',
  'anxious',
]);

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' && Number.isFinite(val) ? Math.round(val) : fallback;
  return Math.max(min, Math.min(max, n));
}

function clampFloat(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' && Number.isFinite(val) ? Number(val.toFixed(1)) : fallback;
  return Math.max(min, Math.min(max, n));
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

// Verify Firebase ID token (zero IAM needed) and run strictly anonymized Gemini analysis
app.post('/api/insights/analyze', async (req, res) => {
  try {
    // 1. Verify caller authentication
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!adminApp) {
      res.status(503).json({ error: 'Authentication service is not configured.' });
      return;
    }
    const idToken = authHeader.slice('Bearer '.length).trim();
    if (!idToken || idToken.length > 4096) {
      res.status(401).json({ error: 'Invalid authentication token.' });
      return;
    }
    try {
      const decoded = await getAuth(adminApp).verifyIdToken(idToken);
      if (!decoded.email_verified) {
        res.status(403).json({ error: 'Verified email required.' });
        return;
      }
    } catch {
      res.status(401).json({ error: 'Authentication token could not be verified.' });
      return;
    }

    // 2. Strictly allowlist and sanitize anonymized numeric/categorical metrics only (NO names, emails, or free-text notes)
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const rawCycles = Array.isArray(body.cycles) ? body.cycles.slice(0, 36) : [];
    const rawLogs = Array.isArray(body.logs) ? body.logs.slice(0, 180) : [];
    const baselineCycleLength = clampInt(body.baselineCycleLength, 21, 45, 28);
    const baselinePeriodLength = clampInt(body.baselinePeriodLength, 2, 10, 5);
    const lastPeriodStart =
      typeof body.lastPeriodStart === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.lastPeriodStart)
        ? body.lastPeriodStart
        : null;
    const currentPhase =
      typeof body.currentPhase === 'string' && VALID_PHASES.has(body.currentPhase)
        ? body.currentPhase
        : 'follicular';

    const cleanCycles: AnonymizedCycle[] = rawCycles
      .map((item: unknown): AnonymizedCycle | null => {
        if (!item || typeof item !== 'object') return null;
        const c = item as Record<string, unknown>;
        const lengthDays = clampInt(c.lengthDays, 15, 90, 0);
        if (lengthDays === 0) return null;
        const periodDays =
          typeof c.periodDays === 'number' && Number.isFinite(c.periodDays)
            ? clampInt(c.periodDays, 1, 14, 5)
            : null;
        return { lengthDays, periodDays };
      })
      .filter((x: AnonymizedCycle | null): x is AnonymizedCycle => x !== null);

    const cleanLogs: AnonymizedLogEntry[] = rawLogs
      .map((item: unknown): AnonymizedLogEntry | null => {
        if (!item || typeof item !== 'object') return null;
        const l = item as Record<string, unknown>;
        const phaseRaw = typeof l.phase === 'string' ? l.phase : '';
        if (!VALID_PHASES.has(phaseRaw)) return null;
        const moodRaw = typeof l.mood === 'string' && VALID_MOODS.has(l.mood) ? l.mood : null;
        const energy =
          typeof l.energy === 'number' && Number.isFinite(l.energy)
            ? clampInt(l.energy, 1, 5, 3)
            : null;
        const sleepQuality =
          typeof l.sleepQuality === 'number' && Number.isFinite(l.sleepQuality)
            ? clampInt(l.sleepQuality, 1, 5, 3)
            : null;
        return {
          phase: phaseRaw as AnonymizedLogEntry['phase'],
          mood: moodRaw,
          energy,
          waterGlasses: clampInt(l.waterGlasses, 0, 40, 0),
          exerciseMinutes: clampInt(l.exerciseMinutes, 0, 600, 0),
          sleepHours: clampFloat(l.sleepHours, 0, 24, 0),
          sleepQuality,
        };
      })
      .filter((x: AnonymizedLogEntry | null): x is AnonymizedLogEntry => x !== null);

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({ error: 'AI insights service is currently unavailable.' });
      return;
    }

    // Aggregate per-phase stats to send compact, strictly anonymized context
    const phaseSummary: Record<
      string,
      { count: number; avgEnergy: number | null; avgSleep: number | null; avgSleepQuality: number | null; avgWater: number; avgExercise: number; moods: Record<string, number> }
    > = {};
    for (const phase of ['menstrual', 'follicular', 'ovulation', 'luteal']) {
      const subset = cleanLogs.filter((l) => l.phase === phase);
      if (subset.length === 0) continue;
      const energies = subset.map((s) => s.energy).filter((v): v is number => v !== null);
      const sleeps = subset.map((s) => s.sleepHours).filter((v) => v > 0);
      const qualities = subset.map((s) => s.sleepQuality).filter((v): v is number => v !== null);
      const moods: Record<string, number> = {};
      for (const s of subset) {
        if (s.mood) moods[s.mood] = (moods[s.mood] || 0) + 1;
      }
      phaseSummary[phase] = {
        count: subset.length,
        avgEnergy: energies.length ? Number((energies.reduce((a, b) => a + b, 0) / energies.length).toFixed(1)) : null,
        avgSleep: sleeps.length ? Number((sleeps.reduce((a, b) => a + b, 0) / sleeps.length).toFixed(1)) : null,
        avgSleepQuality: qualities.length ? Number((qualities.reduce((a, b) => a + b, 0) / qualities.length).toFixed(1)) : null,
        avgWater: Number((subset.reduce((a, b) => a + b.waterGlasses, 0) / subset.length).toFixed(1)),
        avgExercise: Math.round(subset.reduce((a, b) => a + b.exerciseMinutes, 0) / subset.length),
        moods,
      };
    }

    const promptPayload = {
      baselineCycleLengthDays: baselineCycleLength,
      baselinePeriodLengthDays: baselinePeriodLength,
      currentPhase,
      recordedCycleCount: cleanCycles.length,
      recordedLogCount: cleanLogs.length,
      recentCycles: cleanCycles,
      phaseAggregates: phaseSummary,
    };

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      store: false,
      system_instruction:
        'You analyze strictly anonymized menstrual cycle lengths and daily wellness aggregates (mood categories, energy 1-5, water glasses, exercise minutes, sleep hours and quality 1-5). ' +
        'Write in a calm, warm, respectful, plain-English tone addressing the person directly as "you". ' +
        'Never give medical diagnoses, contraceptive advice, fertility instructions, or partner tips. ' +
        'Describe only her own observed patterns in the data provided, and suggest a refined estimated cycle length (integer 21 to 45) and period length (integer 2 to 10) grounded in her data (staying close to the baseline if data is sparse). ' +
        'Always note clearly that predictions are estimates only and not for contraception or medical diagnosis.',
      input: `Analyze this anonymized cycle and wellness summary:\n${JSON.stringify(promptPayload)}`,
      generation_config: {
        thinking_level: 'low',
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            predictedCycleLength: {
              type: 'integer',
              description: 'Refined estimate of average cycle length in days, between 21 and 45.',
            },
            predictedPeriodLength: {
              type: 'integer',
              description: 'Refined estimate of typical period duration in days, between 2 and 10.',
            },
            summary: {
              type: 'string',
              description: 'A warm, concise 2-3 sentence overview describing her cycle regularity and wellness patterns. Max 600 chars.',
            },
            patterns: {
              type: 'array',
              items: { type: 'string' },
              description: '2 to 4 concise factual observations comparing her own phases, mood, energy, water, exercise, or sleep. Max 200 chars each.',
            },
            confidenceNote: {
              type: 'string',
              description: 'Short note on estimate confidence based on sample size, noting estimates are not for contraception or medical diagnosis. Max 220 chars.',
            },
          },
          required: ['predictedCycleLength', 'predictedPeriodLength', 'summary', 'patterns', 'confidenceNote'],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'The analysis service returned an empty response.' });
      return;
    }

    const parsedResult = JSON.parse(rawText) as {
      predictedCycleLength?: unknown;
      predictedPeriodLength?: unknown;
      summary?: unknown;
      patterns?: unknown;
      confidenceNote?: unknown;
    };

    const predictedCycleLength = clampInt(
      parsedResult.predictedCycleLength,
      21,
      45,
      baselineCycleLength
    );
    const predictedPeriodLength = clampInt(
      parsedResult.predictedPeriodLength,
      2,
      10,
      baselinePeriodLength
    );
    const summary =
      typeof parsedResult.summary === 'string' && parsedResult.summary.trim()
        ? parsedResult.summary.trim().slice(0, 950)
        : 'Based on your logged history, your cycle estimate stays close to your baseline average.';
    const patterns = Array.isArray(parsedResult.patterns)
      ? parsedResult.patterns
          .filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
          .slice(0, 6)
          .map((p) => p.trim().slice(0, 230))
      : [];
    const confidenceNote =
      typeof parsedResult.confidenceNote === 'string' && parsedResult.confidenceNote.trim()
        ? parsedResult.confidenceNote.trim().slice(0, 290)
        : 'Estimate only — not for contraception or medical diagnosis.';

    // Return validated insight (client computes exact predicted dates from lastPeriodStart cleanly)
    res.json({
      source: 'ai',
      predictedCycleLength,
      predictedPeriodLength,
      lastPeriodStart,
      summary,
      patterns,
      confidenceNote,
      dataCycleCount: cleanCycles.length,
      dataLogCount: cleanLogs.length,
    });
  } catch (err) {
    console.error('Insight analysis error:', err instanceof Error ? err.message : 'Unknown error');
    res.status(502).json({ error: 'Unable to generate AI pattern analysis right now.' });
  }
});

// Mount Vite middlewares in dev or serve built dist in production
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const port = Number(process.env.PORT) || 3000;

  if (!isProd) {
    // HMR is disabled behind the preview proxy; serve a stub /@vite/client
    // implementing Vite's client exports so the browser never opens a dead WebSocket.
    app.get('/@vite/client', (_req, res) => {
      res
        .type('application/javascript')
        .send(
          [
            'export class ErrorOverlay extends HTMLElement {}',
            'export function createHotContext() {',
            '  return { accept() {}, acceptExports() {}, dispose() {}, prune() {}, invalidate() {}, on() {}, off() {}, send() {}, data: {} };',
            '}',
            'export function injectQuery(url) { return url; }',
            'export function updateStyle(id, content) {',
            '  let el = document.querySelector(`style[data-vite-dev-id="${id}"]`);',
            '  if (!el) {',
            '    el = document.createElement("style");',
            '    el.setAttribute("data-vite-dev-id", id);',
            '    document.head.appendChild(el);',
            '  }',
            '  el.textContent = content;',
            '}',
            'export function removeStyle(id) {',
            '  const el = document.querySelector(`style[data-vite-dev-id="${id}"]`);',
            '  if (el) el.remove();',
            '}',
          ].join('\n')
        );
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Petal server listening on port ${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
