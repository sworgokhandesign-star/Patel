import fs from 'fs';
import path from 'path';
import { GoogleGenAI } from '@google/genai';
import { getApp, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

export interface ApiRequestLike {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
  on?: (event: string, listener: (chunk: Buffer | string) => void) => void;
}

export interface ApiResponseLike {
  status: (code: number) => ApiResponseLike;
  json: (payload: unknown) => unknown;
  setHeader?: (name: string, value: string) => void;
}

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

let cachedConfig: Record<string, unknown> | null = null;

function readAppletFirebaseConfig(): Record<string, unknown> {
  if (cachedConfig) return cachedConfig;
  const candidates = [
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
    path.resolve(process.cwd(), '..', 'firebase-applet-config.json'),
  ];
  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) {
        cachedConfig = JSON.parse(fs.readFileSync(candidate, 'utf-8')) as Record<string, unknown>;
        return cachedConfig;
      }
    } catch {
      // Ignore unreadable candidate path
    }
  }
  cachedConfig = {};
  return cachedConfig;
}

function getFirebaseProjectId(): string {
  const fromEnv = (process.env.FIREBASE_PROJECT_ID || '').trim();
  if (fromEnv) return fromEnv;
  const cfg = readAppletFirebaseConfig();
  return typeof cfg.projectId === 'string' && cfg.projectId !== 'remixed-project-id'
    ? cfg.projectId.trim()
    : '';
}

function getFirebaseDatabaseId(): string {
  const fromEnv = (process.env.FIREBASE_DATABASE_ID || '').trim();
  if (fromEnv) return fromEnv;
  const cfg = readAppletFirebaseConfig();
  return typeof cfg.firestoreDatabaseId === 'string' &&
    cfg.firestoreDatabaseId !== 'remixed-firestore-database-id'
    ? cfg.firestoreDatabaseId.trim()
    : '(default)';
}

function getAdminApp(projectId: string): App | null {
  if (!projectId) return null;
  return getApps().length ? getApp() : initializeApp({ projectId });
}

function getHeader(
  headers: Record<string, string | string[] | undefined>,
  name: string
): string | undefined {
  const direct = headers[name] ?? headers[name.toLowerCase()];
  if (typeof direct === 'string') return direct;
  if (Array.isArray(direct) && typeof direct[0] === 'string') return direct[0];
  return undefined;
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' && Number.isFinite(val) ? Math.round(val) : fallback;
  return Math.max(min, Math.min(max, n));
}

function clampFloat(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' && Number.isFinite(val) ? Number(val.toFixed(1)) : fallback;
  return Math.max(min, Math.min(max, n));
}

async function readJsonBody(req: ApiRequestLike): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string') {
    const parsed = JSON.parse(req.body);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  }
  if (Buffer.isBuffer(req.body)) {
    const parsed = JSON.parse(req.body.toString('utf-8'));
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  }
  if (typeof req.on === 'function') {
    const chunks: Buffer[] = [];
    let total = 0;
    await new Promise<void>((resolve, reject) => {
      req.on!('data', (chunk) => {
        const buf = typeof chunk === 'string' ? Buffer.from(chunk) : chunk;
        total += buf.length;
        if (total > 128 * 1024) {
          reject(new Error('Payload too large'));
          return;
        }
        chunks.push(buf);
      });
      req.on!('end', () => resolve());
      req.on!('error', (err) => reject(err));
    });
    if (chunks.length === 0) return {};
    const parsed = JSON.parse(Buffer.concat(chunks).toString('utf-8'));
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  }
  return {};
}

function getConfiguredAllowedEmails(): string[] {
  const emails = [process.env.ALLOWED_OWNER_EMAIL, process.env.ALLOWED_VIEWER_EMAIL]
    .map((e) => (typeof e === 'string' ? e.trim().toLowerCase() : ''))
    .filter((e) => e.length > 0 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));
  return Array.from(new Set(emails));
}

async function isEmailAuthorized(
  callerEmail: string,
  idToken: string,
  projectId: string,
  databaseId: string
): Promise<boolean> {
  // Primary check: explicit server-side allowlist from Vercel/server environment variables
  const configured = getConfiguredAllowedEmails();
  if (configured.length > 0) {
    return configured.includes(callerEmail);
  }

  // Fallback check (zero IAM required): read /config/access via Firestore REST
  // using the caller's own verified ID token so firestore.rules enforces access directly.
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      projectId
    )}/databases/${encodeURIComponent(databaseId)}/documents/config/access`;
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });
    if (!response.ok) return false;
    const docData = (await response.json()) as {
      fields?: {
        ownerEmail?: { stringValue?: string };
        viewerEmail?: { stringValue?: string };
      };
    };
    const ownerEmail = docData.fields?.ownerEmail?.stringValue?.trim().toLowerCase() ?? '';
    const viewerEmail = docData.fields?.viewerEmail?.stringValue?.trim().toLowerCase() ?? '';
    return callerEmail === ownerEmail || callerEmail === viewerEmail;
  } catch {
    return false;
  }
}

export async function handleAnalyzeInsights(
  req: ApiRequestLike,
  res: ApiResponseLike
): Promise<void> {
  if (req.method && req.method !== 'POST') {
    res.setHeader?.('Allow', 'POST');
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  try {
    // 1. Verify Firebase ID token (zero IAM needed)
    const authHeader = getHeader(req.headers, 'authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const projectId = getFirebaseProjectId();
    const databaseId = getFirebaseDatabaseId();
    const adminApp = getAdminApp(projectId);
    if (!adminApp) {
      res.status(503).json({ error: 'Authentication service is not configured.' });
      return;
    }

    const idToken = authHeader.slice('Bearer '.length).trim();
    if (!idToken || idToken.length > 4096) {
      res.status(401).json({ error: 'Invalid authentication token.' });
      return;
    }

    let callerEmail = '';
    try {
      const decoded = await getAuth(adminApp).verifyIdToken(idToken);
      if (!decoded.email_verified || !decoded.email) {
        res.status(403).json({ error: 'Verified email required.' });
        return;
      }
      callerEmail = decoded.email.trim().toLowerCase();
    } catch {
      res.status(401).json({ error: 'Authentication token could not be verified.' });
      return;
    }

    // 2. Enforce strict two-email allowlist
    const allowed = await isEmailAuthorized(callerEmail, idToken, projectId, databaseId);
    if (!allowed) {
      res.status(403).json({ error: 'This account is not authorized to access Petal.' });
      return;
    }

    // 3. Parse and sanitize strictly anonymized numeric/categorical metrics only
    let body: Record<string, unknown>;
    try {
      body = await readJsonBody(req);
    } catch {
      res.status(400).json({ error: 'Invalid JSON request body.' });
      return;
    }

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

    // 4. Read GEMINI_API_KEY strictly on the server
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({ error: 'AI insights service is currently unavailable.' });
      return;
    }

    const ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const phaseSummary: Record<
      string,
      {
        count: number;
        avgEnergy: number | null;
        avgSleep: number | null;
        avgSleepQuality: number | null;
        avgWater: number;
        avgExercise: number;
        moods: Record<string, number>;
      }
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
        avgEnergy: energies.length
          ? Number((energies.reduce((a, b) => a + b, 0) / energies.length).toFixed(1))
          : null,
        avgSleep: sleeps.length
          ? Number((sleeps.reduce((a, b) => a + b, 0) / sleeps.length).toFixed(1))
          : null,
        avgSleepQuality: qualities.length
          ? Number((qualities.reduce((a, b) => a + b, 0) / qualities.length).toFixed(1))
          : null,
        avgWater: Number(
          (subset.reduce((a, b) => a + b.waterGlasses, 0) / subset.length).toFixed(1)
        ),
        avgExercise: Math.round(
          subset.reduce((a, b) => a + b.exerciseMinutes, 0) / subset.length
        ),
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
              description:
                'A warm, concise 2-3 sentence overview describing her cycle regularity and wellness patterns. Max 600 chars.',
            },
            patterns: {
              type: 'array',
              items: { type: 'string' },
              description:
                '2 to 4 concise factual observations comparing her own phases, mood, energy, water, exercise, or sleep. Max 200 chars each.',
            },
            confidenceNote: {
              type: 'string',
              description:
                'Short note on estimate confidence based on sample size, noting estimates are not for contraception or medical diagnosis. Max 220 chars.',
            },
          },
          required: [
            'predictedCycleLength',
            'predictedPeriodLength',
            'summary',
            'patterns',
            'confidenceNote',
          ],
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

    res.status(200).json({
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
}
