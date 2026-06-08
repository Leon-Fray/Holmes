import { Request, Response, NextFunction } from 'express';

export function authMiddleware(apiKey: string) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!apiKey) {
      next();
      return;
    }

    const header = req.headers.authorization;
    const provided = header?.startsWith('Bearer ') ? header.slice(7) : req.headers['x-holmes-api-key'];

    if (provided !== apiKey) {
      res.status(401).json({ error: 'Unauthorized — invalid or missing API key.' });
      return;
    }

    next();
  };
}
