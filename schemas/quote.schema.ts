import { z } from 'zod';

export const pricingQuoteSchema = z.object({
  roomTypeId: z.string().uuid(),
  checkIn: z.iso.date(),
  checkOut: z.iso.date(),
  adults: z.coerce.number().int().min(1).default(1),
  children: z.coerce.number().int().min(0).default(0),
  extraBed: z.boolean().default(false),
});

export const reservationQuoteSchema = z.object({
  roomTypeId: z.string().uuid(),
  checkIn: z.iso.date(),
  checkOut: z.iso.date(),
  adults: z.number().int().min(1).default(1),
  children: z.number().int().min(0).default(0),
  extraBed: z.boolean().default(false),
  extras: z
    .array(
      z.object({
        id: z.string(),
        quantity: z.number().int().min(1),
      }),
    )
    .default([]),
  discount: z
    .object({
      type: z.enum(['fixed', 'percentage']),
      value: z.number().positive(),
    })
    .refine(
      (d) => d.type !== 'percentage' || d.value <= 100,
      'Discount cannot exceed 100%.',
    )
    .optional(),
});

export type ReservationQuoteInput = z.input<typeof reservationQuoteSchema>;
