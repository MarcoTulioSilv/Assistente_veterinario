import { z } from 'zod';

/**
 * Diretório de destinatários (ADR-007), rota interna -- aqui não há
 * req.ctx (vem antes do authMiddleware), então o tenant e os demais ids são
 * só parâmetros de URL. O Zod garante o formato antes de chegar ao Prisma
 * (um id malformado como uuid viraria erro de cast no Postgres, não 404).
 */
export const byUserParamsSchema = z.object({
  tenantId: z.string().uuid(),
  userId: z.string().uuid(),
});

export const byVeterinarianParamsSchema = z.object({
  tenantId: z.string().uuid(),
  veterinarianId: z.string().uuid(),
});

export const tenantAdminsParamsSchema = z.object({
  tenantId: z.string().uuid(),
});

export type ByUserParamsInput = z.infer<typeof byUserParamsSchema>;
export type ByVeterinarianParamsInput = z.infer<typeof byVeterinarianParamsSchema>;
export type TenantAdminsParamsInput = z.infer<typeof tenantAdminsParamsSchema>;
