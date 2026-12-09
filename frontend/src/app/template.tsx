/**
 * Re-mounts on every navigation (unlike layout.tsx), so each page arrives with
 * the same short entrance. Reduced motion is handled in globals.css.
 */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="animate-page-in">{children}</div>;
}
