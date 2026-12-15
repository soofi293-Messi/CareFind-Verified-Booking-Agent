import type { InputHTMLAttributes } from "react";

// Ported from the Stitch prototype's input-field-text component - one text input look
// reused across every field on the booking form, so focus rings, borders and spacing
// never drift field to field.
export function TextField({
  label,
  hint,
  icon,
  className = "",
  ...rest
}: {
  label: string;
  hint?: string;
  icon?: string;
} & InputHTMLAttributes<HTMLInputElement>) {
  const inputBase =
    "w-full min-h-[48px] py-gutter-md rounded-md bg-light-surface-container-lowest border border-light-outline text-light-on-surface placeholder:text-light-on-surface-variant font-body text-body-lg focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none";
  return (
    <label className="flex flex-col gap-1.5">
      <span className="font-label text-label-lg text-light-on-surface">{label}</span>
      {icon ? (
        <div className="relative flex items-center">
          <span className="material-symbols-outlined text-[20px] text-light-on-surface-variant absolute left-3.5 pointer-events-none">
            {icon}
          </span>
          <input className={`${inputBase} pl-11 pr-gutter-lg ${className}`} {...rest} />
        </div>
      ) : (
        <input className={`${inputBase} px-gutter-lg ${className}`} {...rest} />
      )}
      {hint && <span className="font-body text-body-md text-light-on-surface-variant">{hint}</span>}
    </label>
  );
}
