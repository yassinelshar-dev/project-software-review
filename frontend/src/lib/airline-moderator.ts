/** PR 5 GET /airlines/mine contract; provider identity is resolved by the server. */
export interface CancellationTier {
  daysBefore: number;
  refundPercentage: number;
}

export interface AirlinePolicy {
  airlineId: string;
  extraBagPrice: number | null;
  maxExtraBags: number;
  cancellationTiers: CancellationTier[];
}

export interface ManagedAirline {
  _id: string;
  name: string;
  code: string;
  logoUrl: string | null;
  currency: string;
  status: string;
  policy: AirlinePolicy | null;
}

export type FieldErrors = Record<string, string>;
export interface TierDraft { daysBefore: string; refundPercentage: string }

// FLT-01 / GEN-02: match the DTO/schema; there is no airline-code regex or length limit.
export function profileChanges(airline: ManagedAirline, name: string, code: string, logoAssetId?: string) {
  const errors: FieldErrors = {};
  const cleanedName = name.trim();
  const cleanedCode = code.trim().toUpperCase();
  if (!cleanedName) errors.name = "Enter an airline name.";
  else if (cleanedName.length > 100) errors.name = "Use at most 100 characters.";
  if (!cleanedCode) errors.code = "Enter an airline code.";
  const body = {
    ...(cleanedName !== airline.name ? { name: cleanedName } : {}),
    ...(cleanedCode !== airline.code ? { code: cleanedCode } : {}),
    ...(logoAssetId ? { logoAssetId } : {}),
  };
  return { body, errors };
}

const numberValue = (value: string) => value.trim() === "" ? NaN : Number(value);

// FLT-08: zero extra bags is valid; cabin free allowance/weight is a separate contract.
export function baggageValues(price: string, count: string) {
  const extraBagPrice = numberValue(price);
  const maxExtraBags = numberValue(count);
  const errors: FieldErrors = {};
  if (!Number.isFinite(extraBagPrice) || extraBagPrice <= 0) errors.extraBagPrice = "Enter a positive, finite price.";
  if (!Number.isSafeInteger(maxExtraBags) || maxExtraBags < 0) errors.maxExtraBags = "Enter a whole number of zero or more.";
  return { body: { extraBagPrice, maxExtraBags }, errors };
}

// FLT-09: no monotonic refund rule or array-size limit; the DTO permits [].
export function cancellationValues(rows: TierDraft[]) {
  const errors: FieldErrors = {};
  const tiers = rows.map((row) => ({ daysBefore: numberValue(row.daysBefore), refundPercentage: numberValue(row.refundPercentage) }));
  tiers.forEach((tier, index) => {
    if (!Number.isSafeInteger(tier.daysBefore) || tier.daysBefore < 0) errors[`tiers.${index}.daysBefore`] = "Enter a whole number of zero or more.";
    else if (tiers.some((other, i) => i !== index && other.daysBefore === tier.daysBefore)) errors[`tiers.${index}.daysBefore`] = "Each day threshold must be unique.";
    if (!Number.isFinite(tier.refundPercentage) || tier.refundPercentage < 0 || tier.refundPercentage > 100) errors[`tiers.${index}.refundPercentage`] = "Enter a percentage from 0 to 100.";
  });
  // Keep draft indices for backend field errors; the existing service sorts on save.
  return { body: { tiers }, errors };
}

// GEN-08: backend verifies file contents again, independently of this MIME/size check.
export function logoFileError(file: Pick<File, "type" | "size">): string | null {
  if (!["image/jpeg", "image/png"].includes(file.type)) return "Choose a JPG or PNG image.";
  if (file.size > 5 * 1024 * 1024) return "Images must be 5 MB or smaller.";
  if (file.size === 0) return "Choose a nonempty image.";
  return null;
}

export function tierDrafts(policy: AirlinePolicy | null): TierDraft[] {
  return [...(policy?.cancellationTiers ?? [])].sort((a, b) => b.daysBefore - a.daysBefore)
    .map((tier) => ({ daysBefore: String(tier.daysBefore), refundPercentage: String(tier.refundPercentage) }));
}
