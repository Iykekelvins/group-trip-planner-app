import { z } from "zod";

export const TRIP_STATUSES = ["planning", "funding", "funded", "ongoing", "completed", "cancelled"] as const;
export type TripStatus = (typeof TRIP_STATUSES)[number];

// Who's going. Duplicates are dropped rather than rejected: listing someone twice means the same thing.
const participantIdsSchema = z
  .array(z.uuid())
  .min(1, "Pick at least one person who's going")
  .max(100)
  .transform((ids) => [...new Set(ids)]);

// Where and when, as the group agreed in their chat. The dates can wait ("not fixed yet"), but
// it's both or neither, and they're needed before funding starts (deadlines hang off them).
const detailsShape = {
  title: z.string().trim().min(1, "Give the trip a name").max(80),
  destination: z.string().trim().min(1, "Where are you going?").max(120),
  startsOn: z.iso.date().optional(),
  endsOn: z.iso.date().optional(),
};

const checkDates = (trip: { startsOn?: string; endsOn?: string }, ctx: z.RefinementCtx) => {
  if (trip.startsOn && !trip.endsOn) ctx.addIssue({ code: "custom", path: ["endsOn"], message: "When's the last day?" });
  if (!trip.startsOn && trip.endsOn) ctx.addIssue({ code: "custom", path: ["startsOn"], message: "When's the first day?" });
  if (trip.startsOn && trip.endsOn && trip.endsOn < trip.startsOn) {
    ctx.addIssue({ code: "custom", path: ["endsOn"], message: "The trip can't end before it starts" });
  }
};

export const createTripSchema = z.object({ ...detailsShape, participantIds: participantIdsSchema }).superRefine(checkDates);
export type CreateTrip = z.infer<typeof createTripSchema>;

// Changing the name, where or when while the trip is being planned. Sent whole: leaving the
// dates out clears them.
export const updateTripSchema = z.object(detailsShape).superRefine(checkDates);
export type UpdateTrip = z.infer<typeof updateTripSchema>;

export const transitionTripSchema = z.object({ to: z.enum(TRIP_STATUSES) });
export type TransitionTrip = z.infer<typeof transitionTripSchema>;

// Changing who's going (someone drops out, someone joins), before funding.
export const updateParticipantsSchema = z.object({ participantIds: participantIdsSchema });
export type UpdateParticipants = z.infer<typeof updateParticipantsSchema>;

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
  isOrganiser: boolean;
  // Who's going.
  participants: { id: string; name: string }[];
};
