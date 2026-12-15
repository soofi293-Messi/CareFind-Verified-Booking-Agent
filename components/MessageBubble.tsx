// Ported from the Stitch prototype's sms-view bubble markup: CareFind's texts align left in
// a neutral card, the caregiver's replies align right in the solid primary color - the one
// bubble shape reused for every message instead of styling each one individually.
//
// linkHref: our text templates write a literal "[link]" where the real product would send
// a real URL (see lib/texts.ts) - when the caller knows where that link should currently
// point (the receipt/referral/offices page), this renders it as a real clickable "Details"
// link instead of the placeholder text.
export function MessageBubble({
  from,
  text,
  linkHref,
}: {
  from: "carefind" | "caregiver";
  text: string;
  linkHref?: string;
}) {
  // Every template in lib/texts.ts writes the literal phrase "Details: [link]" - splitting
  // on that whole phrase (not just "[link]") avoids rendering a redundant "Details: Details".
  const linkPhrase = "Details: [link]";
  const body =
    linkHref && text.includes(linkPhrase) ? (
      <>
        {text.split(linkPhrase)[0]}
        <a href={linkHref} className="underline font-bold text-light-primary">
          Details
        </a>
        {text.split(linkPhrase)[1]}
      </>
    ) : (
      text
    );

  if (from === "caregiver") {
    return (
      <div className="self-end max-w-[78%] rounded-xl rounded-br-sm bg-light-primary text-light-on-primary px-gutter-lg py-gutter-md">
        <p className="font-body text-body-md text-light-on-primary whitespace-pre-wrap">{body}</p>
      </div>
    );
  }
  return (
    <div className="self-start max-w-[84%] rounded-xl rounded-bl-sm bg-light-surface-container border border-light-outline-variant px-gutter-lg py-gutter-md">
      <p className="font-body text-body-md text-light-on-surface text-pretty whitespace-pre-wrap">{body}</p>
    </div>
  );
}
