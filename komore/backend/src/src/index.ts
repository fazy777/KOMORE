import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import pool from './db';
import sessionsRouter from './routes/sessions';

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

// Uploaded proof photos
app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads')));

app.use('/api', sessionsRouter);

app.get('/', async (_req, res) => {
  try {
    const result = await pool.query('SELECT NOW()');
    res.json({ message: 'Komore backend is running', time: result.rows[0].now });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database connection failed' });
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Server is running at http://localhost:${PORT}`);
});