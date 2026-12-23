// Where the backend runs. Only used here, on the server, so it is not NEXT_PUBLIC_.
const API_URL = (process.env.API_URL || "http://localhost:4000").replace(/\/$/, "");

/** @type {import('next').NextConfig} */
const nextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },

  // The browser only ever talks to this website. Anything under /api/... is
  // forwarded to the backend, so the login cookie belongs to this website's
  // address and browsers don't block it as a "third-party" cookie.
  //   /api/health         → API_URL/health
  //   /api/v1/projects    → API_URL/v1/projects
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${API_URL}/:path*` }];
  },
};

export default nextConfig;
