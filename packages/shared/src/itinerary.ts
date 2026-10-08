import { z } from "zod";

const itineraryFields = {
  day: z.iso.date(),
  // 24-hour "HH:MM". Leave out for an all-day item.
  time: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use 24-hour time, like 14:30")
    .nullable()
    .optional(),
  title: z.string().trim().min(1, "What's happening?").max(120),
  location: z.string().trim().max(200).nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
};

export const createItineraryItemSchema = z.object(itineraryFields);
export type CreateItineraryItem = z.infer<typeof createItineraryItemSchema>;

// Any subset of fields; send null to clear an optional one.
export const updateItineraryItemSchema = z
  .object(itineraryFields)
  .partial()
  .refine((fields) => Object.keys(fields).length > 0, "Nothing to update");
export type UpdateItineraryItem = z.infer<typeof updateItineraryItemSchema>;

export type ItineraryItem = {
  id: string;
  day: string;
  time: string | null;
  title: string;
  location: string | null;
  notes: string | null;
};
