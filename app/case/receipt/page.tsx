"use client";

import { Card } from "@/components/Card";
import { FactRow } from "@/components/FactRow";
import { PhoneFrame } from "@/components/PhoneFrame";
import { newPatientRow, planRow, referralRow } from "@/lib/factDisplay";
import { useLiveCase } from "@/lib/useLiveCase";

export default function ReceiptPage() {
  const liveCase = useLiveCase();

  if (liveCase === undefined) {
    return (
      <PhoneFrame>
        <div className="min-h-screen sm:min-h-full flex items-center justify-center font-body text-body-lg">Loading...</div>
      </PhoneFrame>
    );
  }
  if (!liveCase || liveCase.status !== "booked") {
    return (
      <PhoneFrame>
        <div className="min-h-screen sm:min-h-full flex flex-col items-center justify-center gap-gutter-md px-page-margin text-center">
          <p className="font-body text-body-lg text-light-on-surface-variant">Nothing&apos;s booked yet.</p>
          <a href="/case" className="font-label text-label-lg text-light-primary hover:underline">
            Back to messages
          </a>
        </div>
      </PhoneFrame>
    );
  }

  const { facts } = liveCase.state;
  const confirmedDateTime = facts.booking?.confirmedDateTime ?? facts.opening?.time ?? "";
  const bookedToday = new Date(facts.booking?.timestamp ?? liveCase.createdAt).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });

  return (
    <PhoneFrame>
    <div className="min-h-screen sm:min-h-full w-full max-w-md mx-auto flex flex-col bg-light-surface">
      <header className="sticky top-0 z-10 bg-light-surface border-b border-light-outline-variant px-page-margin py-gutter-md flex items-center gap-gutter-md">
        <a href="/case" aria-label="Back to messages" className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-light-surface-container-low text-light-on-surface hover:bg-light-surface-container">
          <span className="material-symbols-outlined text-[20px]">arrow_back</span>
        </a>
        <div className="flex flex-col">
          <span className="font-label text-label-md text-light-on-surface-variant">CareFind &middot; Cardiology</span>
          <span className="font-title text-title-md text-light-on-surface">Booking receipt</span>
        </div>
      </header>

      <main className="flex-1 px-page-margin py-section flex flex-col gap-section">
        <h1 className="font-display text-display-lg-mobile text-light-on-surface text-balance">Appointment booked</h1>

        <section className="bg-success-container border border-light-outline-variant rounded-lg p-gutter-xl flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between gap-gutter-sm flex-wrap">
            <div className="flex items-center gap-gutter-sm">
              <span className="material-symbols-outlined text-[22px] text-on-success-container">event_available</span>
              <span className="font-label text-label-lg text-on-success-container">Confirmed by the clinic</span>
            </div>
            <span className="font-mono text-mono-sm text-on-success-container tabular-nums">{bookedToday}</span>
          </div>
          <p className="font-headline text-headline-lg text-on-success-container tabular-nums">{confirmedDateTime}</p>
          <p className="font-body text-body-md text-on-success-container">
            {liveCase.doctorName} &middot; Cardiology &middot; For {liveCase.form.patient.fullName}
          </p>
        </section>

        <Card>
          <h2 className="font-title text-title-md text-light-on-surface">What {liveCase.doctorName}&apos;s office told us</h2>
          {planRow(facts) && <FactRow {...planRow(facts)!} />}
          {newPatientRow(facts) && <FactRow {...newPatientRow(facts)!} />}
          {referralRow(facts) && <FactRow {...referralRow(facts)!} last />}
        </Card>

        <p className="font-body text-body-md text-light-on-surface-variant text-pretty px-gutter-xs">
          This is not an insurance check. {liveCase.form.bookingFor === "self" ? "Your" : "Your father's"} insurer
          decides coverage.
        </p>
      </main>
    </div>
    </PhoneFrame>
  );
}
