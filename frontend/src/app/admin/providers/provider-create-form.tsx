
"use client";

import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useToast } from "@/components/ui";
import { apiFetch } from "@/lib/api/client";
import { errorMessage } from "@/lib/api/error";
import { cities, countries } from "@/app/itineraries/(mine)/_components/fields";

type ProviderType = "airline" | "hotel";

const inputClass =
  "h-10 w-full rounded-lg border border-line bg-page px-3 text-sm text-ink-900";

const labelClass = "mb-1 block text-sm font-medium text-ink-700";

export function ProviderCreateForm({ type }: { type: ProviderType }) {
  const router = useRouter();
  const toast = useToast();
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const form = event.currentTarget;
    const data = new FormData(form);

    setLoading(true);

    try {
      if (type === "airline") {
        await apiFetch("/airlines", {
          method: "POST",
          body: {
            name: String(data.get("name")).trim(),
            code: String(data.get("code")).trim().toUpperCase(),
            currency: "EGP",
          },
        });

        toast.success("Airline created successfully.");
      } else {
        const description = String(data.get("description") ?? "").trim();
        const amenities = String(data.get("amenities") ?? "")
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean);

        await apiFetch("/hotels", {
          method: "POST",
          body: {
            name: String(data.get("name")).trim(),
            address: String(data.get("address")).trim(),
            cityId: String(data.get("cityId")),
            countryCode: String(data.get("countryCode")),
            starClass: Number(data.get("starClass")),
            ...(description ? { description } : {}),
            ...(amenities.length ? { amenities } : {}),
          },
        });

        toast.success("Hotel created successfully.");
      }

      form.reset();
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="mb-6 rounded-xl border border-line bg-surface p-6">
      <h2 className="text-lg font-semibold text-ink-900">
        Create {type === "airline" ? "airline" : "hotel"}
      </h2>
      <p className="mt-1 text-sm text-ink-500">
        Add a new {type === "airline" ? "airline provider" : "hotel provider"} to
        the platform.
      </p>

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        <div>
          <label className={labelClass} htmlFor="provider-name">
            Name
          </label>
          <input
            id="provider-name"
            name="name"
            required
            maxLength={type === "airline" ? 100 : 150}
            className={inputClass}
            placeholder={type === "airline" ? "Example Air" : "Nile View Hotel"}
          />
        </div>

        {type === "airline" ? (
          <div>
            <label className={labelClass} htmlFor="provider-code">
              Airline code
            </label>
            <input
              id="provider-code"
              name="code"
              required
              className={inputClass}
              placeholder="EA"
            />
            <p className="mt-1 text-xs text-ink-500">
              The platform currency will automatically be set to EGP.
            </p>
          </div>
        ) : (
          <>
            <div>
              <label className={labelClass} htmlFor="provider-address">
                Address
              </label>
              <input
                id="provider-address"
                name="address"
                required
                maxLength={300}
                className={inputClass}
                placeholder="Hotel street address"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={labelClass} htmlFor="provider-city">
                  City
                </label>
                <select
                  id="provider-city"
                  name="cityId"
                  required
                  defaultValue=""
                  className={inputClass}
                >
                  <option value="" disabled>
                    Select a city
                  </option>
                  {cities.map((city) => (
                    <option key={city.value} value={city.value}>
                      {city.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className={labelClass} htmlFor="provider-country">
                  Country
                </label>
                <select
                  id="provider-country"
                  name="countryCode"
                  required
                  defaultValue="EG"
                  className={inputClass}
                >
                  <option value="" disabled>
                    Select a country
                  </option>
                  {countries.map((country) => (
                    <option key={country.value} value={country.value}>
                      {country.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className={labelClass} htmlFor="provider-stars">
                Star rating
              </label>
              <select
                id="provider-stars"
                name="starClass"
                required
                defaultValue="3"
                className={inputClass}
              >
                {[1, 2, 3, 4, 5].map((stars) => (
                  <option key={stars} value={stars}>
                    {stars} {stars === 1 ? "star" : "stars"}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={labelClass} htmlFor="provider-description">
                Description (optional)
              </label>
              <textarea
                id="provider-description"
                name="description"
                maxLength={5000}
                rows={3}
                className="w-full rounded-lg border border-line bg-page px-3 py-2 text-sm text-ink-900"
                placeholder="Describe the hotel..."
              />
            </div>

            <div>
              <label className={labelClass} htmlFor="provider-amenities">
                Amenities (optional)
              </label>
              <input
                id="provider-amenities"
                name="amenities"
                className={inputClass}
                placeholder="Wi-Fi, Pool, Gym"
              />
              <p className="mt-1 text-xs text-ink-500">
                Separate amenities with commas.
              </p>
            </div>
          </>
        )}

        <button
          type="submit"
          disabled={loading}
          className="h-10 rounded-lg bg-brand-600 px-5 text-sm font-medium text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? "Creating..." : `Create ${type}`}
        </button>
      </form>
    </section>
  );
}
