import { z } from "zod";
import { koboSchema } from "./money.js";

export const TRIP_STATUSES = [
  "idea",
  "voting",
  "confirmed",
  "funding",
  "funded",
  "ongoing",
  "completed",
  "cancelled",
] as const;
export type TripStatus = (typeof TRIP_STATUSES)[number];

export const createTripSchema = z.object({
  title: z.string().trim().min(1, "Give the trip a name").max(80),
  description: z.string().trim().max(2000).optional(),
  // An idea's rough destination and timing ("Zanzibar", "sometime in December").
  // Firm destination and dates are set when the trip is confirmed.
  destination: z.string().trim().min(1).max(120).optional(),
  roughDates: z.string().trim().min(1).max(100).optional(),
  // Kobo, like all money in the app.
  estimatedCostPerPerson: koboSchema.optional(),
});
export type CreateTrip = z.infer<typeof createTripSchema>;

export type TripSummary = {
  id: string;
  title: string;
  status: TripStatus;
  destination: string | null;
  // Calendar dates ("2026-12-01"), not moments in time: the same days everywhere.
  startsOn: string | null;
  endsOn: string | null;
  organiser: { id: string; name: string };
  createdAt: string;
};

export type TripDetail = TripSummary & {
  groupId: string;
  description: string | null;
  roughDates: string | null;
  estimatedCostPerPerson: number | null;
  isOrganiser: boolean;
};
