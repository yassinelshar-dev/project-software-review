
"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useToast } from "@/components/ui";
import { apiFetch } from "@/lib/api/client";
import { errorMessage } from "@/lib/api/error";

type ProviderType = "airline" | "hotel";

interface ProviderOption {
  id: string;
  name: string;
  status: string;
  code?: string;
}

interface CreateModeratorFormProps {
  airlines: ProviderOption[];
  hotels: ProviderOption[];
}

export function CreateModeratorForm({
  airlines,
  hotels,
}: CreateModeratorFormProps) {
  const router = useRouter();
  const toast = useToast();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [providerType, setProviderType] = useState<ProviderType>("airline");
  const [providerId, setProviderId] = useState("");
  const [loading, setLoading] = useState(false);

  const providers = providerType === "airline" ? airlines : hotels;
  const activeProviders = providers.filter(
    (provider) => provider.status === "active",
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!providerId) {
      toast.error("Please select a provider.");
      return;
    }

    setLoading(true);

    try {
      await apiFetch("/admin/moderators", {
        method: "POST",
        body: {
          name: name.trim(),
          email: email.trim().toLowerCase(),
          password,
          providerType,
          providerId,
        },
      });

      toast.success("Moderator created successfully.");

      setName("");
      setEmail("");
      setPassword("");
      setProviderId("");

      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div className="flex flex-col gap-1">
        <label htmlFor="moderator-name" className="text-sm font-medium text-ink-700">
          Full name
        </label>
        <input
          id="moderator-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          minLength={2}
          maxLength={100}
          required
          disabled={loading}
          placeholder="John Smith"
          className="h-10 rounded-lg border border-line bg-page px-3 text-sm text-ink-900"
        />
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="moderator-email" className="text-sm font-medium text-ink-700">
          Email
        </label>
        <input
          id="moderator-email"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          maxLength={254}
          required
          disabled={loading}
          placeholder="john@example.com"
          className="h-10 rounded-lg border border-line bg-page px-3 text-sm text-ink-900"
        />
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="moderator-password" className="text-sm font-medium text-ink-700">
          Temporary password
        </label>
        <input
          id="moderator-password"
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          minLength={8}
          maxLength={72}
          pattern="(?=.*[A-Za-z])(?=.*[0-9]).{8,72}"
          title="Use 8–72 characters, including at least one letter and one number."
          autoComplete="new-password"
          required
          disabled={loading}
          placeholder="At least 8 characters"
          className="h-10 rounded-lg border border-line bg-page px-3 text-sm text-ink-900"
        />
        <p className="text-xs text-ink-500">
          Must contain at least one letter and one number.
        </p>
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="moderator-type" className="text-sm font-medium text-ink-700">
          Moderator type
        </label>
        <select
          id="moderator-type"
          value={providerType}
          onChange={(event) => {
            setProviderType(event.target.value as ProviderType);
            setProviderId("");
          }}
          disabled={loading}
          className="h-10 rounded-lg border border-line bg-page px-3 text-sm text-ink-900"
        >
          <option value="airline">Airline moderator</option>
          <option value="hotel">Hotel moderator</option>
        </select>
      </div>

      <div className="flex flex-col gap-1 sm:col-span-2">
        <label htmlFor="moderator-provider" className="text-sm font-medium text-ink-700">
          Assign provider
        </label>
        <select
          id="moderator-provider"
          value={providerId}
          onChange={(event) => setProviderId(event.target.value)}
          required
          disabled={loading || activeProviders.length === 0}
          className="h-10 rounded-lg border border-line bg-page px-3 text-sm text-ink-900"
        >
          <option value="">Select a provider</option>
          {activeProviders.map((provider) => (
            <option key={provider.id} value={provider.id}>
              {provider.name}
              {provider.code ? ` (${provider.code})` : ""}
            </option>
          ))}
        </select>

        {activeProviders.length === 0 && (
          <p className="text-xs text-danger-700">
            No active providers available for this moderator type.
          </p>
        )}
      </div>

      <div className="sm:col-span-2">
        <button
          type="submit"
          disabled={loading || !providerId}
          className="h-10 rounded-lg bg-brand-600 px-5 text-sm font-medium text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? "Creating..." : "Create moderator"}
        </button>
      </div>
    </form>
  );
}
