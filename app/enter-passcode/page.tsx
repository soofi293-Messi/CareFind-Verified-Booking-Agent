"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";

function EnterPasscodeForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get("next") || "/";
  const [passcode, setPasscode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit() {
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passcode }),
      });
      if (!res.ok) {
        setError("That's not right - try again.");
        return;
      }
      router.push(next);
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-light-surface px-page-margin">
      <Card className="w-full max-w-sm">
        <h1 className="font-title text-title-md text-light-on-surface">CareFind - private preview</h1>
        <p className="font-body text-body-md text-light-on-surface-variant">
          This prototype runs real AI calls - enter the passcode you were given to continue.
        </p>
        <input
          type="password"
          value={passcode}
          onChange={(e) => setPasscode(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") handleSubmit();
          }}
          placeholder="Passcode"
          className="w-full min-h-[48px] px-gutter-lg py-gutter-md rounded-md bg-light-surface-container-lowest border border-light-outline text-light-on-surface font-body text-body-lg focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
        />
        {error && <p className="font-body text-body-md text-light-error">{error}</p>}
        <Button variant="primary" className="w-full" disabled={submitting || !passcode} onClick={handleSubmit}>
          {submitting ? "Checking..." : "Continue"}
        </Button>
      </Card>
    </div>
  );
}

export default function EnterPasscodePage() {
  return (
    <Suspense>
      <EnterPasscodeForm />
    </Suspense>
  );
}
