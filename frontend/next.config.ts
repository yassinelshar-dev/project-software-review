import type { NextConfig } from "next";

/**
 * Where the NestJS backend runs. Server-side only (never sent to the browser).
 * The browser always calls this app's own /api/* URLs; Next.js forwards them
 * to the backend (rewrite below). So the backend's httpOnly cookies belong to
 * the frontend's origin: no CORS, no tokens in JavaScript (ACC-19), and
 * downloads such as e-tickets work as plain links.
 * Note: `next build` fixes this address into the production build, so set
 * API_URL in frontend/.env.local (read by dev, build and start alike).
 */
const API_URL = (process.env.API_URL ?? "http://localhost:3000").replace(/\/$/, "");

const nextConfig: NextConfig = {
  // Classic rendering model: a page that reads cookies is rendered per request
  // (dynamic SSR), `export const revalidate = N` gives ISR, and static pages
  // stay static. See frontend/README.md "Rendering".
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${API_URL}/api/:path*` }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
