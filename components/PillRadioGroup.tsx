// Ported from the Stitch prototype's radio-pill pattern (peer-checked CSS) in the staff
// queue's "Record the clinic's answers" form - reimplemented as plain controlled React
// state instead of the sr-only+peer CSS trick, since that's simpler once there's a real
// onChange handler driving it rather than a static mock.
export function PillRadioGroup<T extends string>({
  label,
  hint,
  options,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  options: { value: T; label: string }[];
  value: T | null;
  onChange: (value: T) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="font-label text-label-lg text-light-on-surface mb-1">
        {label}
        {hint && <span className="font-body text-body-md text-light-on-surface-variant font-normal"> &ndash; {hint}</span>}
      </legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map((opt) => (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={`inline-flex items-center px-3 py-1.5 rounded-md border font-label text-label-md transition-colors duration-state-change ease-state-change ${
              value === opt.value
                ? "bg-light-primary text-light-on-primary border-light-primary"
                : "bg-light-surface-container-lowest text-light-on-surface border-light-outline-variant hover:bg-light-surface-container-low"
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
