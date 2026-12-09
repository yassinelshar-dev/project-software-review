/** HTL-15 / GEN-02: validate public URL state; backend validation remains authoritative. */
export function parseStay(params: Record<string, string | string[] | undefined>, today = new Date().toISOString().slice(0, 10)) {
  const errors: Record<string, string> = {};
  const read = (key: string, fallback = "") => {
    const value = params[key];
    if (Array.isArray(value)) errors[key] = "Use this parameter only once.";
    return (Array.isArray(value) ? value[0] : value)?.trim() ?? fallback;
  };
  const checkInDate = read("checkInDate"), checkOutDate = read("checkOutDate");
  const integer = (key: string) => {
    const raw = read(key, "1");
    const value = Number(raw);
    if (!/^\d+$/.test(raw) || !Number.isSafeInteger(value) || value < 1 || !Number.isSafeInteger((value - 1) * 10)) errors[key] ??= "Enter a positive whole number within the supported range.";
    return value;
  };
  const rooms = integer("rooms"), page = integer("page"), roomPage = integer("roomPage");
  const hasDates = Boolean(checkInDate || checkOutDate);
  const date = (value: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const parsed = new Date(`${value}T00:00:00Z`);
    return Number.isFinite(+parsed) && parsed.toISOString().slice(0, 10) === value;
  };
  if (hasDates) {
    if (!date(checkInDate)) errors.checkInDate ??= "Enter a valid check-in date.";
    else if (checkInDate < today) errors.checkInDate ??= "Check-in cannot be before today (UTC).";
    if (!date(checkOutDate)) errors.checkOutDate ??= "Enter a valid check-out date.";
    else if (date(checkInDate) && checkOutDate <= checkInDate) errors.checkOutDate ??= "Check-out must be after check-in.";
  }
  return { checkInDate, checkOutDate, rooms, page, roomPage, errors, hasDates,
    validStay: hasDates && !["checkInDate", "checkOutDate", "rooms"].some((key) => errors[key]),
    query: { checkInDate, checkOutDate, rooms: Number.isSafeInteger(rooms) && rooms > 0 ? rooms : 1 },
  };
}
