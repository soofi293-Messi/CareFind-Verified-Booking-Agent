import { Badge } from "@/components/Badge";

// Ported from the Stitch prototype's receipt/referral "What the office told us" rows -
// one label, one status badge, and the clinic's own quote underneath in italics. Reused by
// the receipt page, the referral page, and (in spirit) the staff queue's escalation detail.
export function FactRow({
  label,
  tone,
  icon,
  badgeLabel,
  quote,
  last = false,
}: {
  label: string;
  tone: "success" | "warning" | "error" | "neutral";
  icon: string;
  badgeLabel: string;
  quote?: string;
  last?: boolean;
}) {
  return (
    <div className={`flex flex-col gap-gutter-xs ${last ? "" : "pb-gutter-md border-b border-light-outline-variant"}`}>
      <div className="flex items-center justify-between gap-gutter-sm">
        <span className="font-label text-label-lg text-light-on-surface">{label}</span>
        <Badge tone={tone}>
          <span className="material-symbols-outlined text-[16px]">{icon}</span>
          <span>{badgeLabel}</span>
        </Badge>
      </div>
      {quote && (
        <p className="font-body text-body-md text-light-on-surface-variant italic text-pretty">&quot;{quote}&quot;</p>
      )}
    </div>
  );
}
