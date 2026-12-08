import type { MetadataRoute } from "next";
import { PROGRAMS } from "@/data/organization";
import { getProductions } from "@/lib/queries/public";

function getSiteOrigin(): string {
  const raw =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "") ||
    "http://localhost:3000";
  return raw.replace(/\/+$/, "");
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = getSiteOrigin();
  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${origin}/`, lastModified: now, changeFrequency: "weekly", priority: 1 },
    { url: `${origin}/tentang`, lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    { url: `${origin}/program`, lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    { url: `${origin}/karya`, lastModified: now, changeFrequency: "weekly", priority: 0.9 },
    { url: `${origin}/bank-naskah`, lastModified: now, changeFrequency: "weekly", priority: 0.9 },
    { url: `${origin}/tiket`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${origin}/cek-tiket`, lastModified: now, changeFrequency: "monthly", priority: 0.5 },
  ];

  const programRoutes: MetadataRoute.Sitemap = PROGRAMS.map((program) => ({
    url: `${origin}/program/${program.slug}`,
    lastModified: now,
    changeFrequency: "monthly",
    priority: 0.7,
  }));

  let productionRoutes: MetadataRoute.Sitemap = [];
  try {
    const productions = await getProductions({ limit: 100 });
    productionRoutes = productions.map((prod) => ({
      url: `${origin}/karya/${prod.slug}`,
      lastModified: prod.created_at ? new Date(prod.created_at) : now,
      changeFrequency: "monthly",
      priority: 0.7,
    }));
  } catch {
    productionRoutes = [];
  }

  return [...staticRoutes, ...programRoutes, ...productionRoutes];
}
