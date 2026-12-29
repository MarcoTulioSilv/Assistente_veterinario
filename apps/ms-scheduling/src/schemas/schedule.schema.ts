import { z } from 'zod';
import { SCHEDULE_LIMITS } from '@quironequine/shared-types';

// Zod 3 (GHSA-mrhx-c7xc-m3w5): todo array precisa de .max() próprio, sem
// depender só do limite de negócio aplicado depois no service.
const reminderMinutesBeforeSchema = z
  .array(z.number().int().min(0).max(SCHEDULE_LIMITS.maxReminderMinutesBefore))
  .max(SCHEDULE_LIMITS.maxReminders)
  .optional();

const animalIdsSchema = z.array(z.string().uuid()).max(50).optional();

const notesSchema = z.string().max(2000).nullable().optional();

export const listScheduleEventsSchema = z.object({
  from: z.string().datetime({ offset: true }),
  to: z.string().datetime({ offset: true }),
  status: z.enum(['scheduled', 'done', 'cancelled']).optional(),
});

export const listDaySchema = z.object({
  day: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use o formato AAAA-MM-DD')
    .optional(),
});

export const idParamSchema = z.object({
  id: z.string().uuid(),
});

export const appointmentIdParamSchema = z.object({
  appointmentId: z.string().uuid(),
});

export const createScheduleEventSchema = z.object({
  activityType: z.enum(['appointment', 'visit', 'vaccination', 'exam', 'other']),
  startsAt: z.string().datetime({ offset: true }),
  endsAt: z.string().datetime({ offset: true }).nullable().optional(),
  ownerId: z.string().uuid().nullable().optional(),
  propertyId: z.string().uuid().nullable().optional(),
  animalIds: animalIdsSchema,
  notes: notesSchema,
  reminderMinutesBefore: reminderMinutesBeforeSchema,
});

export const scheduleVisitSchema = z.object({
  startsAt: z.string().datetime({ offset: true }),
  endsAt: z.string().datetime({ offset: true }).nullable().optional(),
  ownerId: z.string().uuid().nullable().optional(),
  propertyId: z.string().uuid().nullable().optional(),
  animalIds: animalIdsSchema,
  notes: notesSchema,
  reminderMinutesBefore: reminderMinutesBeforeSchema,
  sourceAppointmentId: z.string().uuid().optional(),
});

export const updateScheduleEventSchema = z.object({
  startsAt: z.string().datetime({ offset: true }).optional(),
  endsAt: z.string().datetime({ offset: true }).nullable().optional(),
  ownerId: z.string().uuid().nullable().optional(),
  propertyId: z.string().uuid().nullable().optional(),
  animalIds: animalIdsSchema,
  notes: notesSchema,
  reminderMinutesBefore: reminderMinutesBeforeSchema,
});

export type ListScheduleEventsInput = z.infer<typeof listScheduleEventsSchema>;
export type ListDayInput = z.infer<typeof listDaySchema>;
export type CreateScheduleEventInput = z.infer<typeof createScheduleEventSchema>;
export type ScheduleVisitInput = z.infer<typeof scheduleVisitSchema>;
export type UpdateScheduleEventInput = z.infer<typeof updateScheduleEventSchema>;
