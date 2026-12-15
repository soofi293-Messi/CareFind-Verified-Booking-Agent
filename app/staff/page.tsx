"use client";

import { useEffect, useRef, useState } from "react";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { PillRadioGroup } from "@/components/PillRadioGroup";
import { escalationIsUrgent, escalationLabel } from "@/lib/escalationDisplay";
import { useLiveCase } from "@/lib/useLiveCase";
import { text911Emergency } from "@/lib/texts";
import type { DirectoryUpdate, EscalationFlag, FactValue } from "@/lib/types";
import type { LiveCase } from "@/lib/liveCase";

type Tab = "needs-person" | "corrections";

function formatWhen(iso: string): string {
  return new Date(iso).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

function reqId(index: number): string {
  return `REQ-${String(index + 1).padStart(4, "0")}`;
}

// The caregiver's own words were folded into the escalation's `reason` string when it was
// created (see app/api/reply/route.ts's possible_emergency branch) rather than given their
// own field - extracted back out here for the emergency panel's "Her text" line.
function extractQuotedText(reason: string): string {
  const match = reason.match(/texted: "(.*)"$/);
  return match ? match[1] : reason;
}

function QueueRow({
  escalation,
  index,
  selected,
  resolved,
  patientLine,
  onSelect,
}: {
  escalation: EscalationFlag;
  index: number;
  selected: boolean;
  resolved: boolean;
  patientLine: string;
  onSelect: () => void;
}) {
  const urgent = escalationIsUrgent(escalation.kind);
  const borderClass = urgent
    ? "bg-light-error-container border-l-4 border-light-error"
    : selected
      ? "bg-light-surface-container-low border-l-4 border-light-primary"
      : "hover:bg-light-surface-container-low/60";
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`w-full text-left px-4 py-3.5 flex flex-col gap-1.5 transition-colors duration-state-change ease-state-change ${borderClass}`}
    >
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <Badge tone={urgent ? "error" : "neutral"}>
            {urgent && <span className="material-symbols-outlined text-[14px]">emergency</span>}
            <span>{escalationLabel(escalation.kind)}</span>
          </Badge>
          <span className="font-mono text-mono-sm text-light-on-surface-variant">{reqId(index)}</span>
        </div>
        {resolved ? <Badge tone="success">Resolved</Badge> : <Badge tone="warning">Open</Badge>}
      </div>
      <p className={`font-title text-title-md text-pretty ${urgent ? "text-on-error-container" : "text-light-on-surface"}`}>
        {escalation.reason}
      </p>
      <div className={`flex items-center justify-between gap-2 ${urgent ? "text-on-error-container" : "text-light-on-surface-variant"}`}>
        <span className="font-body text-body-md">{patientLine}</span>
        <span className="font-mono text-mono-sm tabular-nums whitespace-nowrap">{formatWhen(escalation.timestamp)}</span>
      </div>
    </button>
  );
}

function GenericDetailPanel({
  escalation,
  index,
  resolved,
  requestLine,
  officesCheckedLine,
  doctorName,
  onSubmitAnswers,
  onMarkResolved,
}: {
  escalation: EscalationFlag;
  index: number;
  resolved: boolean;
  requestLine: string;
  officesCheckedLine: string | null;
  doctorName: string;
  onSubmitAnswers: (answers: { plan: FactValue; newPatient: FactValue; referral: "needed" | "not_needed" | "unsure"; exactWords: string }) => void;
  onMarkResolved: (reason: string) => void;
}) {
  const [plan, setPlan] = useState<FactValue | null>(null);
  const [newPatient, setNewPatient] = useState<FactValue | null>(null);
  const [referral, setReferral] = useState<"needed" | "not_needed" | "unsure" | null>(null);
  const [exactWords, setExactWords] = useState("");
  const [reason, setReason] = useState<string | null>(null);

  const canSubmitAnswers = plan && newPatient && referral && exactWords.trim().length > 0;

  return (
    <section aria-label="Selected item details" className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-6 flex flex-col gap-5">
      <div className="flex items-start justify-between gap-4 pb-4 border-b border-light-outline-variant">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2 flex-wrap">
            <Badge tone="neutral">{escalationLabel(escalation.kind)}</Badge>
            <span className="font-mono text-mono-sm text-light-on-surface-variant">
              {reqId(index)} &middot; {formatWhen(escalation.timestamp)}
            </span>
          </div>
          <h2 className="font-headline text-headline-md text-light-on-surface">{escalation.reason}</h2>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3.5">
        <div className="flex flex-col gap-1">
          <span className="font-label text-label-md text-light-on-surface-variant uppercase tracking-wide">Request</span>
          <p className="font-body text-body-md text-light-on-surface text-pretty">{requestLine}</p>
        </div>

        {escalation.quote && (
          <div className="flex flex-col gap-1">
            <span className="font-label text-label-md text-light-on-surface-variant uppercase tracking-wide">What the office said</span>
            <p className="font-body text-body-md text-light-on-surface italic bg-light-surface-container-low border border-light-outline-variant rounded-md px-3.5 py-2.5">
              &quot;{escalation.quote}&quot;
            </p>
          </div>
        )}

        {officesCheckedLine && (
          <div className="flex flex-col gap-1">
            <span className="font-label text-label-md text-light-on-surface-variant uppercase tracking-wide">Offices already checked</span>
            <p className="font-body text-body-md text-light-on-surface-variant">{officesCheckedLine}</p>
          </div>
        )}

        <div className="flex items-start gap-2.5 px-3.5 py-3 rounded-md bg-light-surface-container border border-light-outline-variant">
          <span className="material-symbols-outlined text-[18px] text-light-primary shrink-0 mt-0.5">call</span>
          <div className="flex flex-col gap-0.5">
            <span className="font-label text-label-md text-light-on-surface-variant uppercase tracking-wide">Task</span>
            <p className="font-body text-body-md text-light-on-surface">
              Call {doctorName}&apos;s office and ask about the plan, new patients, and referral.
            </p>
          </div>
        </div>
      </div>

      {resolved ? (
        <p className="font-body text-body-lg text-light-primary pt-4 border-t border-light-outline-variant">This item is resolved.</p>
      ) : (
        <div className="pt-4 border-t border-light-outline-variant flex flex-col gap-4">
          <h3 className="font-title text-title-md text-light-on-surface">Record the clinic&apos;s answers</h3>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <PillRadioGroup
              label="Plan"
              value={plan}
              onChange={setPlan}
              options={[
                { value: "yes", label: "Yes" },
                { value: "no", label: "No" },
                { value: "unsure", label: "Unsure" },
              ]}
            />
            <PillRadioGroup
              label="New patients"
              value={newPatient}
              onChange={setNewPatient}
              options={[
                { value: "yes", label: "Yes" },
                { value: "no", label: "No" },
                { value: "unsure", label: "Unsure" },
              ]}
            />
            <PillRadioGroup
              label="Referral"
              value={referral}
              onChange={setReferral}
              options={[
                { value: "not_needed", label: "Not needed" },
                { value: "needed", label: "Needed" },
                { value: "unsure", label: "Unsure" },
              ]}
            />
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-lg text-light-on-surface">Clinic&apos;s exact words</span>
            <textarea
              rows={2}
              value={exactWords}
              onChange={(e) => setExactWords(e.target.value)}
              placeholder="Write down what the front desk said..."
              className="w-full px-gutter-lg py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline text-light-on-surface font-body text-body-md focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
            />
          </label>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <Button variant="outline" size="sm" type="button" onClick={() => {}}>
              <span className="material-symbols-outlined text-[18px] mr-1.5">call</span>
              Call clinic
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={!canSubmitAnswers}
              onClick={() => canSubmitAnswers && onSubmitAnswers({ plan: plan!, newPatient: newPatient!, referral: referral!, exactWords })}
            >
              Submit answers
            </Button>
          </div>

          <PillRadioGroup
            label="Reason"
            hint="Required if resolving without answers"
            value={reason}
            onChange={setReason}
            options={[
              { value: "Clinic closed", label: "Clinic closed" },
              { value: "Doctor retired", label: "Doctor retired" },
              { value: "Caregiver cancelled", label: "Caregiver cancelled" },
              { value: "Other", label: "Other" },
            ]}
          />
          <div>
            <Button variant="outline" size="sm" disabled={!reason} onClick={() => reason && onMarkResolved(reason)}>
              Mark resolved
            </Button>
          </div>

          <p className="font-body text-body-md text-light-on-surface-variant">
            Answers go through the same booking check. If all pass, we text the caregiver to confirm.
          </p>
        </div>
      )}
    </section>
  );
}

function EmergencyDetailPanel({
  escalation,
  index,
  resolved,
  requestLine,
  caregiverName,
  onLogOutcome,
}: {
  escalation: EscalationFlag;
  index: number;
  resolved: boolean;
  requestLine: string;
  caregiverName: string;
  onLogOutcome: (outcome: string) => void;
}) {
  const [outcome, setOutcome] = useState<string | null>(null);

  return (
    <section aria-label="Selected emergency details" className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-6 flex flex-col gap-5">
      <div className="flex items-start justify-between gap-4 pb-4 border-b border-light-outline-variant">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2 flex-wrap">
            <Badge tone="error">
              <span className="material-symbols-outlined text-[14px]">emergency</span>
              <span>Possible emergency</span>
            </Badge>
            <span className="font-mono text-mono-sm text-light-on-surface-variant">
              {reqId(index)} &middot; {formatWhen(escalation.timestamp)}
            </span>
          </div>
          <h2 className="font-headline text-headline-md text-light-on-surface">{caregiverName}</h2>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4">
        <div className="flex flex-col gap-1">
          <span className="font-label text-label-md text-light-on-surface-variant uppercase tracking-wide">Request</span>
          <p className="font-body text-body-md text-light-on-surface text-pretty">{requestLine}</p>
        </div>

        <div className="flex flex-col gap-1">
          <span className="font-label text-label-md text-light-on-surface-variant uppercase tracking-wide">Her text</span>
          <p className="font-body text-body-md text-light-on-error-container bg-light-error-container border-l-4 border-light-error rounded-r-md px-3.5 py-2.5 text-pretty">
            &quot;{extractQuotedText(escalation.reason)}&quot;
          </p>
        </div>

        <div className="flex flex-col gap-1">
          <span className="font-label text-label-md text-light-on-surface-variant uppercase tracking-wide">
            Sent automatically at {formatWhen(escalation.timestamp)}
          </span>
          <p className="font-body text-body-md text-light-on-surface bg-light-surface-container-low border border-light-outline-variant rounded-md px-3.5 py-2.5 text-pretty">
            &quot;{text911Emergency()}&quot;
          </p>
        </div>

        <div className="flex items-start gap-2.5 px-3.5 py-3 rounded-md bg-light-surface-container border border-light-outline-variant">
          <span className="material-symbols-outlined text-[18px] text-light-error shrink-0 mt-0.5">call</span>
          <div className="flex flex-col gap-0.5">
            <span className="font-label text-label-md text-light-on-surface-variant uppercase tracking-wide">Task</span>
            <p className="font-body text-body-md text-light-on-surface">
              Call {caregiverName} now to check they&apos;re getting help. Don&apos;t give medical advice.
            </p>
          </div>
        </div>
      </div>

      {resolved ? (
        <p className="font-body text-body-lg text-light-primary pt-4 border-t border-light-outline-variant">This item is resolved.</p>
      ) : (
        <div className="pt-4 border-t border-light-outline-variant flex flex-col gap-4">
          <PillRadioGroup
            label="Outcome"
            value={outcome}
            onChange={setOutcome}
            options={[
              { value: "Reached - getting help", label: "Reached - getting help" },
              { value: "Reached - not an emergency", label: "Reached - not an emergency" },
              { value: "No answer, left voicemail", label: "No answer, left voicemail" },
            ]}
          />
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <Button variant="danger-outline" size="sm" onClick={() => {}}>
              <span className="material-symbols-outlined text-[18px] mr-1.5">call</span>
              Call {caregiverName.split(" ")[0]}
            </Button>
            <Button variant="primary" size="sm" disabled={!outcome} onClick={() => outcome && onLogOutcome(outcome)}>
              Log outcome
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}

function CorrectionCard({
  update,
  index,
  doctorName,
  decision,
  onApprove,
  onReject,
}: {
  update: DirectoryUpdate;
  index: number;
  doctorName: string;
  decision?: { action: "approved" | "rejected"; editedValue?: string };
  onApprove: (index: number, editedValue?: string) => void;
  onReject: (index: number) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draftValue, setDraftValue] = useState(update.newValue);

  return (
    <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-4 flex flex-col gap-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-col">
          <span className="font-title text-title-md text-light-on-surface">{doctorName}</span>
          <span className="font-body text-body-md text-light-on-surface-variant">{update.fact}</span>
        </div>
        <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
          {new Date(update.timestamp).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-2 text-body-md">
        <div className="flex flex-col">
          <span className="font-label text-label-md text-light-on-surface-variant">Current value</span>
          <span className="font-body text-body-md text-light-on-surface-variant">{update.oldValue}</span>
        </div>
        <div className="flex flex-col">
          <span className="font-label text-label-md text-light-on-surface-variant">New value</span>
          {editing ? (
            <input
              value={draftValue}
              onChange={(e) => setDraftValue(e.target.value)}
              className="min-h-[36px] mt-1 px-gutter-md rounded-md border border-light-outline bg-light-surface-container-lowest text-light-on-surface font-body text-body-md focus:border-light-primary focus:outline-none"
            />
          ) : (
            <span className="font-label text-label-lg text-light-on-surface">{update.newValue}</span>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-1 bg-light-surface-container-low border border-light-outline-variant rounded-md px-3 py-2">
        <p className="font-body text-body-md text-light-on-surface italic text-pretty">&quot;{update.quote}&quot;</p>
      </div>

      {decision ? (
        <Badge tone={decision.action === "approved" ? "success" : "error"}>
          {decision.action === "approved" ? "Approved" : "Rejected"}
          {decision.editedValue ? ` - ${decision.editedValue}` : ""}
        </Badge>
      ) : (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {editing ? (
            <>
              <Button variant="primary" size="sm" onClick={() => onApprove(index, draftValue)}>
                Save &amp; approve
              </Button>
              <Button variant="outline" size="sm" onClick={() => setEditing(false)}>
                Cancel
              </Button>
            </>
          ) : (
            <>
              <Button variant="primary" size="sm" onClick={() => onApprove(index)}>
                Approve
              </Button>
              <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
                Edit
              </Button>
              <Button variant="danger-outline" size="sm" onClick={() => onReject(index)}>
                Reject
              </Button>
            </>
          )}
        </div>
      )}
    </article>
  );
}

export default function StaffQueuePage() {
  const liveCase = useLiveCase();
  const [tab, setTab] = useState<Tab>("needs-person");
  const [selected, setSelected] = useState<number | null>(null);
  // useLiveCase only fetches once on mount; staff actions need the page to reflect its own
  // writes immediately, so this local override takes over once any action has been taken.
  const [override, setOverride] = useState<LiveCase | null>(null);
  const detailRef = useRef<HTMLDivElement>(null);

  const escalationsForEffects = liveCase?.state.escalations ?? [];
  const resolutionsForEffects = (override ?? liveCase)?.escalationResolutions ?? {};

  // Auto-select the most urgent unresolved item on load, so the thing staff most need to
  // see (a possible emergency) is visible immediately, not hidden behind an extra click -
  // the Stitch mock could hardcode a selection; a real queue has to compute the same
  // default from whatever's actually open.
  useEffect(() => {
    if (selected !== null || escalationsForEffects.length === 0) return;
    const unresolved = escalationsForEffects.map((e, i) => ({ e, i })).filter(({ i }) => !resolutionsForEffects[i]);
    if (unresolved.length === 0) return;
    const urgent = unresolved.find(({ e }) => escalationIsUrgent(e.kind));
    setSelected((urgent ?? unresolved[0]).i);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveCase]);

  // Mobile: the detail panel renders below the list once the grid collapses to one column
  // (see the needs-person tab's grid-cols-1 lg:grid-cols-12 below) - without this, tapping
  // a row on a phone looks like nothing happened until you scroll past the rest of the
  // list yourself.
  useEffect(() => {
    if (selected !== null) detailRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [selected]);

  if (liveCase === undefined) {
    return <div className="min-h-screen flex items-center justify-center font-body text-body-lg">Loading...</div>;
  }
  if (!liveCase) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-gutter-md px-page-margin text-center">
        <p className="font-body text-body-lg text-light-on-surface-variant">No active case yet.</p>
        <a href="/" className="font-label text-label-lg text-light-primary hover:underline">
          Go to the booking form
        </a>
      </div>
    );
  }

  const current = override ?? liveCase;
  const escalations = liveCase.state.escalations;
  const corrections = liveCase.state.directoryUpdates;
  const openEscalations = escalations.filter((_, i) => !current.escalationResolutions[i]).length;
  const openCorrections = corrections.filter((_, i) => !current.correctionDecisions[i]).length;
  const patientLine = `${liveCase.form.patient.fullName} / ${liveCase.form.caregiverName}`;
  const requestLine = `${liveCase.form.patient.fullName}, ${liveCase.form.patient.planInsurer} ${liveCase.form.patient.planName} (${liveCase.form.patient.planType}), ZIP ${liveCase.form.patient.zip}, within ${liveCase.form.travelMiles} miles. Caregiver ${liveCase.form.caregiverName}, ${liveCase.form.caregiverPhone}.`;
  const officesCheckedLine =
    liveCase.officesChecked.length > 0 ? liveCase.officesChecked.map((o) => `${o.doctorName} (${o.result})`).join(", ") : null;

  async function postAndRefresh(url: string, body: object) {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await res.json();
    setOverride(data.case);
  }

  const selectedEscalation = selected !== null ? escalations[selected] : undefined;

  return (
    <div className="min-h-screen w-full flex flex-col bg-light-surface">
      <header className="bg-light-surface-container-lowest border-b border-light-outline-variant px-8 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-gutter-lg">
          <div className="flex items-center gap-gutter-md">
            <span className="w-9 h-9 rounded-md bg-light-primary text-light-on-primary inline-flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[20px]">fact_check</span>
            </span>
            <div className="flex flex-col">
              <span className="font-title text-title-md text-light-on-surface">CareFind</span>
              <span className="font-label text-label-md text-light-on-surface-variant">Staff review queue</span>
            </div>
          </div>
          <a href="/case" className="font-label text-label-md text-light-primary hover:underline">
            Back to messages
          </a>
        </div>
      </header>

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-8 py-8 flex flex-col gap-6">
        <h1 className="font-display text-display-lg text-light-on-surface">Review queue</h1>

        <div role="tablist" className="flex items-center gap-6 border-b border-light-outline-variant">
          <button
            type="button"
            onClick={() => setTab("needs-person")}
            className={`pb-3 px-1 border-b-2 font-label text-label-lg inline-flex items-center gap-2 ${
              tab === "needs-person" ? "border-light-primary text-light-on-surface" : "border-transparent text-light-on-surface-variant"
            }`}
          >
            <span>Needs a person</span>
            <span className="px-2 py-0.5 rounded-full bg-light-error-container text-light-on-error-container font-mono text-mono-sm tabular-nums">
              {openEscalations}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setTab("corrections")}
            className={`pb-3 px-1 border-b-2 font-label text-label-lg inline-flex items-center gap-2 ${
              tab === "corrections" ? "border-light-primary text-light-on-surface" : "border-transparent text-light-on-surface-variant"
            }`}
          >
            <span>Corrections</span>
            <span className="px-2 py-0.5 rounded-full bg-light-surface-container text-light-on-surface-variant font-mono text-mono-sm tabular-nums">
              {openCorrections}
            </span>
          </button>
        </div>

        {tab === "needs-person" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5 flex flex-col gap-2">
              {escalations.length === 0 && <p className="font-body text-body-lg text-light-on-surface-variant">Nothing needs a person right now.</p>}
              <section aria-label="Items needing a person" className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-hidden divide-y divide-light-outline-variant">
                {/* Urgent (possible-emergency) rows always sort first, regardless of when
                    they were created - missing one is "the worst failure in the product"
                    per text-flows.md, so it can't depend on array order. `index` stays the
                    ORIGINAL index into state.escalations (what resolutions are keyed by),
                    only the render order changes. Array.prototype.sort is stable, so ties
                    keep their original relative order. */}
                {escalations
                  .map((escalation, i) => ({ escalation, i }))
                  .sort((a, b) => Number(escalationIsUrgent(b.escalation.kind)) - Number(escalationIsUrgent(a.escalation.kind)))
                  .map(({ escalation, i }) => (
                    <QueueRow
                      key={i}
                      escalation={escalation}
                      index={i}
                      selected={selected === i}
                      resolved={Boolean(current.escalationResolutions[i])}
                      patientLine={patientLine}
                      onSelect={() => setSelected(i)}
                    />
                  ))}
              </section>
            </div>

            <div className="lg:col-span-7" ref={detailRef}>
              {selectedEscalation ? (
                escalationIsUrgent(selectedEscalation.kind) ? (
                  <EmergencyDetailPanel
                    escalation={selectedEscalation}
                    index={selected!}
                    resolved={Boolean(current.escalationResolutions[selected!])}
                    requestLine={requestLine}
                    caregiverName={liveCase.form.caregiverName}
                    onLogOutcome={(outcome) => postAndRefresh("/api/staff-action", { type: "escalation_outcome", index: selected, outcome })}
                  />
                ) : (
                  <GenericDetailPanel
                    escalation={selectedEscalation}
                    index={selected!}
                    resolved={Boolean(current.escalationResolutions[selected!])}
                    requestLine={requestLine}
                    officesCheckedLine={officesCheckedLine}
                    doctorName={current.doctorName}
                    onSubmitAnswers={(answers) => postAndRefresh("/api/staff-answer", { index: selected, ...answers })}
                    onMarkResolved={(reason) => postAndRefresh("/api/staff-action", { type: "escalation_resolve", index: selected, reason })}
                  />
                )
              ) : (
                <p className="font-body text-body-lg text-light-on-surface-variant px-2">Select an item on the left to see its details.</p>
              )}
            </div>
          </div>
        )}

        {tab === "corrections" && (
          <div className="flex flex-col gap-4">
            <div className="inline-flex items-center gap-gutter-sm self-start px-gutter-lg py-gutter-sm rounded-md bg-light-surface-container-low border border-light-outline-variant">
              <span className="material-symbols-outlined text-[18px] text-light-primary shrink-0">info</span>
              <p className="font-body text-body-md text-light-on-surface">Provider data changes only after a person approves.</p>
            </div>
            {corrections.length === 0 && <p className="font-body text-body-lg text-light-on-surface-variant">No provider data corrections right now.</p>}
            {corrections.map((update, i) => (
              <CorrectionCard
                key={i}
                update={update}
                index={i}
                doctorName={current.doctorName}
                decision={current.correctionDecisions[i]}
                onApprove={(index, editedValue) => postAndRefresh("/api/staff-action", { type: "correction", index, action: "approved", editedValue })}
                onReject={(index) => postAndRefresh("/api/staff-action", { type: "correction", index, action: "rejected" })}
              />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
