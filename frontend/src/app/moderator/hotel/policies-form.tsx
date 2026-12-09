"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Card, TextField, useToast } from "@/components/ui";
import { apiFetch } from "@/lib/api/client";
import { errorMessage } from "@/lib/api/error";
import type { HotelPolicy } from "@/lib/hotel-bookings";

interface TierRow {
  daysBefore: string;
  refundPercentage: string;
}

/** HTL-09 check-in/out times and HTL-10 cancellation tiers (unique days-before thresholds). */
export function PoliciesForm({ hotelId, policy }: { hotelId: string; policy: HotelPolicy | null }) {
  const router = useRouter();
  const toast = useToast();
  const [checkInTime, setCheckIn] = useState(policy?.checkInTime ?? "14:00");
  const [checkOutTime, setCheckOut] = useState(policy?.checkOutTime ?? "12:00");
  const [tiers, setTiers] = useState<TierRow[]>(
    (policy?.cancellationTiers ?? []).map((t) => ({ daysBefore: String(t.daysBefore), refundPercentage: String(t.refundPercentage) })),
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const setTier = (i: number, patch: Partial<TierRow>) => setTiers((all) => all.map((t, j) => (j === i ? { ...t, ...patch } : t)));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const cancellationTiers = tiers.map((t) => ({ daysBefore: Number(t.daysBefore), refundPercentage: Number(t.refundPercentage) }));
    if (new Set(cancellationTiers.map((t) => t.daysBefore)).size !== cancellationTiers.length) {
      setError("Each tier needs a different number of days.");
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await apiFetch(`/hotels/${hotelId}/policies`, { method: "PUT", body: { checkInTime, checkOutTime, cancellationTiers } });
      toast.success("Policies saved.");
      router.refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="p-5">
      <form onSubmit={(e) => void save(e)} className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Check-in time" type="time" value={checkInTime} onChange={(e) => setCheckIn(e.target.value)} required />
          <TextField label="Check-out time" type="time" value={checkOutTime} onChange={(e) => setCheckOut(e.target.value)} required />
        </div>
        <fieldset className="space-y-3">
          <legend className="text-sm font-semibold text-ink-900">Cancellation refunds</legend>
          <p className="text-sm text-ink-700">
            Guests who cancel at least this many days before check-in get this share back. Without a matching tier there is no refund.
          </p>
          {tiers.map((t, i) => (
            <div key={i} className="flex flex-wrap items-end gap-3">
              <TextField
                label="Days before check-in"
                type="number"
                min={0}
                step={1}
                value={t.daysBefore}
                onChange={(e) => setTier(i, { daysBefore: e.target.value })}
                required
              />
              <TextField
                label="Refund %"
                type="number"
                min={0}
                max={100}
                value={t.refundPercentage}
                onChange={(e) => setTier(i, { refundPercentage: e.target.value })}
                required
              />
              <Button type="button" variant="ghost" size="sm" onClick={() => setTiers((all) => all.filter((_, j) => j !== i))}>
                Remove
              </Button>
            </div>
          ))}
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={tiers.length >= 20}
            onClick={() => setTiers((all) => [...all, { daysBefore: "", refundPercentage: "" }])}
          >
            Add tier
          </Button>
          {error && <p className="text-sm text-danger-700" role="alert">{error}</p>}
        </fieldset>
        <Button type="submit" loading={saving}>
          Save policies
        </Button>
      </form>
    </Card>
  );
}
