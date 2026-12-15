// Ported from the Stitch prototype's who-btn/doc-btn/reminder-btn/dist-btn pattern - one
// reusable toggle-button look for every "pick one of two or three options" control on the
// booking form, instead of four near-identical one-off button groups.
export function ChoiceButton({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  const base =
    "min-h-[48px] px-gutter-lg py-gutter-md rounded-md font-label text-label-lg transition-colors duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary";
  const look = selected
    ? "border-2 border-light-primary bg-light-surface-variant text-light-primary"
    : "border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low";
  return (
    <button type="button" onClick={onClick} className={`${base} ${look}`}>
      {children}
    </button>
  );
}
