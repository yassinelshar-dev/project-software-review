import { SUPPORTED_CURRENCIES } from "@/lib/api/types";
import reference from "./reference-data.json";
import type { Field } from "./form";

// GEN-12: exact official records from docs/requirements/{Countries,Cities,Airports}.csv.
// No country/city read endpoints exist. Keep this snapshot aligned with the source CSVs.
export const countries = reference.Countries.map((c) => ({
  value: c.code,
  label: c.name,
}));
export const cities = reference.Cities.map((c) => ({
  value: c.city_id,
  label: c.name,
}));
export const airports = reference.Airports.map((a) => ({
  value: a.iata_code,
  label: `${a.iata_code} — ${a.name}`,
}));
export const currencyField: Field = {
  name: "currency",
  label: "Currency",
  type: "select",
  required: true,
  options: SUPPORTED_CURRENCIES.map((c) => ({ value: c, label: c })),
};
export const amountField: Field = {
  name: "amount",
  label: "Amount",
  type: "number",
  required: true,
  min: 0,
  step: "0.01",
}; // ITN-14/16
export const cityField: Field = {
  name: "cityId",
  label: "City",
  type: "select",
  required: true,
  options: cities,
}; // ITN-05/09
export const categories = [
  "food",
  "accommodation",
  "in_city_transport",
  "activities",
].map((value) => ({ value, label: value.replaceAll("_", " ") }));
export const cityName = (id: string) =>
  cities.find((c) => c.value === id)?.label ?? id;
