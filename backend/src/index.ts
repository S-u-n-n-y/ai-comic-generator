import express from 'express';
import cors from 'cors';
import { config } from './config';
import projectsRouter from './routes/projects';
import generateRouter from './routes/generate';

const app = express();

app.use(cors({ origin: config.frontendUrl }));
app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use('/api/projects', projectsRouter);
app.use('/api/projects', generateRouter);

app.listen(config.port, () => {
  console.log(`Backend server running on http://localhost:${config.port}`);
});
