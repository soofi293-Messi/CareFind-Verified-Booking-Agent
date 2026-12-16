"use client";

import { useState } from "react";

// Presenter-only page, not part of the real product (like app/page.tsx's old "Prototype
// control" box, just moved to its own page instead of sitting on the real booking form).
// Left panel explains each scenario; right panel embeds the actual product live, running
// whichever one is selected - the "narration left, click through right" layout Soofi wanted,
// built into the deployed app itself instead of relying on an external tool.
//
// Fixed to the viewport height with no page-level scroll. The sidebar and the product panel
// are independent grid columns, each with their own height/scroll - adding more text to the
// sidebar never shrinks the product panel, unlike a full-width header sitting above both
// (which is why that approach was dropped - it ate into the phone's height directly).
const SCENARIOS = [
  {
    id: "happy_path",
    title: "Happy path",
    blurb: [
      "The simplest case - the first cardiologist checked takes Ramesh's exact plan, is accepting new patients, and no referral is needed.",
      "Watch the agent verify all three facts with the clinic, then book only after Priya replies YES.",
    ],
  },
  {
    id: "wrong_plan_then_ok",
    title: "First doctor doesn't work out",
    blurb: [
      "Dr. Aaron James doesn't take this plan.",
      "Watch the agent automatically check another cardiologist (Dr. Chen) without asking Priya to do anything, then explain to her why it moved on before showing the good news.",
    ],
  },
  {
    id: "referral_plan",
    title: "Referral required by the plan",
    blurb: [
      "The clinic takes the plan, but it requires a referral from the family doctor first - because the plan itself requires it.",
      "Watch the DONE then YES flow, and the code gate still requiring her final YES even after the referral is confirmed.",
    ],
  },
  {
    id: "referral_clinic_policy",
    title: "Referral required by clinic policy",
    blurb: [
      "This time the referral isn't required by the plan at all - it's just this office's own policy.",
      "Priya gets a real choice: get the referral and keep this doctor, or let the agent find one that doesn't need it.",
    ],
  },
  {
    id: "unsure_escalate",
    title: "Clinic won't confirm",
    blurb: [
      "The clinic won't commit to a clear answer.",
      "Watch the agent record \"unsure\" instead of guessing, escalate it to a person, and see it land in the staff queue - a caregiver's request never silently vanishes.",
    ],
  },
];

export default function DemoLauncherPage() {
  const [selected, setSelected] = useState(SCENARIOS[0].id);
  const current = SCENARIOS.find((s) => s.id === selected)!;

  return (
    <div className="h-screen w-full grid grid-cols-[420px_1fr] bg-light-surface overflow-hidden">
      <aside className="border-r border-light-outline-variant bg-light-surface-container-lowest px-5 py-5 overflow-y-auto flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <div>
            <h1 className="font-title text-title-md text-light-on-surface">CareFind</h1>
            <p className="font-label text-label-md text-light-on-surface-variant">Verified Booking Agent</p>
          </div>
          <p className="font-body text-body-md text-light-on-surface-variant leading-relaxed text-pretty">
            An AI agent that verifies real facts with a clinic by text - exact plan accepted, new patients,
            referral - before anyone decides to book.
          </p>
          <p className="font-body text-body-md text-light-on-surface-variant leading-relaxed text-pretty">
            A code gate, not the AI, decides when to actually book: only once every fact is confirmed{" "}
            <span className="italic">and</span> the caregiver has replied YES.
          </p>
        </div>

        <div className="flex flex-col gap-2.5">
          <h2 className="font-label text-label-md text-light-on-surface-variant uppercase tracking-wide">
            Scenario
          </h2>
          {SCENARIOS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSelected(s.id)}
              className={`text-left px-4 py-3 rounded-md border font-label text-label-lg transition-colors duration-state-change ease-state-change ${
                selected === s.id
                  ? "border-light-primary bg-light-surface-variant text-light-primary"
                  : "border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low"
              }`}
            >
              {s.title}
            </button>
          ))}
        </div>

        <div className="p-4 rounded-lg bg-light-surface-variant border border-light-outline-variant flex flex-col gap-3">
          <h3 className="font-title text-title-md text-light-on-surface">{current.title}</h3>
          {current.blurb.map((line, i) => (
            <p key={i} className="font-body text-body-md text-light-on-surface-variant leading-relaxed text-pretty">
              {line}
            </p>
          ))}
        </div>
      </aside>

      <section className="bg-light-surface-container-low flex items-stretch justify-center p-4">
        <iframe
          key={selected}
          src={`/?demo=${selected}`}
          title="CareFind live product"
          className="w-full h-full rounded-lg border border-light-outline-variant bg-light-surface"
        />
      </section>
    </div>
  );
}
