"use client";

import { useState } from "react";
import { Alert, Button, Card, TextField } from "@/components/ui";
import { baggageValues, cancellationValues, tierDrafts, type ManagedAirline, type TierDraft } from "@/lib/airline-moderator";
import { SaveFeedback, useAirlineSave } from "./use-airline-save";

interface Props { initial: ManagedAirline; onSaved: (airline: ManagedAirline) => void }

export function BaggageForm({ initial, currency, onSaved }: Props & { currency: string }) {
  const [price, setPrice] = useState(String(initial.policy?.extraBagPrice ?? ""));
  const [count, setCount] = useState(String(initial.policy?.maxExtraBags ?? ""));
  const [configured, setConfigured] = useState(initial.policy?.extraBagPrice != null);
  const state = useAirlineSave(initial._id, "Extra baggage policy", (airline) => {
    setPrice(String(airline.policy?.extraBagPrice ?? ""));
    setCount(String(airline.policy?.maxExtraBags ?? ""));
    setConfigured(airline.policy?.extraBagPrice != null);
    onSaved(airline);
  });
  return <div id="baggage-policy" className="min-w-0 scroll-mt-6">
    <Card title="Extra baggage policy" description="Set paid extra bags per passenger, separately from cabin free baggage.">
      <form aria-label="Extra baggage policy" noValidate className="space-y-4" onSubmit={(e) => {
        e.preventDefault();
        if (currency !== "EGP") return;
        const values = baggageValues(price, count);
        void state.save(`/airlines/${initial._id}/baggage-policy`, "PUT", values.body, values.errors);
      }}>
        {!configured && <Alert>Extra baggage price is not configured.</Alert>}
        <fieldset disabled={state.locked || currency !== "EGP"} className="min-w-0 space-y-4">
          <TextField label="Price per extra bag (EGP)" type="number" step="any" required value={price} onChange={(e) => setPrice(e.target.value)} error={state.errors.extraBagPrice} />
          <TextField label="Maximum extra bags per passenger" type="number" min={0} step={1} required value={count} onChange={(e) => setCount(e.target.value)} error={state.errors.maxExtraBags} hint="Zero means no extra bags are allowed." />
        </fieldset>
        <p className="text-sm text-ink-500">Each extra bag uses the applicable cabin&apos;s maximum weight. Free baggage count and maximum bag weight are managed per cabin.</p>
        <SaveFeedback state={state} />
        <Button type="submit" loading={state.pending} disabled={state.locked || currency !== "EGP"}>Save baggage policy</Button>
      </form>
    </Card>
  </div>;
}

export function CancellationForm({ initial, policyExists, onSaved }: Props & { policyExists: boolean }) {
  const [rows, setRows] = useState<TierDraft[]>(() => tierDrafts(initial.policy));
  const state = useAirlineSave(initial._id, "Cancellation policy", (airline) => {
    setRows(tierDrafts(airline.policy));
    onSaved(airline);
  });
  function edit(index: number, field: keyof TierDraft, value: string) {
    setRows((all) => all.map((row, i) => i === index ? { ...row, [field]: value } : row));
  }
  return <div id="cancellation-policy" className="min-w-0 scroll-mt-6">
    <Card title="Cancellation policy" description="Saved tiers are ordered from the highest day threshold to the lowest.">
      <form aria-label="Cancellation policy" noValidate className="space-y-4" onSubmit={(e) => {
        e.preventDefault();
        const values = cancellationValues(rows);
        void state.save(`/airlines/${initial._id}/cancellation-policy`, "PUT", values.body, values.errors);
      }}>
        {!policyExists && <Alert>Cancellation policy is not configured. No default tiers have been added.</Alert>}
        {rows.length === 0 && <p className="text-sm text-ink-500">{policyExists ? "No cancellation tiers are stored." : "No tiers added."} Saving an empty list configures a 0% refund for every cancellation.</p>}
        <fieldset disabled={state.locked} className="min-w-0 space-y-4">
          {rows.map((row, index) => <fieldset key={index} className="min-w-0 space-y-3 rounded-lg border border-line p-3">
            <legend className="px-1 text-sm font-medium">Tier {index + 1}</legend>
            <TextField label="Days before departure" type="number" min={0} step={1} required value={row.daysBefore} onChange={(e) => edit(index, "daysBefore", e.target.value)} error={state.errors[`tiers.${index}.daysBefore`]} />
            <TextField label="Refund percentage (%)" type="number" min={0} max={100} step="any" required value={row.refundPercentage} onChange={(e) => edit(index, "refundPercentage", e.target.value)} error={state.errors[`tiers.${index}.refundPercentage`]} />
            <Button type="button" variant="ghost" size="sm" aria-label={`Remove tier ${index + 1}`} onClick={() => setRows((all) => all.filter((_, i) => i !== index))}>Remove tier</Button>
          </fieldset>)}
          <Button type="button" variant="secondary" onClick={() => setRows((all) => [...all, { daysBefore: "", refundPercentage: "" }])}>Add tier</Button>
        </fieldset>
        <p className="text-sm text-ink-500">The applicable tier has the highest days-before threshold that does not exceed the days remaining before departure. If no tier applies, the refund is 0%.</p>
        <SaveFeedback state={state} />
        <Button type="submit" loading={state.pending} disabled={state.locked}>Save cancellation policy</Button>
      </form>
    </Card>
  </div>;
}
