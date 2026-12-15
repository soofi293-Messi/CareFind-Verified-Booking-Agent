"use client";

import { Card } from "@/components/Card";
import { FactRow } from "@/components/FactRow";
import { PhoneFrame } from "@/components/PhoneFrame";
import { newPatientRow, planRow, referralRow } from "@/lib/factDisplay";
import { useLiveCase } from "@/lib/useLiveCase";

// Placeholder contact details for the family doctor's office to send the referral to -
// CLAUDE.md's "everything is simulated" rule means there's no real clinic address/fax on
// file in our data model, so this is a clearly-synthetic stand-in, not a real number.
const PLACEHOLDER_FAX = "(734) 555-0178";
const PLACEHOLDER_PHONE = "(734) 555-0177";

export default function ReferralPage() {
  const liveCase = useLiveCase();

  if (liveCase === undefined) {
    return (
      <PhoneFrame>
        <div className="min-h-screen sm:min-h-full flex items-center justify-center font-body text-body-lg">Loading...</div>
      </PhoneFrame>
    );
  }
  // Based on the durable fact that a referral was ever required for this doctor, not the
  // case's current overall status - this page is reached from a specific, already-sent
  // message's "Details" link, and that message's content doesn't stop being true just
  // because the case later moved on to something else (booked, escalated, etc.). Keying
  // this off current status was the same bug just fixed for the thread's message links.
  const referralRequired = liveCase && (liveCase.state.facts.referralNeeded?.value === "yes" || liveCase.state.facts.referralNeeded?.value === "unsure");
  if (!referralRequired) {
    return (
      <PhoneFrame>
        <div className="min-h-screen sm:min-h-full flex flex-col items-center justify-center gap-gutter-md px-page-margin text-center">
          <p className="font-body text-body-lg text-light-on-surface-variant">No referral is pending right now.</p>
          <a href="/case" className="font-label text-label-lg text-light-primary hover:underline">
            Back to messages
          </a>
        </div>
      </PhoneFrame>
    );
  }

  const { facts } = liveCase.state;
  const clinicName = `${liveCase.doctorName} Cardiology`;
  const referralArrived = facts.referralStatus?.arrived === true;
  const instruction = referralArrived
    ? "Already confirmed - no action needed on the referral."
    : facts.referralReason === "clinic_policy"
      ? `Reply 1 to get the referral and keep ${liveCase.doctorName}, or 2 and we'll find a cardiologist who doesn't need one.`
      : "Reply DONE to our text once it's sent.";

  return (
    <PhoneFrame>
    <div className="min-h-screen sm:min-h-full w-full max-w-md mx-auto flex flex-col bg-light-surface">
      <header className="sticky top-0 z-10 bg-light-surface border-b border-light-outline-variant px-page-margin py-gutter-md flex items-center gap-gutter-md">
        <a href="/case" aria-label="Back to messages" className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-light-surface-container-low text-light-on-surface hover:bg-light-surface-container">
          <span className="material-symbols-outlined text-[20px]">arrow_back</span>
        </a>
        <div className="flex flex-col">
          <span className="font-label text-label-md text-light-on-surface-variant">CareFind &middot; Cardiology</span>
          <span className="font-title text-title-md text-light-on-surface">Referral details</span>
        </div>
      </header>

      <main className="flex-1 px-page-margin py-section flex flex-col gap-section">
        <div className="flex flex-col gap-gutter-sm">
          <div>
            {referralArrived ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-success-container text-on-success-container font-label text-label-md">
                <span className="material-symbols-outlined text-[16px]">check_circle</span>
                <span>Referral on file</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-warning-container text-on-warning-container font-label text-label-md">
                <span className="material-symbols-outlined text-[16px]">schedule</span>
                <span>Waiting for referral</span>
              </span>
            )}
          </div>
          <h1 className="font-display text-display-lg-mobile text-light-on-surface text-balance">
            {referralArrived ? "Referral confirmed" : "Referral needed first"}
          </h1>
        </div>

        <Card>
          <h2 className="font-title text-title-md text-light-on-surface">What {liveCase.doctorName}&apos;s office told us</h2>
          {planRow(facts) && <FactRow {...planRow(facts)!} />}
          {newPatientRow(facts) && <FactRow {...newPatientRow(facts)!} />}
          {referralRow(facts) && <FactRow {...referralRow(facts)!} last />}
        </Card>

        <Card tone="warning">
          <h2 className="font-title text-title-md text-on-warning-container">For his family doctor&apos;s office</h2>
          <p className="font-body text-body-lg text-on-warning-container text-pretty">
            Send the referral to {clinicName} &middot; Fax <span className="tabular-nums">{PLACEHOLDER_FAX}</span> &middot; Phone{" "}
            <span className="tabular-nums">{PLACEHOLDER_PHONE}</span>
          </p>
        </Card>

        <p className="font-body text-body-lg text-light-on-surface text-pretty px-gutter-xs">{instruction}</p>
        <p className="font-body text-body-md text-light-on-surface-variant text-pretty px-gutter-xs">This is not an insurance check.</p>
      </main>
    </div>
    </PhoneFrame>
  );
}
