// Facts about the public site, for metadata, link previews and the privacy page.

// The public address that link previews resolve their image URLs against. SITE_URL wins (set it
// once there's a custom domain); otherwise Vercel's production address; otherwise local dev.
// .trim(): a pasted leading space broke a production URL once.
const vercelUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
export const SITE_URL = new URL(process.env.SITE_URL?.trim() || (vercelUrl ? `https://${vercelUrl}` : "http://localhost:3001"));

export const SITE_NAME = "Group Trips";
export const TAGLINE = "Plan the trip. Fund it together.";
export const DESCRIPTION =
  "Agreed on a trip with your friends? Plan the days, set the budget and pay your share in steps. Everyone sees who's paid and where the money goes.";

// Where privacy questions, money questions and deletion requests go (shown on /privacy and the FAQ).
export const CONTACT_EMAIL = "kelvinochubili@gmail.com";

// Who holds the money: every payment lands in this person's Bachs account (see the FAQ). Groups are
// invite-only for that reason (the API's GROUP_CREATORS).
export const MONEY_HOLDER = "Kelvin";
