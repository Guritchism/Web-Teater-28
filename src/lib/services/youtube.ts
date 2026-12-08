/**
 * Service YouTube Data API v3 (Server-Only).
 * Jangan pernah mengimpor modul ini dari Client Component agar YOUTUBE_API_KEY
 * tidak pernah terekspos ke browser.
 */
import { unstable_cache } from "next/cache";
import { getAppSettings } from "@/lib/queries/public";

export const YOUTUBE_CACHE_TAG = "youtube-playlists";

export interface YouTubeVideoItem {
  id: string;
  title: string;
  description: string;
  publishedAt: string;
  thumbnailUrl: string;
  playlistId: string;
  playlistTitle: string;
  watchUrl: string;
  embedUrl: string;
  durationLabel?: string | null;
  viewCount?: number | null;
}

export interface YouTubePlaylistGroup {
  id: string;
  title: string;
  videoCount: number;
}

export type YouTubeFeedStatus = "ok" | "missing_api_key" | "missing_playlists" | "error";

export interface YouTubeFeedResult {
  status: YouTubeFeedStatus;
  message: string | null;
  videos: YouTubeVideoItem[];
  playlists: YouTubePlaylistGroup[];
  fetchedAt: string | null;
}

interface YouTubeThumbnail {
  url?: string;
  width?: number;
  height?: number;
}

interface YouTubeThumbnailsMap {
  maxres?: YouTubeThumbnail;
  standard?: YouTubeThumbnail;
  high?: YouTubeThumbnail;
  medium?: YouTubeThumbnail;
  default?: YouTubeThumbnail;
}

interface YouTubePlaylistsApiResponse {
  items?: Array<{
    id?: string;
    snippet?: {
      title?: string;
    };
  }>;
  error?: {
    message?: string;
  };
}

interface YouTubePlaylistItemsApiResponse {
  items?: Array<{
    snippet?: {
      title?: string;
      description?: string;
      publishedAt?: string;
      thumbnails?: YouTubeThumbnailsMap;
      resourceId?: {
        videoId?: string;
      };
    };
    contentDetails?: {
      videoId?: string;
      videoPublishedAt?: string;
    };
  }>;
  error?: {
    message?: string;
  };
}

interface YouTubeVideosStatsResponse {
  items?: Array<{
    id?: string;
    contentDetails?: {
      duration?: string;
    };
    statistics?: {
      viewCount?: string;
    };
  }>;
}

function formatIsoDurationId(iso?: string): string | null {
  if (!iso) return null;
  const match = iso.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i);
  if (!match) return null;
  const hours = Number.parseInt(match[1] ?? "0", 10);
  const mins = Number.parseInt(match[2] ?? "0", 10);
  const secs = Number.parseInt(match[3] ?? "0", 10);

  if (hours > 0) {
    const roundedMins = mins + (secs >= 30 ? 1 : 0);
    return roundedMins > 0 ? `${hours} jam ${roundedMins} mnt` : `${hours} jam`;
  }
  if (mins > 0) {
    const roundedMins = mins + (secs >= 30 ? 1 : 0);
    return `${roundedMins} menit`;
  }
  if (secs > 0) {
    return `${secs} detik`;
  }
  return null;
}

const PLACEHOLDER_PLAYLIST_IDS = new Set(["PLxxxxxxxxxxxxxx", "your-youtube-playlist-id"]);

export function parsePlaylistIdsFromEnv(raw?: string): string[] {
  if (!raw) return [];
  const trimmed = raw.trim();
  if (!trimmed) return [];

  let candidates: string[] = [];
  if (trimmed.startsWith("[")) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        candidates = parsed.filter((item): item is string => typeof item === "string");
      }
    } catch {
      candidates = trimmed.split(",");
    }
  } else {
    candidates = trimmed.split(",");
  }

  return Array.from(
    new Set(
      candidates
        .map((id) => id.trim())
        .filter((id) => id.length > 0 && !PLACEHOLDER_PLAYLIST_IDS.has(id))
    )
  );
}

function pickBestThumbnail(
  thumbnails: YouTubeThumbnailsMap | undefined,
  videoId: string
): string {
  return (
    thumbnails?.maxres?.url ??
    thumbnails?.standard?.url ??
    thumbnails?.high?.url ??
    thumbnails?.medium?.url ??
    thumbnails?.default?.url ??
    `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`
  );
}

async function fetchYouTubePlaylistsUncached(
  playlistKey: string,
  apiKey: string
): Promise<YouTubeFeedResult> {
  const playlistIds = playlistKey
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);

  if (playlistIds.length === 0) {
    return {
      status: "missing_playlists",
      message: "Belum ada Playlist ID YouTube yang dikonfigurasi.",
      videos: [],
      playlists: [],
      fetchedAt: null,
    };
  }

  try {
    // 1. Ambil metadata judul tiap playlist
    const playlistTitleMap = new Map<string, string>();
    const metaUrl = new URL("https://www.googleapis.com/youtube/v3/playlists");
    metaUrl.searchParams.set("part", "snippet");
    metaUrl.searchParams.set("id", playlistIds.join(","));
    metaUrl.searchParams.set("maxResults", "50");
    metaUrl.searchParams.set("key", apiKey);

    const metaRes = await fetch(metaUrl.toString(), { cache: "no-store" });
    const metaJson = (await metaRes.json()) as YouTubePlaylistsApiResponse;

    if (!metaRes.ok) {
      const apiErr = metaJson.error?.message ?? `HTTP ${metaRes.status}`;
      return {
        status: "error",
        message: `Gagal memuat metadata playlist YouTube (${apiErr}).`,
        videos: [],
        playlists: [],
        fetchedAt: null,
      };
    }

    for (const item of metaJson.items ?? []) {
      if (item.id && item.snippet?.title) {
        playlistTitleMap.set(item.id, item.snippet.title);
      }
    }

    // 2. Tarik daftar video dari masing-masing playlist secara paralel
    const perPlaylistResults = await Promise.all(
      playlistIds.map(async (playlistId) => {
        const itemsUrl = new URL("https://www.googleapis.com/youtube/v3/playlistItems");
        itemsUrl.searchParams.set("part", "snippet,contentDetails");
        itemsUrl.searchParams.set("playlistId", playlistId);
        itemsUrl.searchParams.set("maxResults", "50");
        itemsUrl.searchParams.set("key", apiKey);

        const res = await fetch(itemsUrl.toString(), { cache: "no-store" });
        const json = (await res.json()) as YouTubePlaylistItemsApiResponse;

        if (!res.ok) {
          throw new Error(json.error?.message ?? `HTTP ${res.status} untuk playlist ${playlistId}`);
        }

        const playlistTitle = playlistTitleMap.get(playlistId) ?? `Playlist ${playlistId}`;
        const items: YouTubeVideoItem[] = [];

        for (const entry of json.items ?? []) {
          const snippet = entry.snippet;
          const videoId =
            entry.contentDetails?.videoId ?? snippet?.resourceId?.videoId ?? "";
          const title = snippet?.title?.trim() ?? "";

          if (
            !videoId ||
            !title ||
            title === "Private video" ||
            title === "Deleted video"
          ) {
            continue;
          }

          const publishedAt =
            entry.contentDetails?.videoPublishedAt ??
            snippet?.publishedAt ??
            new Date(0).toISOString();

          items.push({
            id: videoId,
            title,
            description: snippet?.description?.trim() ?? "",
            publishedAt,
            thumbnailUrl: pickBestThumbnail(snippet?.thumbnails, videoId),
            playlistId,
            playlistTitle,
            watchUrl: `https://www.youtube.com/watch?v=${videoId}`,
            embedUrl: `https://www.youtube.com/embed/${videoId}`,
          });
        }

        return {
          group: {
            id: playlistId,
            title: playlistTitle,
            videoCount: items.length,
          } satisfies YouTubePlaylistGroup,
          items,
        };
      })
    );

    const playlists: YouTubePlaylistGroup[] = perPlaylistResults.map((r) => r.group);
    const rawVideos: YouTubeVideoItem[] = perPlaylistResults
      .flatMap((r) => r.items)
      .sort(
        (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
      );

    // 3. Tarik durasi & jumlah tayangan secara batch (maks 50 video per permintaan)
    const videoMetaMap = new Map<
      string,
      { durationLabel: string | null; viewCount: number | null }
    >();
    const uniqueVideoIds = Array.from(new Set(rawVideos.map((v) => v.id)));
    for (let i = 0; i < uniqueVideoIds.length; i += 50) {
      const chunk = uniqueVideoIds.slice(i, i + 50);
      try {
        const statsUrl = new URL("https://www.googleapis.com/youtube/v3/videos");
        statsUrl.searchParams.set("part", "contentDetails,statistics");
        statsUrl.searchParams.set("id", chunk.join(","));
        statsUrl.searchParams.set("key", apiKey);

        const statsRes = await fetch(statsUrl.toString(), { cache: "no-store" });
        if (statsRes.ok) {
          const statsJson = (await statsRes.json()) as YouTubeVideosStatsResponse;
          for (const item of statsJson.items ?? []) {
            if (!item.id) continue;
            const parsedViews = item.statistics?.viewCount
              ? Number.parseInt(item.statistics.viewCount, 10)
              : Number.NaN;
            videoMetaMap.set(item.id, {
              durationLabel: formatIsoDurationId(item.contentDetails?.duration),
              viewCount: Number.isFinite(parsedViews) ? parsedViews : null,
            });
          }
        }
      } catch {
        // Metadata tambahan bersifat opsional; jangan gagalkan feed utama
      }
    }

    const allVideos: YouTubeVideoItem[] = rawVideos.map((video) => {
      const extra = videoMetaMap.get(video.id);
      return {
        ...video,
        durationLabel: extra?.durationLabel ?? null,
        viewCount: extra?.viewCount ?? null,
      };
    });

    return {
      status: "ok",
      message:
        allVideos.length === 0
          ? "Playlist YouTube berhasil terhubung, namun belum memiliki video publik."
          : null,
      videos: allVideos,
      playlists,
      fetchedAt: new Date().toISOString(),
    };
  } catch (err) {
    const detail = err instanceof Error ? err.message : "Kesalahan jaringan YouTube API.";
    return {
      status: "error",
      message: `Gagal menarik data video YouTube: ${detail}`,
      videos: [],
      playlists: [],
      fetchedAt: null,
    };
  }
}

const getCachedYouTubePlaylists = unstable_cache(
  fetchYouTubePlaylistsUncached,
  ["youtube-playlists-feed-v2"],
  {
    tags: [YOUTUBE_CACHE_TAG],
    revalidate: 3600,
  }
);

/**
 * Mengambil daftar video pementasan dari playlist resmi UKM Teater 28.
 * - Prioritas Playlist ID: `overridePlaylistIds` -> `app_settings.youtube_playlist_ids` -> `YOUTUBE_PLAYLIST_IDS` (.env)
 * - Di-cache 1 jam dengan tag `'youtube-playlists'` agar bisa direvalidasi dari `/admin`.
 * - Fallback aman bila `YOUTUBE_API_KEY` belum diset di `.env.local`.
 */
export async function getYouTubePlaylistVideos(
  overridePlaylistIds?: string[]
): Promise<YouTubeFeedResult> {
  const apiKey = process.env.YOUTUBE_API_KEY?.trim();

  if (!apiKey || apiKey === "your-youtube-api-key") {
    return {
      status: "missing_api_key",
      message:
        "Integrasi YouTube belum aktif: YOUTUBE_API_KEY belum diisi di .env.local.",
      videos: [],
      playlists: [],
      fetchedAt: null,
    };
  }

  let resolvedIds: string[] = [];

  if (overridePlaylistIds && overridePlaylistIds.length > 0) {
    resolvedIds = overridePlaylistIds;
  } else {
    const settings = await getAppSettings();
    if (settings.youtube_playlist_ids.length > 0) {
      resolvedIds = settings.youtube_playlist_ids;
    } else {
      resolvedIds = parsePlaylistIdsFromEnv(process.env.YOUTUBE_PLAYLIST_IDS);
    }
  }

  const cleanIds = Array.from(
    new Set(
      resolvedIds
        .map((id) => id.trim())
        .filter((id) => id.length > 0 && !PLACEHOLDER_PLAYLIST_IDS.has(id))
    )
  );

  if (cleanIds.length === 0) {
    return {
      status: "missing_playlists",
      message:
        "Belum ada Playlist ID YouTube yang dikonfigurasi pada pengaturan atau .env.local.",
      videos: [],
      playlists: [],
      fetchedAt: null,
    };
  }

  return getCachedYouTubePlaylists(cleanIds.join(","), apiKey);
}
