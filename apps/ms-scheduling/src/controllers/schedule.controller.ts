import { Router } from 'express';
import { AppError } from '@quironequine/shared-middlewares';
import { ScheduleEventRepository } from '../repositories/schedule-event.repository';
import { ScheduleService } from '../services/schedule.service';
import { validate } from '../schemas/validate';
import {
  listScheduleEventsSchema,
  listDaySchema,
  idParamSchema,
  appointmentIdParamSchema,
  createScheduleEventSchema,
  scheduleVisitSchema,
  updateScheduleEventSchema,
} from '../schemas/schedule.schema';

/**
 * Camada HTTP — Dev 2 é o dono. Só trata protocolo: parse, validação, status
 * code. O Zod valida formato; a regra de negócio (datas, lembretes, campos
 * obrigatórios por tipo) mora no ScheduleService, que a tela recebe como
 * 422/409/404 (ver IScheduleService).
 *
 * /day, /returns/:appointmentId e /visits vêm antes de /:id -- senão o
 * Express casaria "day"/"visits" com o parâmetro :id.
 */
export const scheduleRouter = Router();

const service = new ScheduleService(new ScheduleEventRepository());

scheduleRouter.get('/day', validate(listDaySchema, 'query'), async (req, res, next) => {
  try {
    const { day } = req.query as never as { day?: string };
    res.json(await service.listDay(req.ctx, day));
  } catch (e) {
    next(e);
  }
});

scheduleRouter.get(
  '/returns/:appointmentId',
  validate(appointmentIdParamSchema, 'params'),
  async (req, res, next) => {
    try {
      const { appointmentId } = req.params as never as { appointmentId: string };
      const event = await service.findReturn(req.ctx, appointmentId);
      if (!event) {
        next(AppError.notFound('Nenhum retorno ativo para este atendimento'));
        return;
      }
      res.json(event);
    } catch (e) {
      next(e);
    }
  },
);

scheduleRouter.post('/visits', validate(scheduleVisitSchema, 'body'), async (req, res, next) => {
  try {
    res.status(201).json(await service.scheduleVisit(req.ctx, req.body));
  } catch (e) {
    next(e);
  }
});

scheduleRouter.get('/', validate(listScheduleEventsSchema, 'query'), async (req, res, next) => {
  try {
    res.json(await service.list(req.ctx, req.query as never));
  } catch (e) {
    next(e);
  }
});

scheduleRouter.get('/:id', validate(idParamSchema, 'params'), async (req, res, next) => {
  try {
    const event = await service.findById(req.ctx, req.params.id as string);
    if (!event) {
      next(AppError.notFound('Evento da agenda não encontrado'));
      return;
    }
    res.json(event);
  } catch (e) {
    next(e);
  }
});

scheduleRouter.post('/', validate(createScheduleEventSchema, 'body'), async (req, res, next) => {
  try {
    res.status(201).json(await service.create(req.ctx, req.body));
  } catch (e) {
    next(e);
  }
});

scheduleRouter.patch(
  '/:id',
  validate(idParamSchema, 'params'),
  validate(updateScheduleEventSchema, 'body'),
  async (req, res, next) => {
    try {
      res.json(await service.update(req.ctx, req.params.id as string, req.body));
    } catch (e) {
      next(e);
    }
  },
);

scheduleRouter.post('/:id/complete', validate(idParamSchema, 'params'), async (req, res, next) => {
  try {
    res.json(await service.complete(req.ctx, req.params.id as string));
  } catch (e) {
    next(e);
  }
});

scheduleRouter.post('/:id/cancel', validate(idParamSchema, 'params'), async (req, res, next) => {
  try {
    res.json(await service.cancel(req.ctx, req.params.id as string));
  } catch (e) {
    next(e);
  }
});

scheduleRouter.delete('/:id', validate(idParamSchema, 'params'), async (req, res, next) => {
  try {
    await service.remove(req.ctx, req.params.id as string);
    res.status(204).end();
  } catch (e) {
    next(e);
  }
});
