import { z } from 'zod';
import { GEOFENCE_LIMITS } from '@quironequine/shared-types';

/** RF-CFG-005. Campo ausente mantém o valor atual (ver GeofenceService.updateSettings). */
export const updateGeofenceSettingsSchema = z.object({
  radiusMeters: z
    .number()
    .int()
    .min(GEOFENCE_LIMITS.minRadiusMeters)
    .max(GEOFENCE_LIMITS.maxRadiusMeters)
    .optional(),
  noVisitDays: z
    .number()
    .int()
    .min(GEOFENCE_LIMITS.minNoVisitDays)
    .max(GEOFENCE_LIMITS.maxNoVisitDays)
    .optional(),
});

/** POST /geofence/hits — a PWA manda só o id da propriedade, nunca a posição. */
export const geofenceHitSchema = z.object({
  propertyId: z.string().uuid(),
});

export type UpdateGeofenceSettingsInput = z.infer<typeof updateGeofenceSettingsSchema>;
export type GeofenceHitInput = z.infer<typeof geofenceHitSchema>;
