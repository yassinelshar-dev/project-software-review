import type { ReactNode } from "react";

/** Public segment boundary for flight details; the nested booking layout retains its role check. */
export default function FlightLayout({ children }: { children: ReactNode }) {
  return children;
}
