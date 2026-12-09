"use client";

import { useState } from "react";
import { Alert, Badge, Container, PageHeader } from "@/components/ui";
import type { ManagedAirline } from "@/lib/airline-moderator";
import { ProfileForm } from "./profile-form";
import { BaggageForm, CancellationForm } from "./policy-forms";

export function AirlineManagement({ initial }: { initial: ManagedAirline }) {
  const [airline, setAirline] = useState(initial);
  return (
    <Container className="space-y-6 py-8">
      <PageHeader title="My airline" description="Manage your assigned airline profile and policies. Save each section separately." />
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <Badge tone={airline.status === "active" ? "success" : "warning"}>Provider status: {airline.status}</Badge>
        <span>Platform currency: <strong>EGP</strong></span>
        {airline.currency !== "EGP" && <span>Stored airline currency: <strong>{airline.currency}</strong></span>}
      </div>
      {/* ACC-15: provider status is separate from account status; existing mutations permit these edits. */}
      {airline.status === "deactivated" && <Alert tone="warning">This airline is deactivated. Its listings are hidden from search and cannot be booked. Existing Confirmed bookings remain valid. You can still edit its profile and policies; only an administrator can reactivate it.</Alert>}
      {/* PAY-04: display stored currency honestly; baggage writes require the existing EGP contract. */}
      {airline.currency !== "EGP" && <Alert tone="warning">The platform uses EGP. This airline has a different stored currency and needs administrator review before baggage prices can be saved.</Alert>}
      {airline.policy === null && <Alert>No airline policies are configured. Nothing is created until you save a policy.</Alert>}
      <nav aria-label="Airline management sections" className="flex flex-wrap gap-4 text-sm text-brand-700 underline">
        <a href="#airline-profile">Profile and logo</a>
        <a href="#baggage-policy">Extra baggage</a>
        <a href="#cancellation-policy">Cancellation tiers</a>
      </nav>
      {/* Stable component identities preserve other sections' drafts after a successful read. */}
      <ProfileForm initial={initial} onSaved={setAirline} />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <BaggageForm initial={initial} currency={airline.currency} onSaved={setAirline} />
        <CancellationForm initial={initial} policyExists={airline.policy !== null} onSaved={setAirline} />
      </div>
    </Container>
  );
}
