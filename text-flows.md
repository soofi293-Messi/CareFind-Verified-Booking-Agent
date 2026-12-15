# Verified Booking – Text Message Flows v1

Dec 13, 2026 · @Mohammed Soofi

## Purpose and the texting rule

Priya fills in one form on the website, closes the page, and everything after that happens by text message. She comes back to the website only to open a link from a text.

**Texting rule (decided Dec 13).** CareFind texts Priya only to:

1. Confirm we got the request.
2. Ask her to act.
3. Give the final result.

No progress updates in between. The one exception is the 2-business-day promise (Flow 5b).

**Assumptions, not facts:**

- "Expect a text within 2 business days" is a target. We have no data yet on how long the agent takes.
- Her dad's plan is an HMO.
- All message wording is placeholder wording for the prototype.

## Flow 0: on the website

There are two ways in, and both lead to one form.

- **From a doctor's profile:** she clicks "Book with verification," and the form opens with that doctor already filled in.
- **From a general search:** the form asks "Do you have a cardiologist in mind?"
  - *Yes:* she picks the doctor.
  - *No, find one for me:* the agent chooses which doctors to check.

**Form fields.** Everything needed to book is collected up front, so Priya never has to send personal details by text:

- **Who it's for:** "Are you the patient, or booking for someone?" (Decided Dec 13). If she is the patient, the texts say "you" and "your appointment" instead of "your dad" and "his".
- **About her dad:** full name, date of birth, his exact plan and member ID, his phone number, his ZIP and how far he can travel.
- **About Priya:** her name and her phone for texts.
- **Clinic contact for reminders:** him or Priya.
- **Two checkboxes:** "I'm allowed to book appointments for him" (only when booking for someone else) and the consent. The button reads "Check and book".

While checking, an office gets only the plan name and "new patient" (Decided Dec 13; member ID moved here Dec 14, since a member ID identifies one specific enrollee and could let an office find his identity on its own even before Priya's YES). His name, date of birth, member ID and phone are stored, and an office sees them only after Priya replies YES.

**If she picked a doctor**, a checkbox appears under the name, checked by default:

> ☑ If Dr. A can't see him, find another cardiologist for me.

**After she submits (on the website):**

> Thanks, Priya. We'll text you at (734) 555-0148. You can close this page.

**Text 1 (right away, the receipt):**

> CareFind: Hi Priya, we got your request for your dad. We're contacting cardiology offices near 48104 to check that they take his exact plan and accept new patients. Expect a text from us within 2 business days. We'll only text you when you need to act or with the result. Reply STOP to stop texts.

**Keywords she can reply with at any time (Decided Dec 13):** **CANCEL** ends the request, and she gets one confirmation text. **STOP** stops the texts and also ends the search, since we can no longer reach her. If she cancels after a booking, for now she calls the clinic (number on the receipt) (Open).

## Flows 1, 2 and 4: booked

Priya sees the same messages in all three flows. Problems with earlier doctors go only to the staff review queue (screen 4).

- **Flow 1:** the first doctor works.
- **Flow 2:** the first doctor drops out (wrong plan, or not taking new patients), and the agent moves to the next one.
- **Flow 4:** a clinic is unsure or won't talk to the AI. The agent moves to the next doctor while a person follows up.

**Text 2 (action needed):**

> Good news: Dr. B's office confirmed they take his plan and accept new patients. Earliest opening: Tue Dec 15, 10:30 am. To book, we need to share his name, date of birth, insurance details and reminder phone number with the office. Reply YES to book.

If she picked Dr. A and left the box checked, Text 2 starts with: *"Dr. A's office doesn't take his plan, so we checked other cardiologists. Good news: Dr. B's office confirmed…"*

If she unchecked the box and Dr. A can't see him, she gets the final result instead:

> CareFind: Dr. A's office can't see him because \[reason\]. Reply FIND if you'd like us to look for another cardiologist.

**Priya:** YES

After her YES, the agent contacts Dr. B's office again, this time with his details, to book.

**If the time was taken in between:**

> CareFind: That time was just taken. Dr. B's next opening: Thu Dec 17, 2:00 pm. Reply YES to book.

Her YES repeats this step. No reply means Flow 6 applies (one reminder, then pause). If Dr. B has no openings left, the agent moves to the next doctor, as in Flow 2.

**Text 3 (final result):**

> Booked: Dr. B, Tue Dec 15, 10:30 am. Confirmed by the clinic today. Details: \[link\]

The link opens the receipt page (3A), with the clinic's own words and the "not an insurance check" note.

**Why the YES step matters:** the form promises we'll ask before sharing his name, date of birth, insurance details and reminder phone number. We never book without her YES, and the code gate enforces it (Decided Dec 13).

## Flow 3: referral needed

When a clinic says it needs a referral, the agent asks one follow-up: *"Is that required by his plan, or is it your office's policy?"* It saves the answer, with the clinic's exact words, in a new field: **referral reason = plan / clinic policy / unsure.** Unsure is treated as plan, the safer side.

**3a. The plan requires it** (Priya's HMO case). Another doctor wouldn't help, because any in-network cardiologist would need the same referral.

> Dr. B's office takes his plan and accepts new patients. His plan needs a referral from his family doctor before any cardiologist can see him. Please ask his family doctor to send one to Dr. B's office. Reply DONE once it's sent, and we'll finish booking. Details: \[link\]

The link opens the referral page (3B): the clinic's words, plus Dr. B's fax and phone number for the family doctor's office.

1. **Priya:** DONE
2. Text 2 (reply YES to share his name, date of birth, insurance details and reminder phone number, confirm the referral arrived, and book).
3. **Priya:** YES
4. The agent contacts Dr. B's office with his details: it confirms the referral arrived first, then books. The office needs his name to look up the referral, so this can't happen before she's agreed to share his details - that's why the referral check and the booking share one contact, after her YES, instead of a separate check before it. If the referral hasn't arrived yet, nothing is booked; a person follows up with the clinic and Priya is told (Revised Dec 14).
5. Text 3 (Booked).

**3b. Only this clinic requires it** (for example, a PPO patient).

> Dr. B's office takes his plan and accepts new patients. Their office asks for a referral from his family doctor first. They told us his plan doesn't require one. Reply 1 to get the referral and keep Dr. B, or 2 and we'll find a cardiologist who doesn't need one. Details: \[link\]

- **Reply 1:** same as 3a from DONE onwards.
- **Reply 2:** the agent searches again. Her next text is the result (Flows 1, 2, 4 or 5).

**3c. The clinic books before the referral arrives.** Booking is allowed. Text 3 adds: "Referral needed before the visit: please ask his family doctor to send it."

**Note:** "HMO plans usually require specialist referrals" is general knowledge, not checked for his specific plan. Don't state it as fact in the pitch.

## Flow 5: no doctor works out

Both cases also show up in the staff queue (screen 4), so a person can pick them up.

**5a. The agent runs out of doctors** within her travel distance (action needed, since only she can widen the distance):

> CareFind: Update on your dad's request. None of the cardiologists within \[her travel distance\] of 48104 could confirm they take his plan and accept new patients. Reply WIDER and we'll search further out, or reply HELP and someone from our team will call you. Details: \[link\]

The link opens a new page, "Offices we checked": each office and what it said.

**5b. The 2 business days run out** with no answer, for example because clinics didn't pick up. This is the duty that comes with our time promise:

> CareFind: We're still working on your dad's request. Some offices haven't answered yet, so a member of our team is now following up directly. We'll text you by \[date\].

## Flow 6: no reply

Every action-needed text gets one reminder, then a pause. We never book without her YES, and we never claim a slot is held.

**Step 1: one reminder** (next business morning):

> CareFind: Reminder: Dr. B's office has an opening Tue Dec 15, 10:30 am for your dad. Openings can fill up. Reply YES to book.

**Step 2: pause** (still no reply after 2 business days):

> CareFind: We've paused your dad's request since we didn't hear back. Reply YES anytime, and we'll check Dr. B's latest openings.

The same reminder-then-pause pattern applies to DONE, 1 or 2, WIDER and FIND. Only the wording changes.

## Flow 7: free-text replies

When Priya replies with anything other than a keyword, the AI sorts the reply into one of three types.

**1. A different time** ("Can it be Thursday instead?"). The agent handles it: it asks the clinic for another opening, then sends a new YES text.

**2. Any other question** (coverage, directions, a complaint). A person handles it:

> CareFind: Thanks. A member of our team will reply within 1 business day.

**3. Possible emergency** (symptoms, "urgent," "can't breathe"). Sent right away, and a person is alerted:

> CareFind: If this is a medical emergency, call 911 now. We can only help with booking appointments. A member of our team has been alerted.

**When unsure, pick the safer type.** Unsure between 1 and 2 goes to a person. Any hint of symptoms goes to type 3.

**Why type 3 matters:** these are heart patients, and a worried caregiver may text symptoms to the last number that texted her. Missing that is the worst failure in the product, so it becomes a red-flag eval case.

## What this changes

**Screens** (to rework in Stitch next):

| Screen | Change |
| --- | --- |
| 1 Booking form | Keep. Add "Are you the patient, or booking for someone?" (still to add in Stitch), "Do you have a cardiologist in mind?", the find-another checkbox, the "Check and book" button, and the close-page confirmation. |
| Text message thread | New. Replaces 2 (status timeline), 3C and 3D. |
| 3A Receipt | Keep. Opened from the Booked text. |
| 3B Referral page | Keep. Reword for 3a (reply DONE) and 3b (choose 1 or 2); add Dr. B's fax and phone. |
| Offices we checked | New, small. Opened from the 5a text. |
| 4 Staff review queue | Keep. Two tabs. "Needs a person": Flow 4 follow-ups, 5a/5b handoffs, Flow 7 type 2 and 3 replies; answers a person records go through the same booking gate; resolving without answers needs a reason; emergency rows: call the caregiver, no medical advice (night coverage Open). "Corrections": provider data changes only after a person approves. |

**Build:**

- New field: referral reason (plan / clinic policy / unsure).
- Reply keywords: YES, DONE, 1, 2, WIDER, FIND, HELP, CANCEL, STOP. Her recorded YES is a code-gate condition.
- A step that sorts free-text replies into the three Flow 7 types.

**Evals:** a separate reply-sorter test set: 4 possible emergencies, 2 requests for another time, 3 other questions (Decided Dec 13). The 20 clinic-agent cases stay as they are.

**PRD updates** (made and accepted Dec 13):

- The texting rule replaces "updates only on state changes."
- The 2-business-day reply target (an assumption).
- Two ways in, the find-another checkbox, the booking details collected on the form, and the referral reason field.
- The referral flow: get the referral, reply DONE, then YES when the plan requires it; reply 1 (keep this doctor, get the referral) or 2 (find another) when it's only clinic policy.
- Flows 6 and 7.

  Also: her YES as a code-gate condition, CANCEL and STOP, no time windows on the form, "Are you the patient?" kept, and the reply-sorter test set.
