"use client";

import { useEffect, useState } from "react";
import type { ReactNode } from "react";

// Decorative phone-mockup frame for presenting the caregiver-facing screens (booking form,
// text thread, receipt/referral/offices pages) on a desktop browser - purely cosmetic, pure
// CSS, no image assets. Hidden below the sm breakpoint: on an actual phone, the device
// already IS the phone, so wrapping its own content in another phone graphic would just be
// wrong (and wouldn't fit). Not used on the staff queue, which is built for desktop width.
//
// Sized from the viewport (width-driven, height capped), not fixed pixels - a short browser
// window shrinks the frame to fit instead of forcing the page itself to scroll. The bezel
// is a fixed pixel value, not a percentage - percentage padding is always calculated from an
// element's WIDTH in CSS, so on a tall, narrow shape it renders unevenly thick instead of
// the thin, uniform border a real phone has.

function StatusBar() {
  const [time, setTime] = useState("");

  useEffect(() => {
    const update = () => setTime(new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }));
    update();
    const id = setInterval(update, 10_000);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="shrink-0 flex items-center justify-between px-6 pt-2.5 pb-1 bg-light-surface text-light-on-surface">
      <span className="font-label text-[15px] font-bold tabular-nums">{time}</span>
      <div className="flex items-center gap-1">
        <span className="material-symbols-outlined text-[16px]">signal_cellular_alt</span>
        <span className="material-symbols-outlined text-[16px]">wifi</span>
        <span className="material-symbols-outlined text-[16px]">battery_full</span>
      </div>
    </div>
  );
}

export function PhoneFrame({ children }: { children: ReactNode }) {
  return (
    <>
      <div className="hidden sm:flex h-screen w-full items-center justify-center bg-light-surface-container-low p-6 overflow-hidden">
        <div
          className="relative bg-neutral-900 rounded-[48px] shadow-2xl shrink-0"
          style={{ width: "min(390px, 92vw)", aspectRatio: "9 / 19.5", maxHeight: "92vh", padding: "10px" }}
        >
          {/* Camera dot */}
          <div className="absolute top-[14px] left-1/2 -translate-x-1/2 w-[10px] h-[10px] rounded-full bg-black ring-1 ring-neutral-700 z-10" />
          {/* Chromium doesn't clip a scrollbar track to its own element's border-radius, so
              the scroll container below has NO radius of its own - this outer wrapper holds
              the rounded shape and clips (overflow-hidden, no scrolling here) everything
              rendered inside it, including the inner scrollbar, to that rounded shape. */}
          <div className="w-full h-full rounded-[38px] overflow-hidden bg-light-surface flex flex-col">
            <StatusBar />
            <div className="flex-1 overflow-y-auto overflow-x-hidden">{children}</div>
          </div>
        </div>
      </div>
      <div className="sm:hidden">{children}</div>
    </>
  );
}
