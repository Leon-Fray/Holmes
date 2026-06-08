import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { authMiddleware } from './middleware/auth';
import { createHealthRouter } from './routes/healthRoutes';
import { createReviewRouter } from './routes/reviewRoutes';
import { createJiraRouter } from './routes/jiraRoutes';
import { resolveLlmConfig } from './config/llmProvider';
import { ReviewService } from './services/reviewService';
import { StorageService } from './services/storageService';

const PORT = parseInt(process.env.PORT ?? '3847', 10);
const DATA_DIR = process.env.DATA_DIR ?? '.holmes-data';
const HOLMES_API_KEY = process.env.HOLMES_API_KEY ?? '';

const llmConfig = resolveLlmConfig(process.env);
const storage = new StorageService(DATA_DIR);
const reviewService = new ReviewService(
  {
    llmApiKey: llmConfig.apiKey,
    llmBaseUrl: llmConfig.baseUrl,
    llmModel: llmConfig.model,
    useMockWhenNoKey: (process.env.USE_MOCK_WHEN_NO_KEY ?? 'true') === 'true',
  },
  storage
);

const app = express();

app.use(cors());
app.use(express.json({ limit: '2mb' }));
app.use(authMiddleware(HOLMES_API_KEY));

app.use(createHealthRouter());
app.use('/api', createReviewRouter(reviewService, storage));
app.use('/api', createJiraRouter());

app.use((_req, res) => {
  res.status(404).json({ error: 'Not found' });
});

app.listen(PORT, () => {
  console.log(`Holmes backend listening on http://localhost:${PORT}`);
  console.log(`  Health:  GET  /health`);
  console.log(`  Review:  POST /api/review`);
  console.log(`  History: GET  /api/reviews`);
  console.log(`  Ledger:  GET  /api/ledger`);
  console.log(`  Jira:    GET  /api/jira/:ticketKey`);
  if (!llmConfig.apiKey) {
    console.log('  Mode:    Mock (no LLM API key set)');
  } else {
    console.log(`  LLM:     ${llmConfig.label} (${llmConfig.model})`);
  }
});
