import { Router, Request, Response } from 'express';

export function createHealthRouter(): Router {
  const router = Router();

  router.get('/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      service: 'holmes-backend',
      timestamp: new Date().toISOString(),
    });
  });

  return router;
}
