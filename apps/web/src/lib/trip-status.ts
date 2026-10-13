import type { TripStatus } from "@trip/shared";

// How each step of a trip's life reads on its stamp. Colour carries the mood: orange while
// something's being decided or collected, green once the money's in, ink otherwise.
export const TRIP_STATUS: Record<TripStatus, { label: string; tone: "ink" | "accent" | "success" | "warning" }> = {
  idea: { label: "Idea", tone: "ink" },
  voting: { label: "Voting", tone: "accent" },
  confirmed: { label: "Confirmed", tone: "ink" },
  funding: { label: "Funding", tone: "accent" },
  funded: { label: "Funded", tone: "success" },
  ongoing: { label: "On the road", tone: "success" },
  completed: { label: "Completed", tone: "ink" },
  cancelled: { label: "Cancelled", tone: "warning" },
};
