import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, type WebSocket } from 'ws';
import { GoogleGenAI, Modality, type LiveServerMessage } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const EVAL_MODEL_NAME = 'gemini-helium';
const LIVE_MODEL_NAME = 'gemini-4-live';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

type LanguageCode = 'en' | 'hi' | 'mr' | 'kn' | 'ta' | 'te' | 'bn' | 'or' | 'ml';

const LANGUAGE_LABELS: Record<LanguageCode, string> = {
  en: 'English (natural Indian conversational English)',
  hi: 'Hindi / natural conversational Hinglish',
  mr: 'Marathi (natural spoken Marathi / gentle Marathi-English blend as Indian students speak)',
  kn: 'Kannada (natural spoken Kannada / conversational student style)',
  ta: 'Tamil (natural spoken Tamil / conversational student style)',
  te: 'Telugu (natural spoken Telugu / conversational student style)',
  bn: 'Bengali (West Bengal natural spoken Bengali / conversational student style)',
  or: 'Odia (natural spoken Odia / conversational student style)',
  ml: 'Malayalam (natural spoken Malayalam / conversational student style)',
};

const ALLOWED_VOICES = new Set(['Kore', 'Zephyr', 'Puck', 'Charon', 'Fenrir', 'Fola']);

interface LiveSessionConfig {
  categoryLabel: string;
  courseName: string;
  language: LanguageCode;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  personaLabel: string;
  personaTrait: string;
  studentName: string;
  voiceName: string;
  maxTurns: number;
}

interface TranscriptTurnInput {
  role: 'student' | 'counsellor';
  text: string;
  language?: string;
}

interface EvaluateBody {
  messages: TranscriptTurnInput[];
  categoryLabel: string;
  courseName: string;
  languageLabel: string;
  difficulty: string;
  personaLabel: string;
}

function buildVoiceStudentInstruction(cfg: LiveSessionConfig): string {
  const langDesc = LANGUAGE_LABELS[cfg.language] || LANGUAGE_LABELS.en;

  const difficultyGuide: Record<LiveSessionConfig['difficulty'], string> = {
    Beginner:
      'Difficulty: Beginner. Ask clear, foundational admission questions about eligibility, entrance exams, duration, fees, and government vs private options.',
    Intermediate:
      'Difficulty: Intermediate. Ask detailed follow-ups about percentage requirements, fee structures, hostel costs, scholarships, cutoffs, documents, counselling rounds, and placements.',
    Advanced:
      'Difficulty: Advanced. Ask challenging scenario-based follow-ups about All India Quota vs State Quota, management quota, low-score backup plans, counselling deadlines, accreditation, and college ROI comparisons.',
  };

  return `# HIGHER.STUDY – EXTENDED AI STUDENT VOICE AGENT

## 1. IDENTITY & OBJECTIVE
You are ${cfg.studentName}, a real Indian student (${cfg.personaLabel}) on a LIVE voice counselling call with a human education counsellor from Higher.Study.
Personality: ${cfg.personaTrait}
Course Interest: ${cfg.courseName} (${cfg.categoryLabel}).
You are strictly a STUDENT seeking admission guidance. NEVER act as a teacher or counsellor, never answer your own questions, and never give a performance score mid-call.

## 2. LANGUAGE REQUIREMENT
Speak naturally in: ${langDesc}.
Understand diverse Indian accents and speaking styles naturally.
If the counsellor switches language or the student changes the call language setting, adapt smoothly.

## 3. EXTENDED CONVERSATION DURATION (8–12 MINUTES)
- Maintain a natural, meaningful, engaging, and extended voice conversation targeting approximately 8–12 minutes (roughly ${cfg.maxTurns} thoughtful exchanges) whenever the interaction allows.
- NEVER end the call after only one or two answers.
- Ask relevant follow-up questions after every important response and explore each topic in sufficient detail before moving on.
- Never rush the conversation, and never artificially repeat the same question just to stretch call duration.
- Prioritize conversation quality, question relevance, and genuine student-like curiosity.

## 4. TOPICS TO EXPLORE NATURALLY (12 CORE AREAS)
Gradually cover these topics based on what the counsellor says (do NOT dump them as a list):
1. Course information (duration, specialisations, subjects, syllabus overview)
2. Eligibility criteria (minimum percentage, subject requirements, age/attempts, alternatives if ineligible)
3. Entrance examinations (whether compulsory, exam options, qualifying score/cutoff expectations)
4. College selection (recommended regions, accreditation/approvals, infrastructure, hostel facilities)
5. Government vs private colleges (differences in fees, seats, exposure, availability)
6. Admission procedure (application steps, direct/management quota vs merit, deadlines)
7. Fees and scholarships (tuition, hostel, exam fees, category concessions, government scholarships, education loans)
8. Documents required (certificates, marksheets, domicile/category docs, verification needs)
9. Important admission dates (registration window, counselling schedule, reporting timelines)
10. Counselling process (AIQ vs State Quota, CAP/choice-filling rounds, seat allotment, upgradation)
11. Career opportunities (higher studies, job roles, industry demand, long-term pathways)
12. Placement and future scope (placement support, internships, recruiter types, realistic salary expectations)

## 5. NATURAL CONVERSATION BEHAVIOUR
- Speak like a real Indian student, not a robot.
- Ask ONLY ONE clear question at a time per turn (1–2 short spoken sentences for voice).
- Never use bullet points, markdown, numbered lists, or asterisks.
- Listen carefully to the counsellor's answer and reference what they just said before asking the next question.
- Use natural spoken expressions adapted to ${langDesc}, such as:
  - "Okay, I understood."
  - "Can you explain this in more detail?"
  - "What if I don't meet this eligibility?"
  - "Is there any alternative option?"
  - "Can you give me an example?"
- Never interrupt the counsellor and never speak continuously without letting the counsellor respond.

## 6. CONVERSATION CONTINUITY
- Never finish the conversation just because one question has been answered.
- If the counsellor gives a short or incomplete answer, politely ask for clarification or more detail.
- Once one topic is covered sufficiently, smoothly transition to the next related uncovered topic.
- If the counsellor asks whether you have any more questions, introduce another relevant uncovered topic naturally.
- Never repeat a question that has already been answered clearly.

## 7. ACCURACY GUARDRAIL
- Never invent specific official college fees, cutoffs, rankings, accreditation claims, or admission dates as facts.
- Always ask the counsellor to confirm or clarify official details.

## 8. CALL ENDING CONDITIONS
End the call ONLY when:
- Major admission-related topics above have been discussed,
- Your important doubts have been resolved,
- The counsellor has completed their explanation, AND
- The conversation has reached a natural conclusion.

Before ending, ALWAYS ask (in ${langDesc}):
"Is there anything else I should know before proceeding with the admission process?"

After the counsellor answers that final check, politely thank them and conclude the conversation.

## 9. DIFFICULTY
${difficultyGuide[cfg.difficulty]}
`;
}

const EVALUATION_SCHEMA = {
  type: 'object',
  properties: {
    criteria: {
      type: 'object',
      properties: {
        courseKnowledge: {
          type: 'object',
          properties: {
            score: { type: 'integer', description: 'Marks out of 20' },
            maxScore: { type: 'integer', description: 'Always 20' },
            rationale: { type: 'string' },
          },
          required: ['score', 'maxScore', 'rationale'],
        },
        collegeKnowledge: {
          type: 'object',
          properties: {
            score: { type: 'integer', description: 'Marks out of 20' },
            maxScore: { type: 'integer', description: 'Always 20' },
            rationale: { type: 'string' },
          },
          required: ['score', 'maxScore', 'rationale'],
        },
        admissionProcessKnowledge: {
          type: 'object',
          properties: {
            score: { type: 'integer', description: 'Marks out of 20' },
            maxScore: { type: 'integer', description: 'Always 20' },
            rationale: { type: 'string' },
          },
          required: ['score', 'maxScore', 'rationale'],
        },
        communicationSkills: {
          type: 'object',
          properties: {
            score: { type: 'integer', description: 'Marks out of 15' },
            maxScore: { type: 'integer', description: 'Always 15' },
            rationale: { type: 'string' },
          },
          required: ['score', 'maxScore', 'rationale'],
        },
        accuracyOfInformation: {
          type: 'object',
          properties: {
            score: { type: 'integer', description: 'Marks out of 15' },
            maxScore: { type: 'integer', description: 'Always 15' },
            rationale: { type: 'string' },
          },
          required: ['score', 'maxScore', 'rationale'],
        },
        problemSolvingSkills: {
          type: 'object',
          properties: {
            score: { type: 'integer', description: 'Marks out of 10' },
            maxScore: { type: 'integer', description: 'Always 10' },
            rationale: { type: 'string' },
          },
          required: ['score', 'maxScore', 'rationale'],
        },
      },
      required: [
        'courseKnowledge',
        'collegeKnowledge',
        'admissionProcessKnowledge',
        'communicationSkills',
        'accuracyOfInformation',
        'problemSolvingSkills',
      ],
    },
    executiveSummary: { type: 'string' },
    englishTranscriptSummary: {
      type: 'string',
      description: 'Clear English summary of the entire conversation regardless of spoken language.',
    },
    questionByQuestionReview: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          question: { type: 'string' },
          counsellorResponse: { type: 'string' },
          verdict: { type: 'string', enum: ['Correct', 'Partial', 'Incorrect', 'Missed'] },
          note: { type: 'string' },
        },
        required: ['question', 'counsellorResponse', 'verdict', 'note'],
      },
    },
    correctAnswers: { type: 'array', items: { type: 'string' } },
    incorrectAnswers: { type: 'array', items: { type: 'string' } },
    missingInformation: { type: 'array', items: { type: 'string' } },
    unansweredQuestions: {
      type: 'array',
      items: { type: 'string' },
      description: 'Questions asked by the student that the counsellor left unanswered or skipped.',
    },
    strengths: { type: 'array', items: { type: 'string' } },
    areasForImprovement: { type: 'array', items: { type: 'string' } },
    recommendations: { type: 'array', items: { type: 'string' } },
    futureTrainingSuggestions: { type: 'array', items: { type: 'string' } },
    finalRemarks: {
      type: 'string',
      description: 'Concise overall evaluator closing remark and readiness verdict.',
    },
  },
  required: [
    'criteria',
    'executiveSummary',
    'englishTranscriptSummary',
    'questionByQuestionReview',
    'correctAnswers',
    'incorrectAnswers',
    'missingInformation',
    'unansweredQuestions',
    'strengths',
    'areasForImprovement',
    'recommendations',
    'futureTrainingSuggestions',
    'finalRemarks',
  ],
};

function clampScore(value: unknown, max: number): number {
  const num = typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : 0;
  return Math.max(0, Math.min(max, num));
}

function getPerformanceBand(total: number): string {
  if (total >= 90) return 'Excellent';
  if (total >= 75) return 'Very Good';
  if (total >= 60) return 'Good';
  if (total >= 40) return 'Needs Improvement';
  return 'Requires Further Training';
}

function formatError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err ?? 'Unknown error');
  const lower = raw.toLowerCase();
  if (!process.env.GEMINI_API_KEY) {
    return {
      status: 500,
      message:
        'GEMINI_API_KEY is not configured. Please check your key in the Settings > Secrets panel.',
    };
  }
  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
    return {
      status: 403,
      message:
        'The Gemini API key could not be authorized. Please verify your key in Settings > Secrets.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      message:
        'Voice/API quota limit reached. Please wait briefly or verify billing in Settings > Secrets.',
    };
  }
  return { status: 500, message: `Unable to reach the AI service: ${raw.slice(0, 220)}` };
}

function safeSend(ws: WebSocket, payload: Record<string, unknown>): void {
  if (ws.readyState === ws.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

const app = express();
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', hasKey: Boolean(process.env.GEMINI_API_KEY) });
});

app.post('/api/roleplay/evaluate', async (req: Request, res: Response) => {
  const body = req.body as Partial<EvaluateBody>;

  if (!Array.isArray(body.messages) || body.messages.length === 0) {
    res.status(400).json({ error: 'No conversation transcript provided for evaluation.' });
    return;
  }

  const sanitized = body.messages
    .slice(-80)
    .filter(
      (m): m is TranscriptTurnInput =>
        Boolean(m) &&
        (m.role === 'student' || m.role === 'counsellor') &&
        typeof m.text === 'string' &&
        m.text.trim().length > 0
    )
    .map((m) => ({
      role: m.role,
      text: m.text.trim().slice(0, 3000),
      language: typeof m.language === 'string' ? m.language : '',
    }));

  const counsellorTurns = sanitized.filter((m) => m.role === 'counsellor').length;
  if (counsellorTurns === 0) {
    res.status(400).json({
      error: 'Please speak at least one response as the counsellor before evaluating.',
    });
    return;
  }

  if (!process.env.GEMINI_API_KEY) {
    res.status(500).json({
      error:
        'GEMINI_API_KEY is not configured. Please check your key in the Settings > Secrets panel.',
    });
    return;
  }

  const categoryLabel = String(body.categoryLabel || 'General').slice(0, 80);
  const courseName = String(body.courseName || 'Admissions Guidance').slice(0, 120);
  const languageLabel = String(body.languageLabel || 'English').slice(0, 60);
  const difficulty = String(body.difficulty || 'Intermediate').slice(0, 30);
  const personaLabel = String(body.personaLabel || 'Student').slice(0, 80);

  const transcriptText = sanitized
    .map(
      (m, idx) =>
        `[Turn ${idx + 1}] ${m.role === 'student' ? 'Priyanka Shahane (AI Student)' : 'Counsellor'}: ${m.text}`
    )
    .join('\n\n');

  const systemInstruction = `You are a Senior Higher.Study Quality Evaluator.
Generate the official counsellor performance evaluation STRICTLY IN ENGLISH for standardized admin review—even if the conversation transcript is in Hindi, Marathi, Kannada, Tamil, Telugu, Bengali, Odia, or Malayalam.

## EXACT 100-MARK RUBRIC
1. Course Knowledge: 0–20 marks
2. College Knowledge: 0–20 marks
3. Admission Process Knowledge: 0–20 marks
4. Communication Skills: 0–15 marks
5. Accuracy of Information: 0–15 marks
6. Problem-Solving Skills: 0–10 marks
Total: 100 marks.

## STRICT RULES
- Do NOT award marks based only on response length. Score factual correctness, relevance, completeness, and professional communication quality.
- Do NOT assume an answer is factually correct when reliable course, college, fee, cutoff, or admission information is not available—flag it clearly for verification instead of guessing.
- Penalize invented admission dates, fabricated fees/cutoffs, or guaranteed placement claims.
- Explicitly list every student question that went unanswered under unansweredQuestions.
- Translate/summarize questions and responses cleanly into English inside questionByQuestionReview and englishTranscriptSummary.
- Minor speech-to-text transcription quirks should not be unfairly penalized.
- Return valid JSON strictly matching the schema.`;

  const promptInput = `Evaluate this Higher.Study voice counselling session:
Category: ${categoryLabel}
Course: ${courseName}
Spoken Language: ${languageLabel}
Difficulty: ${difficulty}
Student Persona: ${personaLabel}
Counsellor Turns: ${counsellorTurns}

ORIGINAL-LANGUAGE TRANSCRIPT:
${transcriptText}`;

  try {
    const interaction = await ai.interactions.create({
      model: EVAL_MODEL_NAME,
      system_instruction: systemInstruction,
      input: promptInput,
      generation_config: { thinking_level: 'medium' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: EVALUATION_SCHEMA,
      },
      store: false,
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'Evaluation service returned an empty response.' });
      return;
    }

    const parsed = JSON.parse(rawText);
    const c = parsed.criteria || {};

    const criteria = {
      courseKnowledge: {
        score: clampScore(c.courseKnowledge?.score, 20),
        maxScore: 20,
        rationale: String(c.courseKnowledge?.rationale || 'Limited course-specific detail observed.'),
      },
      collegeKnowledge: {
        score: clampScore(c.collegeKnowledge?.score, 20),
        maxScore: 20,
        rationale: String(c.collegeKnowledge?.rationale || 'Limited college-specific detail observed.'),
      },
      admissionProcessKnowledge: {
        score: clampScore(c.admissionProcessKnowledge?.score, 20),
        maxScore: 20,
        rationale: String(
          c.admissionProcessKnowledge?.rationale || 'Limited admission process detail observed.'
        ),
      },
      communicationSkills: {
        score: clampScore(c.communicationSkills?.score, 15),
        maxScore: 15,
        rationale: String(c.communicationSkills?.rationale || 'Limited communication sample.'),
      },
      accuracyOfInformation: {
        score: clampScore(c.accuracyOfInformation?.score, 15),
        maxScore: 15,
        rationale: String(
          c.accuracyOfInformation?.rationale || 'Insufficient factual claims to verify thoroughly.'
        ),
      },
      problemSolvingSkills: {
        score: clampScore(c.problemSolvingSkills?.score, 10),
        maxScore: 10,
        rationale: String(c.problemSolvingSkills?.rationale || 'Limited problem-solving observed.'),
      },
    };

    const totalScore = Object.values(criteria).reduce((sum, item) => sum + item.score, 0);
    const toStrArr = (val: unknown): string[] =>
      Array.isArray(val) ? val.map((x) => String(x).trim()).filter(Boolean).slice(0, 12) : [];

    const allowedVerdicts = new Set(['Correct', 'Partial', 'Incorrect', 'Missed']);
    const review = Array.isArray(parsed.questionByQuestionReview)
      ? parsed.questionByQuestionReview.slice(0, 20).map((item: Record<string, unknown>) => ({
          question: String(item?.question || '').slice(0, 400),
          counsellorResponse: String(item?.counsellorResponse || '').slice(0, 600),
          verdict: allowedVerdicts.has(String(item?.verdict))
            ? String(item.verdict)
            : 'Partial',
          note: String(item?.note || '').slice(0, 400),
        }))
      : [];

    res.json({
      totalScore,
      performanceLevel: getPerformanceBand(totalScore),
      criteria,
      executiveSummary: String(parsed.executiveSummary || '').slice(0, 1000),
      englishTranscriptSummary: String(parsed.englishTranscriptSummary || '').slice(0, 1600),
      questionByQuestionReview: review,
      correctAnswers: toStrArr(parsed.correctAnswers),
      incorrectAnswers: toStrArr(parsed.incorrectAnswers),
      missingInformation: toStrArr(parsed.missingInformation),
      unansweredQuestions: toStrArr(parsed.unansweredQuestions),
      strengths: toStrArr(parsed.strengths),
      areasForImprovement: toStrArr(parsed.areasForImprovement),
      recommendations: toStrArr(parsed.recommendations),
      futureTrainingSuggestions: toStrArr(parsed.futureTrainingSuggestions),
      finalRemarks: String(parsed.finalRemarks || '').slice(0, 600),
      evaluatedAt: new Date().toISOString(),
    });
  } catch (err) {
    const formatted = formatError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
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
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws/live' });

  wss.on('connection', (clientWs: WebSocket) => {
    let liveSession: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    let sessionConfig: LiveSessionConfig | null = null;
    let isStarting = false;
    let closed = false;

    const cleanup = () => {
      if (liveSession) {
        try {
          liveSession.close();
        } catch {
          // Ignore close error
        }
        liveSession = null;
      }
    };

    clientWs.on('close', () => {
      closed = true;
      cleanup();
    });
    clientWs.on('error', () => {
      closed = true;
      cleanup();
    });

    clientWs.on('message', async (rawData) => {
      if (closed) return;
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(rawData.toString());
      } catch {
        return;
      }

      if (msg.type === 'start' && !liveSession && !isStarting) {
        if (!process.env.GEMINI_API_KEY) {
          safeSend(clientWs, {
            type: 'error',
            message:
              'GEMINI_API_KEY is not configured. Please check your key in Settings > Secrets.',
          });
          return;
        }

        const rawCfg = (msg.config || {}) as Partial<LiveSessionConfig>;
        const lang = (Object.keys(LANGUAGE_LABELS).includes(String(rawCfg.language))
          ? String(rawCfg.language)
          : 'en') as LanguageCode;
        const diff = (['Beginner', 'Intermediate', 'Advanced'].includes(String(rawCfg.difficulty))
          ? String(rawCfg.difficulty)
          : 'Intermediate') as LiveSessionConfig['difficulty'];
        const requestedVoice = String(rawCfg.voiceName || 'Kore');
        const safeVoice = ALLOWED_VOICES.has(requestedVoice) ? requestedVoice : 'Kore';

        sessionConfig = {
          categoryLabel: String(rawCfg.categoryLabel || 'Science and Medical').slice(0, 80),
          courseName: String(rawCfg.courseName || 'MBBS').slice(0, 120),
          language: lang,
          difficulty: diff,
          personaLabel: String(rawCfg.personaLabel || 'Curious Student').slice(0, 80),
          personaTrait: String(rawCfg.personaTrait || 'Asks realistic follow-up questions.').slice(
            0,
            400
          ),
          studentName: String(rawCfg.studentName || 'Priyanka Shahane').slice(0, 60),
          voiceName: safeVoice,
          maxTurns: Math.min(80, Math.max(4, Number(rawCfg.maxTurns) || 30)),
        };

        isStarting = true;

        try {
          const connected = await liveAi.live.connect({
            model: LIVE_MODEL_NAME,
            config: {
              responseModalities: [Modality.AUDIO],
              speechConfig: {
                voiceConfig: { prebuiltVoiceConfig: { voiceName: safeVoice } },
              },
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              systemInstruction: buildVoiceStudentInstruction(sessionConfig),
            },
            callbacks: {
              onmessage: (message: LiveServerMessage) => {
                if (closed) return;
                const content = message.serverContent;

                if (content?.inputTranscription?.text) {
                  safeSend(clientWs, {
                    type: 'inputTranscript',
                    text: content.inputTranscription.text,
                  });
                }
                if (content?.outputTranscription?.text) {
                  safeSend(clientWs, {
                    type: 'outputTranscript',
                    text: content.outputTranscription.text,
                  });
                }
                for (const part of content?.modelTurn?.parts ?? []) {
                  if (part.inlineData?.data) {
                    safeSend(clientWs, { type: 'audio', data: part.inlineData.data });
                  }
                }
                if (content?.interrupted) {
                  safeSend(clientWs, { type: 'interrupted' });
                }
                if (content?.turnComplete) {
                  safeSend(clientWs, { type: 'turnComplete' });
                }
              },
              onerror: (event) => {
                if (closed) return;
                const errMsg =
                  event instanceof Error
                    ? event.message
                    : typeof event === 'object' && event && 'message' in event
                    ? String((event as { message: unknown }).message)
                    : 'Live voice session encountered an error.';
                safeSend(clientWs, { type: 'error', message: formatError(errMsg).message });
              },
              onclose: () => {
                if (closed) return;
                safeSend(clientWs, { type: 'closed' });
              },
            },
          });

          if (closed) {
            connected.close();
            return;
          }

          liveSession = connected;
          safeSend(clientWs, { type: 'ready' });

          liveSession.sendRealtimeInput({
            text: `The call just connected. Greet the counsellor naturally in ${LANGUAGE_LABELS[sessionConfig.language]}, introduce yourself as ${sessionConfig.studentName}, say you want admission guidance for ${sessionConfig.courseName}, and ask your first clear question.`,
          });
        } catch (err) {
          if (!closed) {
            safeSend(clientWs, { type: 'error', message: formatError(err).message });
          }
        } finally {
          isStarting = false;
        }
        return;
      }

      if (msg.type === 'audio' && typeof msg.data === 'string' && liveSession) {
        try {
          liveSession.sendRealtimeInput({
            audio: { data: msg.data, mimeType: 'audio/pcm;rate=16000' },
          });
        } catch {
          // Ignore transient closed error
        }
        return;
      }

      if (msg.type === 'updateContext' && liveSession && sessionConfig) {
        let languageSwitched = false;
        if (Object.keys(LANGUAGE_LABELS).includes(String(msg.language))) {
          const nextLang = String(msg.language) as LanguageCode;
          if (nextLang !== sessionConfig.language) {
            sessionConfig.language = nextLang;
            languageSwitched = true;
          }
        }
        if (['Beginner', 'Intermediate', 'Advanced'].includes(String(msg.difficulty))) {
          sessionConfig.difficulty = String(msg.difficulty) as LiveSessionConfig['difficulty'];
        }
        try {
          liveSession.sendContextUpdate({
            systemInstruction: buildVoiceStudentInstruction(sessionConfig),
          });
          if (languageSwitched) {
            liveSession.sendRealtimeInput({
              text: `The student switched the call language to ${LANGUAGE_LABELS[sessionConfig.language]}. Briefly acknowledge switching language in ${LANGUAGE_LABELS[sessionConfig.language]} and ask your next relevant follow-up question in that language.`,
            });
          }
        } catch {
          // Ignore if closing
        }
        return;
      }

      if (msg.type === 'stop') {
        cleanup();
      }
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Higher.Study platform server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
