import { ArrowRight, ChevronDown } from "lucide-react";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { buttonStyles } from "@/components/button-styles";
import { Reveal } from "@/components/reveal";
import { Stamp } from "@/components/stamp";
import { CONTACT_EMAIL, MONEY_HOLDER } from "@/lib/site";
import { BoardingPass } from "./_components/boarding-pass";
import { GroupChat, Itinerary, Receipt } from "./_components/trip-story";

// One trip's story, from the group chat to boarding, with each feature shown as the thing it
// replaces. Server components only: the page renders to static HTML and adds no JavaScript of its
// own beyond <Reveal>, which marks each element as it first enters the screen; the motion itself
// is CSS (globals.css): things rise, slide and get dealt in, stamps land, the receipt prints.
// Every claim here is something the app does today: keep it that way when features change.

const CHAPTERS: { id?: string; label: string; title: string; body: ReactNode; prop: ReactNode }[] = [
  {
    label: "01 · The group chat",
    title: "It starts where it always does.",
    body: "Agree on where and when in the chat, like you always do. Then the organiser turns it into a group and shares an invite link. Links expire, so old ones can't be passed around.",
    prop: <GroupChat />,
  },
  {
    label: "02 · The plan",
    title: "One plan, not forty screenshots.",
    body: "Agree it in the chat; the organiser writes up the days and the budget, so everyone has one plan to trust. Everyone's share follows from the budget.",
    prop: <Itinerary />,
  },
  {
    id: "the-money",
    label: "03 · The money",
    title: "Everyone pays their part. Everyone can see it.",
    body: (
      <>
        Shares are worked out to the kobo, split equally or your own way, with one date it&apos;s all due by. Pay in
        as many parts as you like, from ₦100. Every payment, and every naira the organiser spends, goes on the
        record, and <strong className="font-semibold text-text">the record can&apos;t be rewritten</strong>.
      </>
    ),
    prop: <Receipt />,
  },
];

const FAQ: { q: string; a: string }[] = [
  {
    q: "Who holds the money?",
    a: `${MONEY_HOLDER}, who runs Group Trips. Payments are processed by Bachs and go into ${MONEY_HOLDER}'s Bachs account, which pays for the bookings: the flights, the stay and the rest. Every spend is recorded in the app for everyone to see.`,
  },
  {
    q: "Who is Group Trips for?",
    a: `Friends who travel together and trust each other, since one person holds the money. It's invite-only for now: you join through a friend's invite link.`,
  },
  {
    q: "Can I organise my own trips?",
    a: "Not yet. While Group Trips is in early testing, every payment goes to one account, so only invited groups can collect money. Sign up and tap \"I'd like to organise trips\", and you'll be among the first to know when organisers can join.",
  },
  {
    q: "What if a trip is cancelled, or there's money left over?",
    a: "Everyone is paid back what they put towards the trip, by bank transfer, and each refund is recorded in the app. (Bachs' small fee, added on top when you paid, isn't refundable.) A trip can't be cancelled until everyone has been paid back. Money left over after a trip is paid back the same way.",
  },
  {
    q: "Do I have to pay my whole share at once?",
    a: "No. Pay in as many parts as you like, from ₦100, any time before the pay-by date. Your progress updates as soon as a payment lands.",
  },
  {
    q: "Can everyone see what's been spent?",
    a: "Yes. Every spend shows the amount, what it was for and who recorded it, and a trip can never spend more than it holds.",
  },
  {
    q: "Do I need to install an app?",
    a: "No. Group Trips works in your phone's browser or on a computer. On your phone you can add it to your home screen for one-tap access.",
  },
  {
    q: "Who do I ask about my money?",
    a: `Email ${MONEY_HOLDER} at ${CONTACT_EMAIL}. Your payments and the trip's spending are also in the app, on the trip's Money tab.`,
  },
];

const rise = (ms: number): CSSProperties => ({ animationDelay: `${ms}ms` });
const kicker = "font-mono text-xs font-bold tracking-[0.2em] uppercase";
// Fraunces at its softest, with the "wonky" letterforms: the page's voice.
const display = "font-display tracking-tight [font-variation-settings:'SOFT'_100,'WONK'_1]";

export default function LandingPage() {
  return (
    <>
      {/* Hero: the headline, then the trip itself as a boarding pass. */}
      <section className="mx-auto flex max-w-6xl flex-col gap-12 px-4 pt-12 pb-20 sm:px-6 md:gap-16 md:pt-20 md:pb-28">
        <div className="flex max-w-4xl flex-col gap-6">
          <p className={`${kicker} text-on-accent-soft motion-safe:animate-rise`} style={rise(0)}>
            Now boarding · Friends only
          </p>
          <h1 className={`${display} text-6xl leading-[0.95] font-semibold motion-safe:animate-rise sm:text-7xl lg:text-8xl`} style={rise(80)}>
            Plan the trip.
            <br />
            <em className="font-normal text-on-accent-soft">Fund it together.</em>
          </h1>
          <p className="max-w-2xl text-lg text-muted motion-safe:animate-rise sm:text-xl" style={rise(160)}>
            From the group chat to the departure lounge: once you&apos;ve agreed where you&apos;re going, plan the days
            and pay your share in steps, with everyone able to see who&apos;s paid and where the money goes.
          </p>
          <div className="flex flex-col gap-3 motion-safe:animate-rise sm:flex-row" style={rise(240)}>
            <Link href="/groups" className={buttonStyles()}>
              Log in <ArrowRight size={18} aria-hidden="true" />
            </Link>
            <Link href="#the-trip" className={buttonStyles({ variant: "outline" })}>
              Follow a trip
            </Link>
          </div>
        </div>
        <div className="motion-safe:animate-rise" style={rise(320)}>
          <BoardingPass />
        </div>
      </section>

      {/* The story: one trip, chapter by chapter. */}
      <section id="the-trip" className="scroll-mt-20 border-t-2 border-dashed border-border">
        <div className="mx-auto flex max-w-6xl flex-col gap-20 px-4 py-20 sm:px-6 md:gap-28 md:py-28">
          <Reveal kind="rise" className="flex max-w-3xl flex-col gap-4">
            <p className={`${kicker} text-muted`}>The trip</p>
            <h2 className={`${display} text-5xl leading-none font-semibold sm:text-6xl`}>
              Four friends. One trip. <em className="font-normal">Zero awkward money talk.</em>
            </h2>
          </Reveal>

          {CHAPTERS.map((c, i) => (
            <article key={c.label} id={c.id} className="grid scroll-mt-24 items-center gap-10 md:grid-cols-2 md:gap-16">
              <Reveal kind="rise" className={`flex flex-col gap-4 ${i % 2 === 1 ? "md:order-2" : ""}`}>
                <p className={`${kicker} text-on-accent-soft`}>{c.label}</p>
                <h3 className={`${display} text-4xl leading-tight font-semibold`}>{c.title}</h3>
                <p className="text-lg text-muted">{c.body}</p>
              </Reveal>
              {/* The prop slides in from its own side of the page. */}
              <Reveal kind={i % 2 === 1 ? "left" : "right"} i={1}>
                {c.prop}
              </Reveal>
            </article>
          ))}
        </div>
      </section>

      {/* Travel notes: the FAQ. */}
      <section id="faq" className="scroll-mt-20 border-t-2 border-dashed border-border">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-20 sm:px-6 md:grid-cols-[2fr_3fr] md:gap-16 md:py-28">
          <Reveal kind="rise" className="flex flex-col gap-4">
            <p className={`${kicker} text-muted`}>Travel notes</p>
            <h2 className={`${display} text-5xl leading-none font-semibold`}>Before you go.</h2>
          </Reveal>
          <div className="flex flex-col border-t-2 border-dashed border-border">
            {FAQ.map(({ q, a }, i) => (
              // Same `name` on every <details> makes an exclusive accordion: opening one closes the rest.
              <Reveal as="details" kind="rise" i={i} key={q} name="faq" className="faq group border-b-2 border-dashed border-border">
                <summary className="flex min-h-16 list-none items-center justify-between gap-4 py-4 text-xl font-semibold transition-colors hover:text-on-accent-soft focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary">
                  {q}
                  <ChevronDown
                    size={22}
                    className="shrink-0 text-muted transition-transform duration-300 group-open:rotate-180 motion-reduce:transition-none"
                    aria-hidden="true"
                  />
                </summary>
                <p className="pb-5 text-lg text-muted">{a}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* The ending: the trip gets its FUNDED stamp. An ink panel in both themes. */}
      <section className="px-4 pb-20 sm:px-6 md:pb-28">
        <Reveal kind="rise" className="mx-auto flex max-w-6xl flex-col items-start gap-8 overflow-hidden rounded-[2rem] bg-ink p-8 text-paper sm:p-12 md:flex-row md:items-center md:justify-between md:p-16">
          <div className="flex flex-col gap-5">
            <Stamp tone="onInk" size="lg" tilt={-8} animate="view" className="self-start">
              Funded
            </Stamp>
            <h2 className={`${display} text-5xl leading-none font-semibold`}>Where are you all going next?</h2>
            <p className="text-lg opacity-85">Invite-only for now: a friend&apos;s invite link gets you in.</p>
          </div>
          <Link href="/groups" className={buttonStyles({ variant: "accent", className: "w-full shrink-0 md:w-auto" })}>
            Log in <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </Reveal>
      </section>
    </>
  );
}
