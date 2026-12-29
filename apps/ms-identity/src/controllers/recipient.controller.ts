import { Router } from 'express';
import { AppError } from '@quironequine/shared-middlewares';
import { RecipientRepository } from '../repositories/recipient.repository';
import { RecipientService } from '../services/recipient.service';
import { validate } from '../schemas/validate';
import {
  byUserParamsSchema,
  byVeterinarianParamsSchema,
  tenantAdminsParamsSchema,
} from '../schemas/recipient.schema';

/**
 * Diretório de destinatários (ADR-007) -- rota INTERNA: o MS5 pergunta quem
 * avisar por aqui, nunca o navegador. Montada em app.ts ANTES do
 * authMiddleware, atrás de requireServiceToken (autenticação de serviço, não
 * de usuário); o BFF não encaminha `/internal`. Sem req.ctx: o tenant vem da
 * URL, porque quem chama já sabe de qual tenant é (o evento que o MS5 está
 * tratando).
 *
 * Camada HTTP -- Dev 2 é o dono. Só trata protocolo: parse, validação,
 * status code. A regra ("quem recebe o quê") mora no RecipientService.
 */
export const recipientRouter = Router();

const service = new RecipientService(new RecipientRepository());

recipientRouter.get(
  '/tenants/:tenantId/recipients/users/:userId',
  validate(byUserParamsSchema, 'params'),
  async (req, res, next) => {
    try {
      const { tenantId, userId } = req.params as never as { tenantId: string; userId: string };
      const recipient = await service.byUser(tenantId, userId);
      if (!recipient) {
        next(AppError.notFound('Destinatário não encontrado'));
        return;
      }
      res.json(recipient);
    } catch (e) {
      next(e);
    }
  },
);

recipientRouter.get(
  '/tenants/:tenantId/recipients/veterinarians/:veterinarianId',
  validate(byVeterinarianParamsSchema, 'params'),
  async (req, res, next) => {
    try {
      const { tenantId, veterinarianId } = req.params as never as {
        tenantId: string;
        veterinarianId: string;
      };
      const recipient = await service.byVeterinarian(tenantId, veterinarianId);
      if (!recipient) {
        next(AppError.notFound('Destinatário não encontrado'));
        return;
      }
      res.json(recipient);
    } catch (e) {
      next(e);
    }
  },
);

recipientRouter.get(
  '/tenants/:tenantId/recipients/admins',
  validate(tenantAdminsParamsSchema, 'params'),
  async (req, res, next) => {
    try {
      const { tenantId } = req.params as never as { tenantId: string };
      res.json(await service.tenantAdmins(tenantId));
    } catch (e) {
      next(e);
    }
  },
);
