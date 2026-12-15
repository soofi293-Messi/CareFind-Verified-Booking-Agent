"use client";

import { useEffect, useRef, useState } from "react";
import { MessageBubble } from "@/components/MessageBubble";
import { Button } from "@/components/Button";
import { PhoneFrame } from "@/components/PhoneFrame";
import type { CaseStatus, LiveCase } from "@/lib/liveCase";

// Which keyword chips make sense to show, per the case's current status - mirrors the
// reply keywords in text-flows.md's Flow 6 (every action-needed text has exactly one right
// keyword, besides the always-available STOP/CANCEL).
function quickReplies(status: CaseStatus): string[] {
  switch (status) {
    case "awaiting_yes":
      return ["YES"];
    case "awaiting_done":
      return ["DONE"];
    case "awaiting_referral_choice":
      return ["1", "2"];
    case "no_doctor_found":
      return ["WIDER", "HELP"];
    case "cant_see_patient":
      return ["FIND"];
    default:
      return [];
  }
}

// Where a message's own "Details: [link]" should point - determined from what the message
// itself says, not the case's current overall status. Status-based lookup broke as soon as
// the case moved to a status with no detail page of its own (e.g. "escalated_unresolved"
// after a failed booking attempt) - at that point EVERY message lost its link, including
// older ones that were perfectly valid when they were sent, and fell back to showing the
// raw "[link]" placeholder. A message's own wording never changes after it's sent, so
// keying off that instead is the correct fix, not a workaround.
function detailHrefForText(text: string): string | undefined {
  if (text.startsWith("Booked:")) return "/case/receipt";
  if (text.includes("needs a referral") || text.includes("asks for a referral")) return "/case/referral";
  if (text.includes("Reply WIDER")) return "/case/offices";
  return undefined;
}

export default function CaseThreadPage() {
  const [liveCase, setLiveCase] = useState<LiveCase | null | undefined>(undefined);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  async function refresh() {
    const res = await fetch("/api/case");
    const data = await res.json();
    setLiveCase(data.case);
  }

  useEffect(() => {
    refresh();
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [liveCase?.thread.length]);

  async function sendReply(value: string) {
    if (!value.trim() || sending) return;
    setSending(true);
    try {
      const res = await fetch("/api/reply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: value }),
      });
      const data = await res.json();
      if (data.case) setLiveCase(data.case);
      setDraft("");
    } finally {
      setSending(false);
    }
  }

  if (liveCase === undefined) {
    return (
      <PhoneFrame>
        <div className="min-h-screen sm:min-h-full flex items-center justify-center font-body text-body-lg">Loading...</div>
      </PhoneFrame>
    );
  }

  if (liveCase === null) {
    return (
      <PhoneFrame>
        <div className="min-h-screen sm:min-h-full flex flex-col items-center justify-center gap-gutter-md px-page-margin text-center">
          <p className="font-body text-body-lg text-light-on-surface-variant">
            No active request yet. Submit the booking form first.
          </p>
          <a href="/" className="font-label text-label-lg text-light-primary hover:underline">
            Go to the booking form
          </a>
        </div>
      </PhoneFrame>
    );
  }

  return (
    <PhoneFrame>
    <div className="min-h-screen sm:min-h-full w-full max-w-md mx-auto flex flex-col bg-light-surface">
      <header className="sticky top-0 z-10 bg-light-surface-container-lowest border-b border-light-outline-variant px-page-margin py-gutter-md flex items-center justify-between gap-gutter-md">
        <a href="/" aria-label="Back to form" className="inline-flex items-center justify-center w-10 h-10 rounded-full text-light-primary hover:bg-light-surface-container-low">
          <span className="material-symbols-outlined text-[22px]">arrow_back_ios_new</span>
        </a>
        <div className="flex flex-col items-center gap-0.5">
          <div className="w-9 h-9 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center font-label text-label-lg">C</div>
          <span className="font-title text-title-md text-light-on-surface">CareFind</span>
          <span className="font-label text-label-md text-light-on-surface-variant">Text Message</span>
        </div>
        <div className="w-10 shrink-0" aria-hidden="true" />
      </header>

      <main className="flex-1 px-page-margin py-gutter-lg flex flex-col gap-gutter-md bg-light-surface">
        {liveCase.thread.map((entry, i) => (
          <MessageBubble key={i} from={entry.from} text={entry.text} linkHref={detailHrefForText(entry.text)} />
        ))}
        {sending && (
          <div className="self-start max-w-[84%] rounded-xl rounded-bl-sm bg-light-surface-container border border-light-outline-variant px-gutter-lg py-gutter-md">
            <p className="font-body text-body-md text-light-on-surface-variant italic">Contacting the clinic...</p>
          </div>
        )}
        <div ref={bottomRef} />
      </main>

      <footer className="sticky bottom-0 z-10 bg-light-surface-container-lowest border-t border-light-outline-variant px-page-margin py-gutter-md flex flex-col gap-gutter-sm">
        {quickReplies(liveCase.status).length > 0 && (
          <div className="flex flex-wrap gap-gutter-sm">
            {(() => {
              const replies = quickReplies(liveCase.status);
              // A single required keyword IS the primary action for this screen - it gets
              // the one solid filled button, same rule as the booking form's submit
              // button. Two alternatives (1 vs 2, WIDER vs HELP) are equal-weight choices,
              // so neither should look more "correct" than the other.
              const variant = replies.length === 1 ? "primary" : "outline";
              return replies.map((kw) => (
                <Button key={kw} variant={variant} size="sm" disabled={sending} onClick={() => sendReply(kw)}>
                  {kw}
                </Button>
              ));
            })()}
          </div>
        )}
        <div className="flex items-center gap-gutter-sm">
          <input
            type="text"
            placeholder="Text Message"
            aria-label="Text Message"
            value={draft}
            disabled={sending}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") sendReply(draft);
            }}
            className="flex-1 min-h-[44px] px-gutter-lg py-gutter-sm rounded-full bg-light-surface border border-light-outline-variant text-light-on-surface placeholder:text-light-on-surface-variant font-body text-body-md focus:border-light-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
          />
          <Button variant="icon" aria-label="Send" disabled={sending} onClick={() => sendReply(draft)}>
            <span className="material-symbols-outlined text-[20px]">arrow_upward</span>
          </Button>
        </div>
        <p className="font-body text-body-md text-light-on-surface-variant text-center">
          Reply STOP to stop texts, CANCEL to end the request.
        </p>
      </footer>
    </div>
    </PhoneFrame>
  );
}
