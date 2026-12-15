import type { NextConfig } from "next";

// devIndicators: the small "N" dev-tools badge Next.js shows in the corner while running
// `npm run dev` - never appears in a production build (e.g. on Vercel), but Soofi wants it
// hidden locally too while rehearsing the demo.
const nextConfig: NextConfig = {
  devIndicators: false,
};

export default nextConfig;
