import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = 3000;

const VALID_ROOMS = [
  'foyer',
  'parlor',
  'dining',
  'kitchen',
  'study',
  'bedroom',
  'cellar_hall',
] as const;

const VALID_BIASES = [
  'check_hiding',
  'guard_exit',
  'stalk_hotspot',
  'ambush_corridor',
] as const;

let aiClient: GoogleGenAI | null = null;
function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  if (!aiClient) {
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return aiClient;
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '32kb' }));

  // Low-latency adaptive AI director endpoint using gemini-3.1-flash-lite
  app.post('/api/ai/hunter-adaptation', async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured on the server.',
      });
      return;
    }

    const body = req.body ?? {};
    const topRoom =
      typeof body.topRoom === 'string' && VALID_ROOMS.includes(body.topRoom as (typeof VALID_ROOMS)[number])
        ? body.topRoom
        : 'foyer';
    const favoriteHideType =
      body.favoriteHideType === 'wardrobe' || body.favoriteHideType === 'bed'
        ? body.favoriteHideType
        : 'none';
    const hideCount = Number.isFinite(body.hideCount) ? Math.max(0, Math.min(99, Number(body.hideCount))) : 0;
    const noiseEvents = Number.isFinite(body.noiseEvents) ? Math.max(0, Math.min(999, Number(body.noiseEvents))) : 0;
    const stunsEndured = Number.isFinite(body.stunsEndured) ? Math.max(0, Math.min(20, Number(body.stunsEndured))) : 0;
    const locksSolved = Number.isFinite(body.locksSolved) ? Math.max(0, Math.min(3, Number(body.locksSolved))) : 0;
    const sanity = Number.isFinite(body.sanity) ? Math.max(0, Math.min(100, Math.round(Number(body.sanity)))) : 100;

    const prompt = [
      `Player stealth pattern summary inside Blackwood Manor:`,
      `- Most frequented room: ${topRoom}`,
      `- Hiding uses: ${hideCount} (favorite type: ${favoriteHideType})`,
      `- Recent sound cues triggered: ${noiseEvents}`,
      `- Times player stunned the Matron: ${stunsEndured}`,
      `- Front escape locks unlocked: ${locksSolved}/3`,
      `- Player sanity: ${sanity}%`,
      ``,
      `Choose the Matron's next adaptive hunting tactic and speak ONE chilling, brief whispered line (max 11 words) reacting to the player's actual habit.`,
    ].join('\n');

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite',
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          systemInstruction:
            'You are the adaptive hunter AI ("The Matron") in a gothic Victorian survival horror house. Return concise JSON only. Keep the whisper eerie, subtle, under 11 words, and directly referencing the player habit.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              whisper: {
                type: Type.STRING,
                description: 'One eerie whispered line under 11 words reacting to the player pattern.',
              },
              tacticalBias: {
                type: Type.STRING,
                description: 'One of: check_hiding, guard_exit, stalk_hotspot, ambush_corridor',
              },
              targetRoom: {
                type: Type.STRING,
                description: 'One of: foyer, parlor, dining, kitchen, study, bedroom, cellar_hall',
              },
            },
            required: ['whisper', 'tacticalBias', 'targetRoom'],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText);
      const whisper =
        typeof parsed.whisper === 'string' && parsed.whisper.trim().length > 0
          ? parsed.whisper.trim().slice(0, 96)
          : 'I know where you like to hide.';
      const tacticalBias = VALID_BIASES.includes(parsed.tacticalBias)
        ? parsed.tacticalBias
        : 'stalk_hotspot';
      const targetRoom = VALID_ROOMS.includes(parsed.targetRoom)
        ? parsed.targetRoom
        : topRoom;

      res.json({
        whisper,
        tacticalBias,
        targetRoom,
        model: 'gemini-3.1-flash-lite',
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gemini request failed';
      res.status(502).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`The Matron server listening on http://localhost:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
