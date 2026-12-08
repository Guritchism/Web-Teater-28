import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth/admin-guard";
import {
  BANK_NASKAH_CACHE_TAG,
  getScriptBankCatalog,
} from "@/lib/services/google-drive";
import {
  getYouTubePlaylistVideos,
  YOUTUBE_CACHE_TAG,
} from "@/lib/services/youtube";
import { syncTargetSchema } from "@/lib/validations/admin";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
};

export async function POST(request: Request) {
  const guard = await requireAdminApi();
  if (!guard.ok) return guard.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Format permintaan JSON tidak valid." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const parsed = syncTargetSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "Target sinkronisasi harus 'bank-naskah' atau 'youtube-playlists'." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const syncedAt = new Date().toISOString();

  if (parsed.data.target === "bank-naskah") {
    revalidateTag(BANK_NASKAH_CACHE_TAG, "max");
    const result = await getScriptBankCatalog();

    return NextResponse.json(
      {
        ok: true,
        target: "bank-naskah",
        status: result.status,
        count: result.scripts.length,
        message:
          result.status === "ok"
            ? `Sinkronisasi Bank Naskah selesai (${result.scripts.length} naskah PDF ditemukan).`
            : result.message ?? "Sinkronisasi Bank Naskah selesai.",
        syncedAt: result.fetchedAt ?? syncedAt,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  }

  revalidateTag(YOUTUBE_CACHE_TAG, "max");
  const ytResult = await getYouTubePlaylistVideos();

  return NextResponse.json(
    {
      ok: true,
      target: "youtube-playlists",
      status: ytResult.status,
      count: ytResult.videos.length,
      message:
        ytResult.status === "ok"
          ? `Sinkronisasi YouTube selesai (${ytResult.videos.length} video dari ${ytResult.playlists.length} playlist).`
          : ytResult.message ?? "Sinkronisasi YouTube selesai.",
      syncedAt: ytResult.fetchedAt ?? syncedAt,
    },
    { status: 200, headers: NO_STORE_HEADERS }
  );
}
