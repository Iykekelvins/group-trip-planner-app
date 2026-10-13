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

export const transitionTripSchema = z.object({ to: z.enum(TRIP_STATUSES) });
export type TransitionTrip = z.infer<typeof transitionTripSchema>;

export const TRIP_OPTION_KINDS = ["destination", "dates"] as const;
export type TripOptionKind = (typeof TRIP_OPTION_KINDS)[number];

// A candidate destination, or a candidate date range, for members to vote on.
export const createTripOptionSchema = z
  .discriminatedUnion("kind", [
    z.object({ kind: z.literal("destination"), label: z.string().trim().min(1).max(120) }),
    z.object({ kind: z.literal("dates"), startsOn: z.iso.date(), endsOn: z.iso.date() }),
  ])
  .superRefine((option, ctx) => {
    // ISO dates ("2026-12-01") compare correctly as plain strings.
    if (option.kind === "dates" && option.endsOn < option.startsOn) {
      ctx.addIssue({ code: "custom", path: ["endsOn"], message: "The trip can't end before it starts" });
    }
  });
export type CreateTripOption = z.infer<typeof createTripOptionSchema>;

// Locks in the trip: final destination, dates and who's going. The organiser's call
// (votes guide it; the web app pre-fills the winners).
// Who's going. Duplicates are dropped rather than rejected: listing someone twice means the same thing.
const participantIdsSchema = z
  .array(z.uuid())
  .min(1, "Pick at least one person who's going")
  .max(100)
  .transform((ids) => [...new Set(ids)]);

export const confirmTripSchema = z
  .object({
    destination: z.string().trim().min(1).max(120),
    startsOn: z.iso.date(),
    endsOn: z.iso.date(),
    participantIds: participantIdsSchema,
  })
  .superRefine((trip, ctx) => {
    if (trip.endsOn < trip.startsOn) {
      ctx.addIssue({ code: "custom", path: ["endsOn"], message: "The trip can't end before it starts" });
    }
  });
export type ConfirmTrip = z.infer<typeof confirmTripSchema>;

// Changing who's going after confirmation (someone drops out, someone joins), before funding.
export const updateParticipantsSchema = z.object({ participantIds: participantIdsSchema });
export type UpdateParticipants = z.infer<typeof updateParticipantsSchema>;

export type TripOption = {
  id: string;
  kind: TripOptionKind;
  label: string | null;
  startsOn: string | null;
  endsOn: string | null;
  voteCount: number;
  votedByMe: boolean;
  // Votes are open: friends see who wants what.
  voters: { id: string; name: string }[];
};

export type TripSummary = {
  id: string;
  title: string;
  status: TripStatus;
  destination: string | null;
  // Calendar dates ("2026-12-01"), not moments in time: the same days everywhere.
  startsOn: string | null;
  endsOn: string | null;
  // An idea's rough timing ("sometime in December"), until confirmed dates replace it.
  roughDates: string | null;
  organiser: { id: string; name: string };
  createdAt: string;
};

export type TripDetail = TripSummary & {
  groupId: string;
  description: string | null;
  estimatedCostPerPerson: number | null;
  isOrganiser: boolean;
  // Who's going: set when the trip is confirmed, empty before.
  participants: { id: string; name: string }[];
};
