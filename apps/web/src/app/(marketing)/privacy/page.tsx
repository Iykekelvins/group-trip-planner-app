import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Stamp } from "@/components/stamp";
import { CONTACT_EMAIL, MONEY_HOLDER, SITE_NAME } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacy",
  description: `What ${SITE_NAME} collects, who can see it, and how to have it deleted.`,
};

// Plain-language and specific to what the app actually does. Update it (and the date) whenever
// what's collected, who it's shared with, or how long it's kept changes.
const UPDATED = "11 November 2026";

function Section({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section className="grid gap-3 border-t-2 border-dashed border-border pt-8 sm:grid-cols-[4rem_1fr]">
      <p className="font-mono text-sm font-bold text-on-accent-soft">{String(n).padStart(2, "0")}</p>
      <div className="flex flex-col gap-3">
        <h2 className="font-display text-3xl font-semibold tracking-tight text-text [font-variation-settings:'SOFT'_100]">
          {title}
        </h2>
        {children}
      </div>
    </section>
  );
}

function List({ items }: { items: ReactNode[] }) {
  return (
    <ul className="flex list-[square] flex-col gap-2 pl-5 marker:text-accent">
      {items.map((item, i) => (
        <li key={i}>{item}</li>
      ))}
    </ul>
  );
}

export default function PrivacyPage() {
  const email = (
    <a href={`mailto:${CONTACT_EMAIL}`} className="font-semibold text-primary underline underline-offset-4 hover:no-underline">
      {CONTACT_EMAIL}
    </a>
  );

  return (
    // Styled as an issued travel document: a sheet of paper with a number, numbered clauses and a stamp.
    <div className="px-4 py-10 sm:px-6 md:py-16">
      <article className="mx-auto flex max-w-3xl flex-col gap-8 rounded-3xl border-2 border-border bg-surface p-6 text-lg text-muted sm:p-10 [&_strong]:font-semibold [&_strong]:text-text">
        <header className="flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[0.7rem] tracking-widest uppercase">
            <span>Document GT-PRIV-01</span>
            <span>Issued {UPDATED}</span>
          </div>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h1 className="font-display text-6xl leading-none font-semibold tracking-tight text-text [font-variation-settings:'SOFT'_100,'WONK'_1]">
              Privacy
            </h1>
            <Stamp tone="accent" tilt={-6}>
              Plain English
            </Stamp>
          </div>
          <p>
            {SITE_NAME} helps friends plan trips and pay for them together. This page explains what we collect to do
            that, who can see it, and how to have it removed. The short version: we collect as little as we can, we
            never sell it, and there are no ads or trackers.
          </p>
        </header>

      <Section n={1} title="What we collect">
        <List
          items={[
            <>
              <strong>Your account:</strong> your email address and the name you choose. Your name is what your groups
              see.
            </>,
            <>
              <strong>Login codes:</strong> we email you a 6-digit code instead of using passwords. We store only a
              scrambled (hashed) version of it, and it expires after 10 minutes.
            </>,
            <>
              <strong>Code requests:</strong> the email address and IP address of each request for a code, so we can
              stop anyone flooding an inbox or guessing codes.
            </>,
            <>
              <strong>What you add to a group:</strong> group and trip names, who&apos;s going, the itinerary and
              the budget.
            </>,
            <>
              <strong>If you ask to organise trips:</strong> that you asked, when, and your answer to &ldquo;What
              kind of trips do you run?&rdquo;, so we can get in touch when organisers can join.
            </>,
            <>
              <strong>Money records:</strong> the amount, date and status of each payment you make, and each spend the
              organiser records (amount, what it was for, and who recorded it).
            </>,
          ]}
        />
      </Section>

      <Section n={2} title="Who can see it">
        <List
          items={[
            <>
              <strong>Members of your group</strong> see your name, what you&apos;ve paid towards each trip, and
              everything the group has planned and spent. That openness is the point of the app.
            </>,
            <>
              <strong>Nobody outside your group.</strong> Someone holding an invite link sees only the group&apos;s
              name and how many members it has, not who they are.
            </>,
            <>
              <strong>The services that run the app</strong>, only as needed to run it: Vercel (this website), Render
              (our server), Neon (our database), and the service that delivers login-code emails.
            </>,
          ]}
        />
      </Section>

      <Section n={3} title="Payments">
        <p>
          Payments are processed by <strong>Bachs</strong>. You enter your card or bank details on Bachs&apos; own
          payment page: we never see or store them. Bachs tells us whether a payment succeeded and how much it was for,
          and handles the details you give it under its own privacy policy. The money goes into {MONEY_HOLDER}&apos;s
          Bachs account, which pays for the trip&apos;s bookings.
        </p>
      </Section>

      <Section n={4} title="Cookies">
        <p>
          We use exactly two cookies, both to keep you logged in: a short-lived one (14 minutes) and a longer one (30
          days) that renews it. Page scripts can&apos;t read them. There are no analytics, advertising or tracking
          cookies.
        </p>
      </Section>

      <Section n={5} title="How long we keep it">
        <p>
          Your account and your groups&apos; plans are kept until you ask us to delete them. Logging out ends that login
          straight away: its cookies are cleared and the server stops accepting them.
        </p>
        <p>
          <strong>Money records are permanent.</strong> A group&apos;s accounts have to keep adding up, so payments and
          spends can&apos;t be edited or erased, only corrected by a new, visible entry. If you delete your account, we
          remove everything else and keep only those records.
        </p>
      </Section>

      <Section n={6} title="Your choices">
        <p>
          To get a copy of your data, correct it, or delete your account, email {email}. We&apos;ll reply within 30
          days, usually much sooner.
        </p>
      </Section>

      <Section n={7} title="Changes">
        <p>If we change what we collect or who we share it with, we&apos;ll update this page and the date at the top.</p>
      </Section>
      </article>
    </div>
  );
}
