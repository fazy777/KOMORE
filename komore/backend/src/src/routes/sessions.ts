import { Router } from 'express';
import multer from 'multer';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import pool from '../db';

const router = Router();

// TEMPORARY: hardcoded test user.
// Replace with the logged-in user (from JWT) once login is merged.
const TEST_USER_ID = 1;

// ---------- Photo upload setup ----------
const uploadDir = path.join(__dirname, '..', '..', 'uploads');
fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const ext = file.mimetype === 'image/png' ? '.png' : '.jpg';
    cb(null, `proof-${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (['image/jpeg', 'image/png'].includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only JPEG or PNG photos are allowed'));
    }
  },
});

const uploadPhoto = upload.single('photo');

const MIN_PHOTO_BYTES = 30 * 1024; // very small files are almost certainly blank or fake
const MAX_AI_IMAGE_BYTES = 6 * 1024 * 1024;

type AiResult = { ok: boolean; reason: string };

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

// Temporary Google errors (overloaded or server problems) are worth retrying
const RETRYABLE_STATUS = [500, 502, 503, 504];
const RETRY_DELAYS_MS = [2000, 4000, 8000];

// Asks Gemini (vision) whether the photo shows real work for this task.
async function verifyWithAI(
  filePath: string,
  mimeType: string,
  taskTitle: string
): Promise<AiResult> {
  console.log(
    'verifyWithAI called. AI_VERIFY =',
    process.env.AI_VERIFY,
    '| key present =',
    Boolean(process.env.GEMINI_API_KEY)
  );

  if (process.env.AI_VERIFY === 'off') {
    console.warn('AI_VERIFY is off: AI photo check was skipped');
    return { ok: true, reason: 'AI check skipped' };
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.warn('GEMINI_API_KEY is missing: AI photo check was skipped');
    return { ok: true, reason: 'AI check skipped' };
  }

  const buffer = fs.readFileSync(filePath);
  if (buffer.length > MAX_AI_IMAGE_BYTES) {
    return { ok: false, reason: 'The photo is too large. Please retake it.' };
  }

  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

  const prompt = [
    `A student says they finished this task: "${taskTitle}".`,
    'They uploaded the attached photo as proof.',
    'Be strict. The photo must clearly show the finished work itself and the',
    'content must match this task (for a physics task: equations, derivations,',
    'solved problems, diagrams or lab data; for a coding task: visible code;',
    'for a report: written pages of the report).',
    'Answer "verified": false if the photo mainly shows a laptop, keyboard, desk,',
    'room, phone, person, pet, wall, a blank or home screen, a desktop,',
    'a task list or title only, or a screen whose readable content is not the',
    'finished work for this task.',
    'Allow messy handwriting or a slightly blurry photo, but the work must be',
    'readable enough to recognise.',
    'Reply with JSON only, no other text:',
    '{"verified": true or false, "reason": "one short sentence for the student"}',
  ].join(' ');

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  const body = JSON.stringify({
    contents: [
      {
        parts: [
          { inline_data: { mime_type: mimeType, data: buffer.toString('base64') } },
          { text: prompt },
        ],
      },
    ],
    generationConfig: {
      responseMimeType: 'application/json',
      temperature: 0,
    },
  });

  // Try the request, and retry a few times when Google is temporarily overloaded
  let response: Response | null = null;
  for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
    response = await fetch(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body,
    });

    if (response.ok || !RETRYABLE_STATUS.includes(response.status)) {
      break;
    }
    if (attempt < RETRY_DELAYS_MS.length) {
      const wait = RETRY_DELAYS_MS[attempt];
      console.warn(
        `AI service busy (${response.status}). Retry ${attempt + 1}/${RETRY_DELAYS_MS.length} in ${wait / 1000}s`
      );
      await sleep(wait);
    }
  }

  if (!response || !response.ok) {
    const detail = response ? await response.text() : 'no response';
    throw new Error(`AI request failed (${response ? response.status : 'none'}): ${detail}`);
  }

  const data = (await response.json()) as any;
  const parts = data?.candidates?.[0]?.content?.parts || [];
  const text: string = parts.map((part: any) => part.text || '').join('');

  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error('AI returned an unreadable answer');
  }
  const parsed = JSON.parse(jsonMatch[0]);
  console.log('AI verdict for task:', taskTitle, '->', parsed);

  return {
    ok: parsed.verified === true,
    reason: String(parsed.reason || 'The photo does not show your finished work.'),
  };
}

// ---------- Tasks ----------

// GET /api/tasks - list all tasks of the user
router.get('/tasks', async (_req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM tasks WHERE user_id = $1 ORDER BY deadline ASC',
      [TEST_USER_ID]
    );
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch tasks' });
  }
});

// ---------- Sessions ----------

// POST /api/sessions/start - start a focus session on a task
router.post('/sessions/start', async (req, res) => {
  const { taskId, durationMinutes } = req.body;

  if (!taskId || !durationMinutes) {
    return res.status(400).json({ error: 'taskId and durationMinutes are required' });
  }

  try {
    const task = await pool.query(
      'SELECT id, title, status FROM tasks WHERE id = $1 AND user_id = $2',
      [taskId, TEST_USER_ID]
    );
    if (task.rows.length === 0) {
      return res.status(404).json({ error: 'Task not found' });
    }
    if (task.rows[0].status === 'completed') {
      return res.status(409).json({ error: 'This task is already completed' });
    }

    const pending = await pool.query(
      "SELECT id FROM sessions WHERE user_id = $1 AND status IN ('active', 'timer_finished')",
      [TEST_USER_ID]
    );
    if (pending.rows.length > 0) {
      return res
        .status(409)
        .json({ error: 'Finish or give up your current session first' });
    }

    const result = await pool.query(
      `INSERT INTO sessions (task_id, user_id, duration_minutes, status)
       VALUES ($1, $2, $3, 'active') RETURNING *`,
      [taskId, TEST_USER_ID, durationMinutes]
    );

    await pool.query("UPDATE tasks SET status = 'in_progress' WHERE id = $1", [taskId]);

    res.status(201).json({ ...result.rows[0], task_title: task.rows[0].title });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to start session' });
  }
});

// GET /api/sessions/pending - the session that is still running or waiting for proof
router.get('/sessions/pending', async (_req, res) => {
  try {
    const result = await pool.query(
      `SELECT s.*, t.title AS task_title,
              EXTRACT(EPOCH FROM (s.start_time + s.duration_minutes * INTERVAL '1 minute' - NOW())) AS seconds_left
       FROM sessions s
       JOIN tasks t ON t.id = s.task_id
       WHERE s.user_id = $1 AND s.status IN ('active', 'timer_finished')
       ORDER BY s.id DESC LIMIT 1`,
      [TEST_USER_ID]
    );
    res.json(result.rows[0] || null);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch pending session' });
  }
});

// POST /api/sessions/:id/timer-finished - the countdown reached zero, proof is now required
router.post('/sessions/:id/timer-finished', async (req, res) => {
  try {
    const result = await pool.query(
      `UPDATE sessions SET status = 'timer_finished'
       WHERE id = $1 AND user_id = $2 AND status = 'active' RETURNING *`,
      [req.params.id, TEST_USER_ID]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Active session not found' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update session' });
  }
});

// POST /api/sessions/:id/abandon - the student gives up, task goes back to pending
router.post('/sessions/:id/abandon', async (req, res) => {
  try {
    const result = await pool.query(
      `UPDATE sessions SET status = 'abandoned', completed_at = NOW()
       WHERE id = $1 AND user_id = $2 AND status IN ('active', 'timer_finished')
       RETURNING task_id`,
      [req.params.id, TEST_USER_ID]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Session not found' });
    }
    await pool.query("UPDATE tasks SET status = 'pending' WHERE id = $1", [
      result.rows[0].task_id,
    ]);
    res.json({ abandoned: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to give up session' });
  }
});

// POST /api/sessions/:id/proof - upload the photo, verify it, complete the task
router.post('/sessions/:id/proof', (req, res) => {
  uploadPhoto(req, res, async (uploadError: unknown) => {
    const removeFile = () => {
      if (req.file) {
        fs.unlink(req.file.path, () => undefined);
      }
    };

    if (uploadError) {
      const message = uploadError instanceof Error ? uploadError.message : 'Upload failed';
      return res.status(400).json({ verified: false, reason: message });
    }

    try {
      if (!req.file) {
        return res.status(400).json({ verified: false, reason: 'No photo was uploaded' });
      }

      const session = await pool.query(
        `SELECT s.id, s.task_id, t.title AS task_title
         FROM sessions s
         JOIN tasks t ON t.id = s.task_id
         WHERE s.id = $1 AND s.user_id = $2 AND s.status = 'timer_finished'`,
        [req.params.id, TEST_USER_ID]
      );
      if (session.rows.length === 0) {
        removeFile();
        return res
          .status(404)
          .json({ verified: false, reason: 'No session is waiting for proof' });
      }

      console.log('Proof received. Photo size in bytes =', req.file.size);

      // Verification rule 1: the file must not be suspiciously small
      if (req.file.size < MIN_PHOTO_BYTES) {
        removeFile();
        return res
          .status(422)
          .json({ verified: false, reason: 'The photo is too small or blank. Take a clear photo.' });
      }

      // Verification rule 2: the same photo cannot be used twice
      const hash = crypto
        .createHash('sha256')
        .update(fs.readFileSync(req.file.path))
        .digest('hex');
      const duplicate = await pool.query('SELECT id FROM sessions WHERE photo_hash = $1', [hash]);
      if (duplicate.rows.length > 0) {
        removeFile();
        return res
          .status(422)
          .json({ verified: false, reason: 'This photo was already used. Take a new photo.' });
      }

      // Verification rule 3: AI checks that the photo shows work for this task
      let ai: AiResult;
      try {
        ai = await verifyWithAI(req.file.path, req.file.mimetype, session.rows[0].task_title);
      } catch (aiError) {
        console.error(aiError);
        removeFile();
        return res.status(503).json({
          verified: false,
          reason: 'The verification service is busy right now. Please try again in a minute.',
        });
      }
      if (!ai.ok) {
        removeFile();
        return res.status(422).json({ verified: false, reason: ai.reason });
      }

      // Verified: complete the session and the task
      const photoUrl = `/uploads/${req.file.filename}`;
      await pool.query(
        `UPDATE sessions
         SET status = 'completed', photo_url = $1, photo_hash = $2, completed_at = NOW()
         WHERE id = $3`,
        [photoUrl, hash, req.params.id]
      );
      await pool.query("UPDATE tasks SET status = 'completed' WHERE id = $1", [
        session.rows[0].task_id,
      ]);

      res.json({ verified: true, photoUrl });
    } catch (err) {
      console.error(err);
      removeFile();
      res.status(500).json({ verified: false, reason: 'Server error while verifying' });
    }
  });
});

export default router;