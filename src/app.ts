import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import path from 'path';
import { ZodError } from 'zod';
import { apiKeyAuth } from './middleware/apiKeyAuth';
import { apiRouter } from './routes';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(cors());
  app.use(express.json({ limit: '1mb' }));
  app.use(morgan('dev'));

  app.get('/', (_req, res) => {
    res.json({ ok: true, service: 'litecoin-rpc-microservice' });
  });

  // Минимальный UI (статические файлы)
  const publicDir = path.join(process.cwd(), 'public');
  app.get('/ui', (_req, res) => res.redirect(302, '/ui/'));
  app.use('/ui', express.static(publicDir));

  app.use('/api/v1', apiKeyAuth, apiRouter);

  app.use((req, res) => {
    res.status(404).json({ ok: false, error: 'NOT_FOUND', path: req.path });
  });

  app.use(((err, _req, res, _next) => {
    if (err instanceof ZodError) {
      return res.status(400).json({
        ok: false,
        error: 'VALIDATION_ERROR',
        details: err.flatten()
      });
    }

    const status = typeof (err as any)?.status === 'number' ? (err as any).status : 500;
    const message =
      typeof (err as any)?.message === 'string' ? (err as any).message : 'Internal Server Error';

    if (status >= 500) console.error(err);
    return res.status(status).json({ ok: false, error: message });
  }) as express.ErrorRequestHandler);

  return app;
}


