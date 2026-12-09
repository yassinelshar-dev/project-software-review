"use client";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Alert, Card, LoadingState } from "@/components/ui";
import { formatDate, formatMoney } from "@/lib/format";
import { routes } from "@/lib/routes";
import { ItineraryForm } from "./form";
import { cityName, currencyField } from "./fields";
import { PagedItems } from "./paged-items";
import type { BudgetSummary } from "./types";

export function BudgetView({
  id,
  budget,
  error,
  currency,
}: {
  id: string;
  budget?: BudgetSummary;
  error?: string;
  currency: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <Card
      title="Budget overview"
      description="Totals include activities, daily expenses, intercity transport, and eligible linked bookings."
    >
      <div className="space-y-5">
        <fieldset disabled={pending}>
          <ItineraryForm
            fields={[currencyField]}
            initial={{ currency }}
            submitLabel="Show currency"
            refresh={false}
            onSubmit={async (v) => {
              startTransition(() => {
                router.push(
                  `${routes.itinerary(id)}?${new URLSearchParams({ currency: v.currency })}`,
                  { scroll: false },
                );
                router.refresh();
              });
            }}
          />
        </fieldset>
        {pending && <LoadingState />}
        {error && (
          <Alert tone="error">{error} Select a currency and try again.</Alert>
        )}
        {budget && (
          <>
            {/* ITN-14/18: display only backend totals and conversion metadata; never add or convert money here. */}
            <p className="text-2xl font-semibold text-ink-900">
              {formatMoney(budget.total, budget.currency)}
            </p>
            <Alert tone={budget.ratesAreLatest ? "info" : "warning"}>
              {budget.rateDate
                ? `${budget.ratesAreLatest ? "Exchange rates dated" : "Using older cached exchange rates from"} ${formatDate(budget.rateDate)}.`
                : "No currency conversion was needed."}
            </Alert>
            <div className="grid gap-3 sm:grid-cols-2">
              {Object.entries(budget.byCategory).map(([category, total]) => (
                <div
                  key={category}
                  className="rounded-lg border border-line p-3"
                >
                  <p className="text-sm text-ink-500">
                    {category.replaceAll("_", " ")}
                  </p>
                  <p className="font-medium">
                    {formatMoney(total, budget.currency)}
                  </p>
                </div>
              ))}
            </div>
            <h3 className="font-semibold text-ink-900">City groups</h3>
            <PagedItems
              items={budget.byGroup}
              empty="Add days to see city groups"
            >
              {(group) => (
                <div
                  key={group.firstDayNumber}
                  className="rounded-lg border border-line p-3"
                >
                  <p>
                    {cityName(group.cityId)} · Days {group.firstDayNumber}–
                    {group.lastDayNumber} · {group.dayCount} days
                  </p>
                  <p>{formatMoney(group.subtotal, budget.currency)}</p>
                </div>
              )}
            </PagedItems>
            <h3 className="font-semibold text-ink-900">Daily breakdown</h3>
            <PagedItems items={budget.byDay} empty="No daily costs yet">
              {(day) => (
                <div
                  key={day.dayNumber}
                  className="space-y-2 rounded-lg border border-line p-3"
                >
                  <p className="font-medium">
                    Day {day.dayNumber} · {formatDate(day.date)} ·{" "}
                    {cityName(day.cityId)} ·{" "}
                    {formatMoney(day.total, budget.currency)}
                  </p>
                  <div className="grid gap-2 text-sm text-ink-700 sm:grid-cols-2">
                    {Object.entries(day.byCategory).map(([category, total]) => (
                      <p key={category}>
                        {category.replaceAll("_", " ")}:{" "}
                        {formatMoney(total, budget.currency)}
                      </p>
                    ))}
                  </div>
                </div>
              )}
            </PagedItems>
          </>
        )}
      </div>
    </Card>
  );
}
