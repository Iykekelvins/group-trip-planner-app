import { cacheLife } from "next/cache";
import { ImageResponse } from "next/og";
import { formatNaira } from "@/lib/format";
import { MEMBERS, RECEIVED, SHARE, TOTAL, TRIP } from "./(marketing)/_components/example-trip";

// The preview card shown when a Group Trips link is shared (WhatsApp, X, LinkedIn…): the landing
// page's boarding pass on cream paper. Rendered once at build time, so it costs nothing per request.
// Image rendering has no CSS masks, so the ticket's notches are paper-coloured circles on its edge.
export const alt = "Group Trips: plan the trip, fund it together. A boarding pass for four friends going from Lagos to Zanzibar, 77% funded.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const C = {
  paper: "#f4ecdd",
  sheet: "#fffaf0",
  ink: "#161b33",
  muted: "#585b6e",
  border: "#dccfb7",
  accent: "#ee6a3f",
  accentText: "#9a3210",
  success: "#1c7a52",
  warning: "#a3550a",
};

const percent = Math.round((RECEIVED / TOTAL) * 100);

// Fonts, subset to just the characters drawn here (Google Fonts' `text=` parameter). If a fetch
// fails the card still renders, in the built-in font. "use cache": with Cache Components, an
// uncached fetch would make this image render on every request instead of once at build time.
async function loadFont(family: string, axes: string, text: string): Promise<ArrayBuffer | null> {
  "use cache";
  cacheLife("max"); // the fonts never change
  try {
    const css = await (
      await fetch(`https://fonts.googleapis.com/css2?family=${family}:${axes}&text=${encodeURIComponent(text)}`)
    ).text();
    const url = css.match(/src: url\((.+?)\) format/)?.[1];
    return url ? await (await fetch(url)).arrayBuffer() : null;
  } catch {
    return null;
  }
}

const HEADLINE = "Plan the trip.";
const HEADLINE_ITALIC = "Fund it together.";
const MONO_TEXT = [
  "BOARDING PASS · GROUP TRIP",
  TRIP.code,
  TRIP.from.city,
  TRIP.to.city,
  "TRIP FUND",
  formatNaira(RECEIVED),
  `of ${formatNaira(TOTAL)} · ${percent}%`,
  "PAID DUE 1 DEC ₦450K IN",
  "FOR FRIENDS WHO TRAVEL TOGETHER",
].join("");

function stampFor(paid: number) {
  if (paid >= SHARE) return { text: "PAID", color: C.success, tilt: -7 };
  if (paid >= SHARE / 2) return { text: `₦${paid / 100_000}K IN`, color: C.ink, tilt: 4 };
  return { text: "DUE 1 DEC", color: C.warning, tilt: -3 };
}

export default async function OpengraphImage() {
  const [display, displayItalic, mono] = await Promise.all([
    loadFont("Fraunces", "wght@600", `Group Trips${HEADLINE}${TRIP.from.code}${TRIP.to.code}${MEMBERS.map((m) => m.name).join("")}`),
    loadFont("Fraunces", "ital,wght@1,400", `Trips${HEADLINE_ITALIC}`),
    loadFont("Space+Mono", "wght@700", MONO_TEXT),
  ]);
  const fonts = [
    display && { name: "Fraunces", data: display, weight: 600 as const, style: "normal" as const },
    displayItalic && { name: "Fraunces", data: displayItalic, weight: 400 as const, style: "italic" as const },
    mono && { name: "Mono", data: mono, weight: 700 as const, style: "normal" as const },
  ].filter((f) => !!f);

  const label = { fontFamily: "Mono", fontSize: 15, letterSpacing: 2, color: C.muted };

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", gap: 56, padding: "0 72px", background: C.paper, color: C.ink }}>
        {/* Left: the brand and the promise */}
        <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <svg width="56" height="56" viewBox="0 0 32 32">
              <g transform="rotate(-12 16 16)">
                <path d="M7 9H18a2 2 0 0 0 4 0H25a2 2 0 0 1 2 2V21a2 2 0 0 1-2 2H22a2 2 0 0 0-4 0H7a2 2 0 0 1-2-2V11a2 2 0 0 1 2-2Z" fill={C.accent} />
                <path d="M20 12.5v7" stroke={C.paper} strokeWidth="1.6" strokeDasharray="1.6 1.6" />
                <path d="M8.5 14h7M8.5 18h4.5" stroke="#1c0d05" strokeWidth="1.6" strokeLinecap="round" />
              </g>
            </svg>
            <div style={{ display: "flex", fontFamily: "Fraunces", fontSize: 40, fontWeight: 600 }}>
              Group&nbsp;<span style={{ fontStyle: "italic", fontWeight: 400 }}>Trips</span>
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", marginTop: 44, fontFamily: "Fraunces", fontSize: 84, lineHeight: 1, letterSpacing: -2 }}>
            <span style={{ fontWeight: 600 }}>{HEADLINE}</span>
            <span style={{ fontStyle: "italic", fontWeight: 400, color: C.accentText, marginTop: 8 }}>{HEADLINE_ITALIC}</span>
          </div>
          <div style={{ ...label, marginTop: 40, fontSize: 18 }}>FOR FRIENDS WHO TRAVEL TOGETHER</div>
        </div>

        {/* Right: the boarding pass */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            width: 470,
            borderRadius: 28,
            background: C.sheet,
            transform: "rotate(-2.5deg)",
            boxShadow: "0 24px 48px rgba(22,27,51,0.16)",
            position: "relative",
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", padding: "30px 34px 24px" }}>
            <div style={{ ...label, display: "flex", justifyContent: "space-between" }}>
              <span>BOARDING PASS · GROUP TRIP</span>
              <span>{TRIP.code}</span>
            </div>
            <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", marginTop: 18 }}>
              <div style={{ display: "flex", flexDirection: "column" }}>
                <span style={{ fontFamily: "Fraunces", fontWeight: 600, fontSize: 80, lineHeight: 1 }}>{TRIP.from.code}</span>
                <span style={{ ...label, marginTop: 6 }}>{TRIP.from.city}</span>
              </div>
              <div style={{ display: "flex", flex: 1, margin: "0 18px 34px", borderTop: `3px dashed ${C.border}` }} />
              <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
                <span style={{ fontFamily: "Fraunces", fontWeight: 600, fontSize: 80, lineHeight: 1 }}>{TRIP.to.code}</span>
                <span style={{ ...label, marginTop: 6 }}>{TRIP.to.city}</span>
              </div>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", marginTop: 22, rowGap: 14 }}>
              {MEMBERS.map((m) => {
                const s = stampFor(m.paid);
                return (
                  <div key={m.name} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "50%", paddingRight: 18 }}>
                    <span style={{ fontFamily: "Fraunces", fontWeight: 600, fontSize: 26 }}>{m.name}</span>
                    <span
                      style={{
                        fontFamily: "Mono",
                        fontSize: 14,
                        letterSpacing: 1,
                        color: s.color,
                        border: `2.5px solid ${s.color}`,
                        borderRadius: 6,
                        padding: "2px 8px",
                        transform: `rotate(${s.tilt}deg)`,
                      }}
                    >
                      {s.text}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* The stub: the trip fund, across a tear line with a notch at each end */}
          <div style={{ display: "flex", flexDirection: "column", padding: "22px 34px 30px", borderTop: `3px dashed ${C.border}` }}>
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }}>
              <span style={label}>TRIP FUND</span>
              <span style={{ ...label, color: C.ink }}>{`of ${formatNaira(TOTAL)} · ${percent}%`}</span>
            </div>
            <span style={{ fontFamily: "Mono", fontSize: 44, marginTop: 6 }}>{formatNaira(RECEIVED)}</span>
            <div style={{ display: "flex", height: 12, marginTop: 14, borderRadius: 6, background: "#ebe2d1" }}>
              <div style={{ display: "flex", width: `${percent}%`, borderRadius: 6, background: C.accent }} />
            </div>
          </div>
          <div style={{ position: "absolute", left: -16, bottom: 162, width: 32, height: 32, borderRadius: 16, background: C.paper }} />
          <div style={{ position: "absolute", right: -16, bottom: 162, width: 32, height: 32, borderRadius: 16, background: C.paper }} />
        </div>
      </div>
    ),
    { ...size, fonts },
  );
}
