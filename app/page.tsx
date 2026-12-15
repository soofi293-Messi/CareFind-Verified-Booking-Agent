"use client";

import { useState } from "react";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { ChoiceButton } from "@/components/ChoiceButton";
import { TextField } from "@/components/TextField";
import { DEMO_PRESETS } from "@/lib/demoScripts";

const DISTANCES = [10, 20, 30];

export default function BookingFormPage() {
  const [bookingFor, setBookingFor] = useState<"self" | "other">("other");
  const [relationship, setRelationship] = useState("Father");
  const [hasDoctorInMind, setHasDoctorInMind] = useState(true);
  const [doctorName, setDoctorName] = useState("Dr. A");
  const [findAnother, setFindAnother] = useState(true);

  const [fullName, setFullName] = useState("Ramesh Patel");
  // Native date input - always gives YYYY-MM-DD regardless of the browser's display
  // locale, which is what lib/dateUtils.ts's formatHumanDate expects. A plain text field
  // with a "MM/DD/YYYY" placeholder let someone type US-style text that isn't actually
  // ISO format, which silently broke every live booking contact (see DECISIONS.md).
  const [dob, setDob] = useState("1953-04-12");
  const [planInsurer, setPlanInsurer] = useState("Aetna");
  const [planName, setPlanName] = useState("Medicare Advantage HMO");
  const [planType, setPlanType] = useState("HMO");
  const [memberId, setMemberId] = useState("W123456789");
  const [patientPhone, setPatientPhone] = useState("(734) 555-0192");
  const [zip, setZip] = useState("48104");
  const [travelMiles, setTravelMiles] = useState(20);

  const [caregiverName, setCaregiverName] = useState("Priya Patel");
  const [caregiverPhone, setCaregiverPhone] = useState("(734) 555-0148");
  const [contactPreference, setContactPreference] = useState<"patient" | "caregiver">("caregiver");

  const [permissionChecked, setPermissionChecked] = useState(true);
  const [demoPresetId, setDemoPresetId] = useState(DEMO_PRESETS[0].id);

  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const patientLabel = bookingFor === "self" ? "About you" : "About your dad";
  const possessive = bookingFor === "self" ? "your" : "his";
  const pronounCap = bookingFor === "self" ? "You" : "He";

  // When booking for yourself, there's only one person - the "About you" caregiver card is
  // hidden (see below), so its fields never get filled in or seen. Submitting its stale
  // defaults instead of your own name/phone from the patient section is exactly the bug
  // Soofi caught live (every text said "Priya" even when booking as the patient).
  const textingName = bookingFor === "self" ? fullName : caregiverName;
  const textingPhone = bookingFor === "self" ? patientPhone : caregiverPhone;

  async function handleSubmit() {
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/submit-booking", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingFor,
          caregiverName: textingName,
          caregiverPhone: textingPhone,
          patient: {
            fullName,
            dob,
            phone: patientPhone,
            memberId,
            planInsurer,
            planName,
            planType,
            zip,
          },
          travelMiles,
          doctorName: hasDoctorInMind ? doctorName : undefined,
          findAnotherIfCantSee: findAnother,
          contactPreference,
          demoPresetId,
        }),
      });
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
      setSubmitted(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  }

  if (submitted) {
    return (
      <div className="min-h-screen w-full max-w-md mx-auto flex flex-col bg-light-surface px-page-margin py-section">
        <Card tone="neutral" className="bg-success-container">
          <div className="flex items-center gap-gutter-md">
            <span className="material-symbols-outlined text-[24px] text-on-success-container">check_circle</span>
            <h2 className="font-title text-title-md text-on-success-container">Request received</h2>
          </div>
          <p className="font-body text-body-lg text-on-success-container text-pretty">
            Thanks, {textingName.split(" ")[0] || "there"}. We&apos;ll text you at {textingPhone}. You can close
            this page.
          </p>
        </Card>
        <a
          href="/case"
          className="mt-gutter-lg font-label text-label-lg text-light-primary hover:underline text-center"
        >
          Open your text messages &rarr;
        </a>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full max-w-md mx-auto flex flex-col bg-light-surface">
      <header className="sticky top-0 z-10 bg-light-surface border-b border-light-outline-variant px-page-margin py-gutter-md flex flex-col">
        <span className="font-label text-label-md text-light-on-surface-variant">CareFind &middot; Cardiology</span>
        <span className="font-title text-title-md text-light-on-surface">Request an appointment</span>
      </header>

      <main className="flex-1 px-page-margin py-section flex flex-col gap-section">
        <section className="flex flex-col gap-gutter-sm">
          <h1 className="font-display text-display-lg-mobile text-light-on-surface text-balance">
            Book a cardiologist
          </h1>
          <p className="font-body text-body-lg text-light-on-surface-variant text-pretty">
            Fill this out once and close the page. We&apos;ll only text you when you need to act or with the
            result.
          </p>
        </section>

        <Card>
          <div className="flex flex-col gap-gutter-sm">
            <span className="font-title text-title-md text-light-on-surface text-pretty">
              Are you the patient, or booking for someone else?
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
              <ChoiceButton selected={bookingFor === "self"} onClick={() => setBookingFor("self")}>
                I&apos;m the patient
              </ChoiceButton>
              <ChoiceButton selected={bookingFor === "other"} onClick={() => setBookingFor("other")}>
                Booking for someone else
              </ChoiceButton>
            </div>
          </div>

          {bookingFor === "other" && (
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-lg text-light-on-surface">Relationship</span>
              <select
                value={relationship}
                onChange={(e) => setRelationship(e.target.value)}
                className="w-full min-h-[48px] px-gutter-lg py-gutter-md rounded-md bg-light-surface-container-lowest border border-light-outline text-light-on-surface font-body text-body-lg focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
              >
                {["Father", "Mother", "Spouse", "Partner", "Child", "Other"].map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </label>
          )}
        </Card>

        <Card>
          <div className="flex flex-col gap-gutter-sm">
            <span className="font-title text-title-md text-light-on-surface">Do you have a cardiologist in mind?</span>
            <div className="grid grid-cols-2 gap-gutter-sm">
              <ChoiceButton selected={hasDoctorInMind} onClick={() => setHasDoctorInMind(true)}>
                Yes
              </ChoiceButton>
              <ChoiceButton selected={!hasDoctorInMind} onClick={() => setHasDoctorInMind(false)}>
                No, find one for me
              </ChoiceButton>
            </div>
          </div>

          {hasDoctorInMind && (
            <div className="flex flex-col gap-gutter-md">
              <TextField
                label="Cardiologist's name"
                placeholder="Doctor's name"
                value={doctorName}
                onChange={(e) => setDoctorName(e.target.value)}
              />
              <label className="flex items-start gap-gutter-md cursor-pointer">
                <input
                  type="checkbox"
                  checked={findAnother}
                  onChange={(e) => setFindAnother(e.target.checked)}
                  className="mt-1 w-5 h-5 rounded-sm border-light-outline text-light-primary focus:ring-light-primary"
                />
                <span className="font-body text-body-md text-light-on-surface text-pretty">
                  If {doctorName || "this doctor"} can&apos;t see {bookingFor === "self" ? "you" : "him"}, find
                  another cardiologist for me.
                </span>
              </label>
            </div>
          )}
        </Card>

        <Card>
          <h2 className="font-title text-title-md text-light-on-surface">{patientLabel}</h2>
          <TextField label="Full name" required value={fullName} onChange={(e) => setFullName(e.target.value)} />
          <TextField
            label="Date of birth"
            type="date"
            required
            value={dob}
            onChange={(e) => setDob(e.target.value)}
          />
          <TextField
            label="Insurance company"
            placeholder="e.g. Aetna"
            required
            value={planInsurer}
            onChange={(e) => setPlanInsurer(e.target.value)}
          />
          <TextField
            label="Exact plan name"
            placeholder="e.g. Medicare Advantage HMO"
            hint="Clinics check this exact name."
            required
            value={planName}
            onChange={(e) => setPlanName(e.target.value)}
          />
          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-lg text-light-on-surface">Plan type</span>
            <select
              value={planType}
              onChange={(e) => setPlanType(e.target.value)}
              className="w-full min-h-[48px] px-gutter-lg py-gutter-md rounded-md bg-light-surface-container-lowest border border-light-outline text-light-on-surface font-body text-body-lg focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
            >
              {["HMO", "PPO", "EPO", "POS", "Other"].map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </label>
          <TextField
            label="Member ID"
            placeholder="From insurance card"
            required
            value={memberId}
            onChange={(e) => setMemberId(e.target.value)}
          />
          <TextField
            label={`${pronounCap === "You" ? "Your" : "His"} phone number`}
            icon="call"
            type="tel"
            required
            value={patientPhone}
            onChange={(e) => setPatientPhone(e.target.value)}
          />
          <TextField
            label="ZIP code"
            placeholder="5-digit ZIP"
            required
            value={zip}
            onChange={(e) => setZip(e.target.value)}
          />
          <div className="flex flex-col gap-gutter-sm">
            <span className="font-label text-label-lg text-light-on-surface">
              How far can {possessive === "your" ? "you" : "he"} travel?
            </span>
            <div className="grid grid-cols-3 gap-gutter-sm">
              {DISTANCES.map((d) => (
                <ChoiceButton key={d} selected={travelMiles === d} onClick={() => setTravelMiles(d)}>
                  {d} miles
                </ChoiceButton>
              ))}
            </div>
          </div>
        </Card>

        {bookingFor === "other" && (
          <Card>
            <h2 className="font-title text-title-md text-light-on-surface">About you</h2>
            <TextField
              label="Your name"
              required
              value={caregiverName}
              onChange={(e) => setCaregiverName(e.target.value)}
            />
            <TextField
              label="Your phone for texts"
              icon="smartphone"
              type="tel"
              required
              value={caregiverPhone}
              onChange={(e) => setCaregiverPhone(e.target.value)}
            />
            <div className="flex flex-col gap-gutter-sm">
              <span className="font-label text-label-lg text-light-on-surface">
                Who should the clinic contact for reminders?
              </span>
              <div className="grid grid-cols-2 gap-gutter-sm">
                <ChoiceButton selected={contactPreference === "patient"} onClick={() => setContactPreference("patient")}>
                  Him
                </ChoiceButton>
                <ChoiceButton selected={contactPreference === "caregiver"} onClick={() => setContactPreference("caregiver")}>
                  Me
                </ChoiceButton>
              </div>
            </div>
          </Card>
        )}

        <Card>
          <label className="flex items-start gap-gutter-md cursor-pointer">
            <input
              type="checkbox"
              checked={permissionChecked}
              onChange={(e) => setPermissionChecked(e.target.checked)}
              required
              className="mt-1 w-5 h-5 rounded-sm border-light-outline text-light-primary focus:ring-light-primary"
            />
            <span className="font-body text-body-md text-light-on-surface text-pretty">
              I&apos;m allowed to book appointments for {bookingFor === "self" ? "myself" : "him"}.
            </span>
          </label>
          <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
            While we check availability, we only share {possessive} plan details and that{" "}
            {possessive === "your" ? "you're" : "he's"} a new patient &ndash; not {possessive} name. We&apos;ll ask
            you before sharing {possessive} name, date of birth, insurance details and reminder phone number to
            book.
          </p>
        </Card>

        <Card tone="warning">
          <h2 className="font-title text-title-md text-on-warning-container">Prototype control - not part of the real form</h2>
          <p className="font-body text-body-md text-on-warning-container text-pretty">
            Everything is simulated: there&apos;s no real clinic, so this demo needs to know how the simulated
            clinic should respond. Pick one below.
          </p>
          <select
            value={demoPresetId}
            onChange={(e) => setDemoPresetId(e.target.value)}
            className="w-full min-h-[48px] px-gutter-lg py-gutter-md rounded-md bg-light-surface-container-lowest border border-light-outline text-light-on-surface font-body text-body-lg focus:outline-none"
          >
            {DEMO_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </Card>

        {error && <p className="font-body text-body-md text-light-error">{error}</p>}

        <Button variant="primary" className="w-full" disabled={submitting} onClick={handleSubmit}>
          {submitting ? "Checking..." : "Check and book"}
        </Button>
      </main>
    </div>
  );
}
