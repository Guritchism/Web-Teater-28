import crypto from "node:crypto";
import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import {
  BANK_NASKAH_CACHE_TAG,
  getScriptBankCatalog,
} from "@/lib/services/google-drive";
import {
  getYouTubePlaylistVideos,
  YOUTUBE_CACHE_TAG,
} from "@/lib/services/youtube";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
};

function isAuthorizedCronRequest(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;

  const authHeader = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  const a = Buffer.from(authHeader, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Endpoint Cron harian (setiap 24 jam) untuk menyegarkan cache Bank Naskah Google Drive
 * dan Playlist YouTube secara proaktif sebelum ada pengunjung.
 */
export async function GET(request: Request) {
  if (!isAuthorizedCronRequest(request)) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized" },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  revalidateTag(BANK_NASKAH_CACHE_TAG, "max");
  revalidateTag(YOUTUBE_CACHE_TAG, "max");

  const [driveResult, youtubeResult] = await Promise.all([
    getScriptBankCatalog(),
    getYouTubePlaylistVideos(),
  ]);

  return NextResponse.json(
    {
      ok: true,
      syncedAt: new Date().toISOString(),
      drive: {
        status: driveResult.status,
        count: driveResult.scripts.length,
      },
      youtube: {
        status: youtubeResult.status,
        count: youtubeResult.videos.length,
      },
    },
    { status: 200, headers: NO_STORE_HEADERS }
  );
}
