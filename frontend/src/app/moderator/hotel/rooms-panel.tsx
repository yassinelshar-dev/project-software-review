"use client";

import { useCallback, useEffect, useState } from "react";
import { Alert, Badge, Button, Card, EmptyState, LoadingState, SelectField, TextField, useConfirm, useToast } from "@/components/ui";
import { apiFetch } from "@/lib/api/client";
import { ApiError, errorMessage } from "@/lib/api/error";
import { formatDate, formatMoney } from "@/lib/format";
import { type CalendarRange, type CalendarRoom, addDays } from "@/lib/hotel-moderator";

const rangeTone: Record<CalendarRange["status"], "success" | "info" | "neutral"> = {
  Available: "success",
  Booked: "info",
  Blocked: "neutral",
};

/**
 * HTL-03..HTL-08: rooms with their beds, occupancy and price, and each room's
 * bookable / booked / blocked dates in a chosen window.
 */
export function RoomsPanel({ hotelId, currency }: { hotelId: string; currency: string }) {
  const [from, setFrom] = useState(() => new Date().toISOString().slice(0, 10));
  const [to, setTo] = useState(() => addDays(new Date().toISOString().slice(0, 10), 30));
  const [rooms, setRooms] = useState<CalendarRoom[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Bumped after every change so the calendar is read again.
  const [version, setVersion] = useState(0);
  const reload = useCallback(async () => setVersion((v) => v + 1), []);

  useEffect(() => {
    let current = true;
    apiFetch<CalendarRoom[]>(`/hotels/${hotelId}/availability`, { query: { startDate: from, endDate: to } }).then(
      (data) => {
        if (!current) return;
        setRooms(data);
        setLoadError(null);
      },
      (e: unknown) => current && setLoadError(errorMessage(e)),
    );
    return () => {
      current = false;
    };
  }, [hotelId, from, to, version]);

  return (
    <div className="space-y-5">
      <AddRoom hotelId={hotelId} onDone={reload} />
      <Card className="p-4">
        <div className="flex flex-wrap items-end gap-3">
          <TextField label="Show dates from" type="date" value={from} onChange={(e) => e.target.value && setFrom(e.target.value)} />
          <TextField label="to" type="date" value={to} min={addDays(from, 1)} onChange={(e) => e.target.value && setTo(e.target.value)} />
        </div>
      </Card>
      {loadError ? (
        <Alert tone="error">{loadError}</Alert>
      ) : !rooms ? (
        <LoadingState />
      ) : rooms.length === 0 ? (
        <EmptyState title="No rooms yet" description="Add your first room above." />
      ) : (
        <ul className="space-y-4">
          {rooms.map((room) => (
            <li key={room.roomId}>
              <RoomCard hotelId={hotelId} currency={currency} room={room} onDone={reload} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

interface RoomFields {
  roomNumber: string;
  type: string;
  beds: string;
  maxOccupancy: string;
  pricePerNight: string;
}

function toBody(f: RoomFields) {
  return {
    roomNumber: f.roomNumber.trim(),
    type: f.type.trim(),
    beds: Number(f.beds),
    maxOccupancy: Number(f.maxOccupancy),
    pricePerNight: Number(f.pricePerNight),
  };
}

function RoomFieldsInputs({ f, set, errors }: { f: RoomFields; set: (p: Partial<RoomFields>) => void; errors: Record<string, string> }) {
  return (
    <div className="grid gap-3 sm:grid-cols-5">
      <TextField label="Room number" value={f.roomNumber} maxLength={50} onChange={(e) => set({ roomNumber: e.target.value })} error={errors.roomNumber} required />
      <TextField label="Type" placeholder="Double" value={f.type} maxLength={50} onChange={(e) => set({ type: e.target.value })} error={errors.type} required />
      <TextField label="Beds" type="number" min={1} max={20} value={f.beds} onChange={(e) => set({ beds: e.target.value })} error={errors.beds} required />
      <TextField
        label="Max guests"
        type="number"
        min={1}
        max={50}
        value={f.maxOccupancy}
        onChange={(e) => set({ maxOccupancy: e.target.value })}
        error={errors.maxOccupancy}
        required
      />
      <TextField
        label="Price per night"
        type="number"
        min={0.01}
        step="0.01"
        value={f.pricePerNight}
        onChange={(e) => set({ pricePerNight: e.target.value })}
        error={errors.pricePerNight}
        required
      />
    </div>
  );
}

const EMPTY: RoomFields = { roomNumber: "", type: "", beds: "1", maxOccupancy: "2", pricePerNight: "" };

/** HTL-03: add a room. */
function AddRoom({ hotelId, onDone }: { hotelId: string; onDone: () => Promise<void> }) {
  const toast = useToast();
  const [f, setF] = useState<RoomFields>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setErrors({});
    try {
      await apiFetch(`/hotels/${hotelId}/rooms`, { method: "POST", body: toBody(f) });
      toast.success(`Room ${f.roomNumber.trim()} added.`);
      setF(EMPTY);
      await onDone();
    } catch (err) {
      if (err instanceof ApiError) setErrors(err.fieldErrors);
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="p-4">
      <form onSubmit={(e) => void add(e)} className="space-y-3">
        <h2 className="text-base font-semibold text-ink-900">Add a room</h2>
        <RoomFieldsInputs f={f} set={(p) => setF((o) => ({ ...o, ...p }))} errors={errors} />
        <Button type="submit" size="sm" loading={saving}>
          Add room
        </Button>
      </form>
    </Card>
  );
}

type DateAction = "add" | "block" | "unblock" | "remove";

/** One room: edit details (HTL-05), deactivate or delete (HTL-06), and manage its dates (HTL-04..HTL-06, HTL-08). */
function RoomCard({ hotelId, currency, room, onDone }: { hotelId: string; currency: string; room: CalendarRoom; onDone: () => Promise<void> }) {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [editing, setEditing] = useState(false);
  const [f, setF] = useState<RoomFields>({
    roomNumber: room.roomNumber,
    type: room.type,
    beds: String(room.beds),
    maxOccupancy: String(room.maxOccupancy),
    pricePerNight: String(room.pricePerNight),
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [action, setAction] = useState<DateAction>("add");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const base = `/hotels/${hotelId}/rooms/${room.roomId}`;
  const active = room.status === "active";

  async function run(key: string, fn: () => Promise<unknown>, success: string) {
    setBusy(key);
    try {
      await fn();
      toast.success(success);
      await onDone();
      return true;
    } catch (err) {
      if (err instanceof ApiError) setErrors(err.fieldErrors);
      toast.error(errorMessage(err));
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function saveEdit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    if (await run("edit", () => apiFetch(base, { method: "PATCH", body: toBody(f) }), "Room updated.")) setEditing(false);
  }

  async function toggleStatus() {
    const ok = await confirm({
      title: active ? `Deactivate room ${room.roomNumber}?` : `Reactivate room ${room.roomNumber}?`,
      description: active ? "Guests can no longer book it. Rooms with upcoming reservations can't be deactivated." : "Guests can book it again.",
      confirmLabel: active ? "Deactivate" : "Reactivate",
      tone: active ? "danger" : "primary",
    });
    if (ok)
      await run(
        "status",
        () => apiFetch(base, { method: "PATCH", body: { status: active ? "deactivated" : "active" } }),
        active ? "Room deactivated." : "Room reactivated.",
      );
  }

  async function remove() {
    const ok = await confirm({
      title: `Delete room ${room.roomNumber}?`,
      description: "This can't be undone. A room that has ever been reserved can only be deactivated.",
      confirmLabel: "Delete room",
      tone: "danger",
    });
    if (ok) await run("delete", () => apiFetch(base, { method: "DELETE" }), "Room deleted.");
  }

  async function changeDates(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    const dates = { startDate: start, endDate: end };
    const done = await run(
      "dates",
      () =>
        action === "add"
          ? apiFetch(`${base}/availability`, { method: "POST", body: dates })
          : apiFetch(`${base}/availability`, { method: "PATCH", body: { action, ...dates } }),
      { add: "Bookable dates added.", block: "Dates blocked.", unblock: "Dates unblocked.", remove: "Bookable dates removed." }[action],
    );
    if (done) {
      setStart("");
      setEnd("");
    }
  }

  return (
    <Card className="p-4">
      {dialog}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h3 className="text-base font-semibold text-ink-900">
            Room {room.roomNumber} · {room.type}
          </h3>
          <p className="text-sm text-ink-700">
            {room.beds} bed{room.beds === 1 ? "" : "s"} · up to {room.maxOccupancy} guest{room.maxOccupancy === 1 ? "" : "s"} ·{" "}
            {formatMoney(room.pricePerNight, currency)} / night
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={active ? "success" : "neutral"}>{active ? "Active" : "Deactivated"}</Badge>
          <Button variant="secondary" size="sm" onClick={() => setEditing((v) => !v)}>
            {editing ? "Close" : "Edit"}
          </Button>
          <Button variant="secondary" size="sm" loading={busy === "status"} onClick={() => void toggleStatus()}>
            {active ? "Deactivate" : "Reactivate"}
          </Button>
          <Button variant="danger" size="sm" loading={busy === "delete"} onClick={() => void remove()}>
            Delete
          </Button>
        </div>
      </div>

      {editing && (
        <form onSubmit={(e) => void saveEdit(e)} className="mt-4 space-y-3 border-t border-line pt-4">
          <RoomFieldsInputs f={f} set={(p) => setF((o) => ({ ...o, ...p }))} errors={errors} />
          <Button type="submit" size="sm" loading={busy === "edit"}>
            Save room
          </Button>
        </form>
      )}

      <div className="mt-4 border-t border-line pt-4">
        <h4 className="text-sm font-semibold text-ink-900">Dates in this window</h4>
        {room.ranges.length === 0 ? (
          <p className="mt-1 text-sm text-ink-500">No bookable dates in this window.</p>
        ) : (
          <ul className="mt-2 space-y-1 text-sm">
            {room.ranges.map((r, i) => (
              <li key={i} className="flex flex-wrap items-center gap-2">
                <Badge tone={rangeTone[r.status]}>{r.status}</Badge>
                <span className="text-ink-800">
                  {/* endDate is exclusive: the last night is the day before. */}
                  {formatDate(r.startDate)} – {formatDate(r.endDate)}
                </span>
                {r.reference && <span className="text-xs text-ink-500">Ref. {r.reference}</span>}
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={(e) => void changeDates(e)} className="mt-3 flex flex-wrap items-end gap-3">
          <SelectField
            label="Change dates"
            value={action}
            onChange={(e) => setAction(e.target.value as DateAction)}
            options={[
              { value: "add", label: "Add bookable dates" },
              { value: "block", label: "Block dates" },
              { value: "unblock", label: "Unblock dates" },
              { value: "remove", label: "Remove bookable dates" },
            ]}
          />
          <TextField label="From" type="date" value={start} onChange={(e) => setStart(e.target.value)} error={errors.startDate} required />
          <TextField
            label="Until (check-out day)"
            type="date"
            value={end}
            min={start ? addDays(start, 1) : undefined}
            onChange={(e) => setEnd(e.target.value)}
            error={errors.endDate}
            required
          />
          <Button type="submit" size="sm" loading={busy === "dates"}>
            Apply
          </Button>
        </form>
      </div>
    </Card>
  );
}
