"use client";

import { useRef, useState } from "react";
import { Alert, Badge, Button, ButtonLink, Card, ConfirmDialog, EmptyState, ErrorState, LoadingState, Pagination, SelectField } from "@/components/ui";
import { apiFetch } from "@/lib/api/client";
import { errorMessage } from "@/lib/api/error";
import type { Paginated } from "@/lib/api/types";
import { formatMoney } from "@/lib/format";
import { localTime } from "@/lib/flights/format";
import { canManageFlight, FLIGHT_STATUSES, managementRoutes, type AssignedAirline, type ManagedCabin, type ManagedFlight } from "@/lib/flights/management";
import { routes } from "@/lib/routes";
import { CabinForm, FlightForm } from "./flight-forms";

export function FlightManagement({ initialAirline, initialData, initialError, page, status }: {
  initialAirline: AssignedAirline | null; initialData: Paginated<ManagedFlight> | null;
  initialError: string | null; page: number; status: string;
}) {
  const [airline, setAirline] = useState(initialAirline);
  const [data, setData] = useState(initialData);
  const [failure, setFailure] = useState(initialError);
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState<ManagedFlight | null>(null);
  const refreshLock = useRef(false);
  async function refresh() {
    if (refreshLock.current) return;
    refreshLock.current = true; setRefreshing(true);
    try {
      const owner = await apiFetch<AssignedAirline>("/airlines/mine");
      const next = await apiFetch<Paginated<ManagedFlight>>("/flights/mine", { query: { page, status } });
      setAirline(owner); setData(next); setFailure(null);
      setCreated((old) => old && old.airlineId === owner._id ? next.items.find((item) => item._id === old._id) ?? old : null);
    } catch (error) { setFailure(errorMessage(error)); }
    finally { refreshLock.current = false; setRefreshing(false); }
  }
  // Keep a successful response visible even when the following GET fails. Never repeat the write.
  async function saved(flight: ManagedFlight, message: string) {
    setNotice(message);
    setCreated((old) => old?._id === flight._id ? flight : old);
    setData((old) => old ? { ...old, items: old.items.map((item) => item._id === flight._id ? flight : item) } : old);
    await refresh();
  }
  const blocked = refreshing || !!failure;
  const owned = data?.items.filter((flight) => flight.airlineId === airline?._id) ?? [];
  return <div className="space-y-6">
    {airline?.status === "deactivated" && <Alert tone="warning" title="Airline deactivated">New flights cannot be created. Existing confirmed bookings remain valid. You can still manage your existing Scheduled flights; this airline is hidden from search and cannot be booked.</Alert>}
    {airline && airline.currency !== "EGP" && <Alert tone="warning">This airline has a legacy currency requiring review. Flight creation and cabin pricing are unavailable.</Alert>}
    {notice && <Alert tone="success">{notice}</Alert>}
    {failure && <ErrorState title={data ? "Could not refresh flights" : "Could not load flights"} message={data ? `${failure} Any successful save remains saved. Retry refresh before making more changes.` : failure} action={<Button loading={refreshing} onClick={() => void refresh()}>Retry loading flights</Button>} />}
    {refreshing && <LoadingState label="Refreshing your flights…" />}
    {airline && data && <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <form action={managementRoutes.flights} method="get" className="flex flex-wrap items-end gap-3" aria-label="Filter flights">
          <SelectField label="Flight status" name="status" defaultValue={status} options={[{ value: "", label: "All statuses" }, ...FLIGHT_STATUSES.map((value) => ({ value, label: value }))]} />
          <Button type="submit" variant="secondary">Apply filter</Button>
        </form>
        <div className="flex flex-wrap gap-2"><Button variant="secondary" loading={refreshing} onClick={() => void refresh()}>Refresh flights</Button><Button disabled={blocked || airline.status !== "active" || airline.currency !== "EGP" || !!created} onClick={() => setCreating(!creating)}>{creating ? "Hide creation form" : "New flight"}</Button></div>
      </div>
      {creating && !created && <Card title="1. Create flight" description="Save the schedule first, then add cabin classes to the saved flight.">
        <FlightForm airline={airline} disabled={blocked || airline.status !== "active" || airline.currency !== "EGP"} onClose={() => setCreating(false)} onSaved={async (flight) => {
          setCreated(flight); setCreating(false);
          setNotice(`Flight ${flight.flightNumber} created. Add cabins below; the flight will not be created again if a cabin save fails.`);
          await refresh();
        }} />
      </Card>}
      {created && <div className="space-y-3">
        <Alert title="2. Add cabins to your saved flight">Flight {created.flightNumber} is saved. Cabin requests use this flight only. If a cabin fails, correct it and retry that cabin.</Alert>
        <FlightCard flight={created} airline={airline} blocked={blocked} initiallyManage onSaved={saved} />
        <Button variant="secondary" disabled={blocked} onClick={() => { setCreated(null); setNotice(null); }}>Finish cabin setup</Button>
      </div>}
      {owned.filter((flight) => flight._id !== created?._id).map((flight) => <FlightCard key={flight._id} flight={flight} airline={airline} blocked={blocked} onSaved={saved} />)}
      {!owned.length && !created && <EmptyState title="No flights found" description={status ? "No flights match this status. Try another status." : "Create your first flight, then add its cabin classes."} action={page > 1 ? <ButtonLink href={managementRoutes.list(1, status)}>Return to first page</ButtonLink> : undefined} />}
      {!!owned.length && <Pagination meta={data.meta} basePath={managementRoutes.flights} query={{ status }} />}
    </>}
  </div>;
}

function FlightCard({ flight, airline, blocked, initiallyManage = false, onSaved }: {
  flight: ManagedFlight; airline: AssignedAirline; blocked: boolean; initiallyManage?: boolean;
  onSaved: (flight: ManagedFlight, message: string) => Promise<void>;
}) {
  const [details, setDetails] = useState(false), [editing, setEditing] = useState(false), [managing, setManaging] = useState(initiallyManage);
  const [cabinEdit, setCabinEdit] = useState<ManagedCabin | "new" | null>(null);
  const [confirm, setConfirm] = useState(false), [cancelling, setCancelling] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const cancelLock = useRef(false);
  const eligible = canManageFlight(flight, airline);
  const disabled = blocked || cancelling || !eligible;
  async function cancel() {
    if (cancelLock.current || disabled || !confirm) return;
    cancelLock.current = true; setCancelling(true); setFailure(null);
    try {
      // FLT-06 / GEN-03: only this explicit confirmation sends a cancellation request.
      const result = await apiFetch<ManagedFlight>(`/flights/${flight._id}/cancel`, { method: "POST", body: { confirmed: true } });
      setConfirm(false); setEditing(false); setCabinEdit(null);
      await onSaved({ ...flight, ...result }, `Flight ${flight.flightNumber} cancelled. The booking service processes affected bookings, full refunds, seat-hold releases and passenger notifications. Their completion is not reported by this response.`);
    } catch (error) { setFailure(`${errorMessage(error)} The request may already have reached the server. Refresh to check the flight status before retrying.`); }
    finally { cancelLock.current = false; setCancelling(false); }
  }
  return <Card title={<span className="break-all">{flight.flightNumber}</span>} description={`${flight.departureAirport} → ${flight.arrivalAirport}`} actions={<Badge tone={flight.status === "Cancelled" ? "danger" : flight.status === "Departed" ? "neutral" : "info"}>{flight.status}</Badge>}>
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 text-sm">
        <div><p className="font-medium">Departure · {flight.origin?.name ?? flight.departureAirport}</p><p>{localTime(flight.departureTime, flight.origin?.timeZone ?? null)}</p><p className="text-ink-500">{flight.origin?.timeZone ?? "Airport reference unavailable; UTC shown"}</p></div>
        <div><p className="font-medium">Arrival · {flight.destination?.name ?? flight.arrivalAirport}</p><p>{localTime(flight.arrivalTime, flight.destination?.timeZone ?? null)}</p><p className="text-ink-500">{flight.destination?.timeZone ?? "Airport reference unavailable; UTC shown"}</p></div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {flight.cabins.map((cabin) => <div key={cabin._id} className="rounded-lg border border-line p-3 text-sm">
          <p className="font-semibold">{cabin.cabinClass}</p><p>{formatMoney(cabin.price, flight.currency)}</p><p>{cabin.seatsRemaining ?? Math.max(0, cabin.seatCount - cabin.bookedSeats - cabin.heldSeats)} remaining / {cabin.seatCount} seats</p><p>{cabin.bookedSeats} booked · {cabin.heldSeats} held</p>
          {(details || managing) && <p>{cabin.freeBaggage} free bags · {cabin.maxBagWeightKg} kg per bag</p>}
          {managing && eligible && <Button size="sm" variant="secondary" disabled={disabled || airline.currency !== "EGP"} onClick={() => setCabinEdit(cabin)}>Edit {cabin.cabinClass}</Button>}
        </div>)}
      </div>
      {!flight.cabins.length && <p className="text-sm text-ink-500">No cabin classes configured.</p>}
      {details && <dl className="grid gap-2 text-sm"><div><dt className="font-medium">Flight ID</dt><dd className="break-all">{flight._id}</dd></div><div><dt className="font-medium">Departure date at origin</dt><dd>{flight.departureDate}</dd></div></dl>}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" aria-expanded={details} onClick={() => setDetails(!details)}>{details ? "Hide details" : "View details"}</Button>
        <ButtonLink size="sm" variant="secondary" href={routes.airlineFlightBookings(flight._id)}>View bookings</ButtonLink>
        {eligible && <><Button size="sm" variant="secondary" disabled={disabled} aria-expanded={editing} onClick={() => setEditing(!editing)}>{editing ? "Hide schedule form" : "Edit flight"}</Button><Button size="sm" variant="secondary" disabled={disabled} aria-expanded={managing} onClick={() => setManaging(!managing)}>{managing ? "Hide cabin management" : "Manage cabins"}</Button><Button size="sm" variant="danger" disabled={disabled} onClick={() => setConfirm(true)}>Cancel flight</Button></>}
      </div>
      {!eligible && <p className="text-sm text-ink-500">{flight.status} flights cannot be edited or cancelled.</p>}
      {failure && !confirm && <Alert tone="error">{failure}</Alert>}
      {editing && eligible && <FlightForm key={JSON.stringify([flight.departureTime, flight.arrivalTime, flight.departureAirport, flight.arrivalAirport])} airline={airline} flight={flight} disabled={disabled} onClose={() => setEditing(false)} onSaved={async (value) => { setEditing(false); await onSaved(value, `Schedule for ${flight.flightNumber} saved.`); }} />}
      {managing && eligible && <div className="space-y-4">
        {flight.cabins.length < 4 && !cabinEdit && <Button disabled={disabled || airline.currency !== "EGP"} onClick={() => setCabinEdit("new")}>Add cabin class</Button>}
        {cabinEdit && <CabinForm key={cabinEdit === "new" ? "new" : cabinEdit._id} flight={flight} cabin={cabinEdit === "new" ? undefined : cabinEdit} disabled={disabled || airline.currency !== "EGP"} onClose={() => setCabinEdit(null)} onSaved={async (cabin) => {
          setCabinEdit(null);
          const cabins = flight.cabins.some((item) => item._id === cabin._id) ? flight.cabins.map((item) => item._id === cabin._id ? cabin : item) : [...flight.cabins, cabin];
          await onSaved({ ...flight, cabins }, `${cabin.cabinClass} cabin saved for ${flight.flightNumber}.`);
        }} />}
      </div>}
      {confirm && <ConfirmDialog open title={`Cancel flight ${flight.flightNumber}?`} tone="danger" confirmLabel="Confirm cancellation" cancelLabel="Keep flight" loading={cancelling} confirmDisabled={disabled} onConfirm={() => void cancel()} onCancel={() => { if (!cancelLock.current) setConfirm(false); }} description="The flight will become Cancelled and leave search. Affected confirmed bookings will be cancelled with full refunds, pending seat holds will be released, and passengers will be notified. Processing is handled by the booking service and may continue after this request.">
        {failure && <Alert tone="error">{failure}</Alert>}
      </ConfirmDialog>}
    </div>
  </Card>;
}
