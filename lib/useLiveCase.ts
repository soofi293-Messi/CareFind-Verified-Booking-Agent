import { useEffect, useState } from "react";
import type { LiveCase } from "./liveCase";

// Shared by every screen that just needs to read the current case (the thread, receipt,
// referral, and offices-checked pages) - one fetch-on-mount hook instead of four copies.
export function useLiveCase(): LiveCase | null | undefined {
  const [liveCase, setLiveCase] = useState<LiveCase | null | undefined>(undefined);

  useEffect(() => {
    fetch("/api/case")
      .then((res) => res.json())
      .then((data) => setLiveCase(data.case));
  }, []);

  return liveCase;
}
