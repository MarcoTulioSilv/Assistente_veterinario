import express, { type Express } from 'express';
import {
  traceMiddleware,
  authMiddleware,
  errorHandler,
  notFoundHandler,
} from '@quironequine/shared-middlewares';
import { healthRouter } from './controllers/health.controller';
import { geofenceRouter } from './controllers/geofence.controller';
import { scheduleRouter } from './controllers/schedule.controller';

export function createApp(): Express {
  const app = express();

  app.use(express.json({ limit: '1mb' }));
  app.use(traceMiddleware);

  // Rotas públicas
  app.use('/health', healthRouter);

  // Rotas protegidas — exigem JWT válido.
  app.use(authMiddleware);
  app.use('/schedule', scheduleRouter);
  app.use('/geofence', geofenceRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
