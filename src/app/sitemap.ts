import type { MetadataRoute } from "next";
const base = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/+$/, "");
export default function sitemap(): MetadataRoute.Sitemap { return [{ url: `${base}/`, priority: 1 }, { url: `${base}/pricing`, priority: 0.8 }, { url: `${base}/register`, priority: 0.5 }]; }
