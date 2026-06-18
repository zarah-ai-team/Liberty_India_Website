/** @type {import('next').NextConfig} */
const nextConfig = {
  // Static HTML export — the site is deployed to a Node-less static host at the
  // domain root. `next build` writes a self-contained `out/` folder.
  output: 'export',

  // Required by `output: 'export'`: next/image emits the raw src with no
  // optimizer/loader (there's no server to optimize on). This replaces the
  // previous optimization config (formats / qualities / remotePatterns /
  // dangerouslyAllowSVG), all of which are no-ops once images are unoptimized.
  images: { unoptimized: true },

  // Emit every route as `<route>/index.html` so a plain static file server can
  // resolve clean URLs without custom rewrite rules.
  trailingSlash: true,

  // basePath / assetPrefix are intentionally omitted (i.e. empty) — the site is
  // hosted at the domain root, not under a sub-path like /beta.
  //
  // NOTE: `async redirects()` is NOT supported with `output: 'export'` (it needs
  // a server). The old `/itineraries/northeast-india-city-of-joy` →
  // `/itineraries/eastindia` redirect now lives as a static meta-refresh stub at
  // `public/itineraries/northeast-india-city-of-joy/index.html`. If the static
  // host supports redirect rules (_redirects / .htaccess), prefer a 301 there.
};

export default nextConfig;
