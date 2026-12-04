import { Router } from 'express';
import { requirePlus } from '@quironequine/shared-middlewares';
import { GeofenceRepository } from '../repositories/geofence.repository';
import { GeofenceService } from '../services/geofence.service';
import { publishDomainEvent } from '../events/publisher';
import { validate } from '../schemas/validate';
import { updateGeofenceSettingsSchema, geofenceHitSchema } from '../schemas/geofence.schema';

/**
 * Camada HTTP — Dev 2 é o dono. Só trata protocolo: parse, validação, status
 * code. A regra de Plano Plus mora no service (`assertPlus`), mas o
 * `requirePlus` aqui falha mais cedo e documenta a restrição na rota.
 */
export const geofenceRouter = Router();

const service = new GeofenceService(new GeofenceRepository(), publishDomainEvent);

geofenceRouter.get('/settings', requirePlus, async (req, res, next) => {
  try {
    res.json(await service.getSettings(req.ctx));
  } catch (e) {
    next(e);
  }
});

geofenceRouter.put(
  '/settings',
  requirePlus,
  validate(updateGeofenceSettingsSchema, 'body'),
  async (req, res, next) => {
    try {
      res.json(await service.updateSettings(req.ctx, req.body));
    } catch (e) {
      next(e);
    }
  },
);

geofenceRouter.get('/targets', requirePlus, async (req, res, next) => {
  try {
    res.json(await service.targets(req.ctx));
  } catch (e) {
    next(e);
  }
});

geofenceRouter.post('/hits', requirePlus, validate(geofenceHitSchema, 'body'), async (req, res, next) => {
  try {
    const { propertyId } = req.body as { propertyId: string };
    res.json(await service.hit(req.ctx, propertyId));
  } catch (e) {
    next(e);
  }
});
