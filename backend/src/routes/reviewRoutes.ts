import { Router, Request, Response } from 'express';
import { ReviewService } from '../services/reviewService';
import { StorageService } from '../services/storageService';
import { ReviewRequest } from '../types/review';

export function createReviewRouter(
  reviewService: ReviewService,
  storage: StorageService
): Router {
  const router = Router();

  router.post('/review', async (req: Request, res: Response) => {
    try {
      const body = req.body as ReviewRequest;
      const { result, ledger } = await reviewService.runReview(body);
      res.json({ result, ledger });
    } catch (err) {
      const message = (err as Error).message;
      const status = message.includes('required') || message.includes('must be') ? 400 : 500;
      res.status(status).json({ error: message });
    }
  });

  router.get('/reviews', (_req: Request, res: Response) => {
    const limit = Math.min(parseInt(String(_req.query.limit ?? '50'), 10) || 50, 100);
    res.json({ reviews: storage.getReviews(limit) });
  });

  router.get('/ledger', (_req: Request, res: Response) => {
    res.json({ ledger: storage.getLedger() });
  });

  return router;
}
