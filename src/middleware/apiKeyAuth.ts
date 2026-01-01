import type { RequestHandler } from 'express';
import { env } from '../config/env';

export const apiKeyAuth: RequestHandler = (req, res, next) => {
  if (!env.API_KEY) return next();

  const key = req.header('x-api-key');
  if (!key || key !== env.API_KEY) {
    return res.status(401).json({ ok: false, error: 'UNAUTHORIZED' });
  }

  return next();
};


