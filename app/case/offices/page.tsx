"use client";

import { Badge } from "@/components/Badge";
import { Card } from "@/components/Card";
import { PhoneFrame } from "@/components/PhoneFrame";
import { useLiveCase } from "@/lib/useLiveCase";

export default function OfficesCheckedPage() {
  const liveCase = useLiveCase();

  if (liveCase === undefined) {
    return (
      <PhoneFrame>
        <div className="min-h-screen sm:min-h-full flex items-center justify-center font-body text-body-lg">Loading...</div>
      </PhoneFrame>
    );
  }
  if (!liveCase || liveCase.officesChecked.length === 0) {
    return (
      <PhoneFrame>
        <div className="min-h-screen sm:min-h-full flex flex-col items-center justify-center gap-gutter-md px-page-margin text-center">
          <p className="font-body text-body-lg text-light-on-surface-variant">No offices checked yet.</p>
          <a href="/case" className="font-label text-label-lg text-light-primary hover:underline">
            Back to messages
          </a>
        </div>
      </PhoneFrame>
    );
  }

  return (
    <PhoneFrame>
    <div className="min-h-screen sm:min-h-full w-full max-w-md mx-auto flex flex-col bg-light-surface">
      <header className="sticky top-0 z-10 bg-light-surface border-b border-light-outline-variant px-page-margin py-gutter-md flex flex-col">
        <span className="font-label text-label-md text-light-on-surface-variant">CareFind &middot; Cardiology</span>
        <span className="font-title text-title-md text-light-on-surface">Search results</span>
      </header>

      <main className="flex-1 px-page-margin py-section flex flex-col gap-section">
        <h1 className="font-display text-display-lg-mobile text-light-on-surface text-balance">Offices we checked</h1>

        <Card>
          {liveCase.officesChecked.map((office, i) => (
            <div
              key={office.doctorName}
              className={`flex flex-col gap-gutter-xs ${
                i === liveCase.officesChecked.length - 1 ? "" : "pb-gutter-md border-b border-light-outline-variant"
              }`}
            >
              <div className="flex items-start justify-between gap-gutter-sm flex-wrap">
                <span className="font-title text-title-md text-light-on-surface">{office.doctorName}</span>
                <Badge tone="neutral">{office.result}</Badge>
              </div>
              {office.quote && (
                <p className="font-body text-body-md text-light-on-surface-variant italic text-pretty">&quot;{office.quote}&quot;</p>
              )}
            </div>
          ))}
        </Card>

        <p className="font-body text-body-md text-light-on-surface-variant text-pretty px-gutter-xs">
          A member of our team is following up on the ones we couldn&apos;t confirm.
        </p>
      </main>
    </div>
    </PhoneFrame>
  );
}
