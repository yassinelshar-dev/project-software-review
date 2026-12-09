import { apiFetch } from "@/lib/api/client";

/** Client-side only: fetches a file from the backend and saves it. */
export async function downloadFile(path: string, fallbackName: string): Promise<void> {
  const res = await apiFetch<Response>(path, { raw: true });
  const blob = await res.blob();
  const match = /filename="?([^";]+)"?/i.exec(res.headers.get("content-disposition") ?? "");
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = match?.[1] ?? fallbackName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}