import { Pool } from 'pg';
import jwt from 'jsonwebtoken';
import { RequestHandler } from 'express';
import { createApp } from './app';

// Replace with the team's real Step 1 middleware when it exists.
const authenticate: RequestHandler = (req, res, next) => {
  try {
    const token = (req.headers.authorization ?? '').replace('Bearer ', '');
    const payload = jwt.verify(token, process.env.JWT_SECRET!) as { sub: string };
    const id = Number(payload.sub);
    if (!Number.isInteger(id) || id <= 0) throw new Error('bad subject');
    res.locals.studentId = id; // student.student_id (integer)
    next();
  } catch {
    res.status(401).json({ error: 'unauthorized' });
  }
};

const db = new Pool({ connectionString: process.env.DATABASE_URL });
createApp({ db, authenticate }).listen(process.env.PORT ?? 3000, () => console.log('Komore API up'));
