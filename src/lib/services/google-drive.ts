/**
 * Service Google Drive API v3 untuk Bank Naskah UKM Teater 28 (Server-Only).
 * Jangan pernah mengimpor modul ini dari Client Component agar GOOGLE_DRIVE_API_KEY
 * tidak pernah terekspos ke browser.
 */
import { unstable_cache } from "next/cache";
import { getAppSettings } from "@/lib/queries/public";

export const BANK_NASKAH_CACHE_TAG = "bank-naskah";

export type ScriptCategoryKey =
  | "naskah-monolog"
  | "naskah-drama"
  | "naskah-cerpen"
  | "naskah-puisi";

export interface ScriptCategoryDefinition {
  key: ScriptCategoryKey;
  label: string;
  keyword: string;
}

export const SCRIPT_CATEGORIES: readonly ScriptCategoryDefinition[] = [
  { key: "naskah-monolog", label: "Naskah Monolog", keyword: "monolog" },
  { key: "naskah-drama", label: "Naskah Drama", keyword: "drama" },
  { key: "naskah-cerpen", label: "Naskah Cerpen", keyword: "cerpen" },
  { key: "naskah-puisi", label: "Naskah Puisi", keyword: "puisi" },
] as const;

export interface ScriptFileItem {
  id: string;
  fileName: string;
  title: string;
  author: string | null;
  year: string | null;
  categoryKey: ScriptCategoryKey;
  categoryLabel: string;
  sizeBytes: number | null;
  modifiedTime: string | null;
  previewUrl: string;
  downloadUrl: string;
  viewUrl: string;
}

export interface ScriptCategorySummary {
  key: ScriptCategoryKey;
  label: string;
  folderId: string | null;
  count: number;
}

export type ScriptBankStatus =
  | "ok"
  | "missing_api_key"
  | "missing_folder_id"
  | "empty"
  | "error";

export interface ScriptBankResult {
  status: ScriptBankStatus;
  message: string | null;
  scripts: ScriptFileItem[];
  categories: ScriptCategorySummary[];
  fetchedAt: string | null;
}

interface DriveApiFile {
  id?: string;
  name?: string;
  size?: string;
  modifiedTime?: string;
}

interface DriveFilesListResponse {
  files?: DriveApiFile[];
  nextPageToken?: string;
  error?: {
    message?: string;
  };
}

const PLACEHOLDER_API_KEYS = new Set(["your-google-drive-api-key"]);
const PLACEHOLDER_FOLDER_IDS = new Set(["your-bank-naskah-root-folder-id"]);

function buildEmptyCategories(): ScriptCategorySummary[] {
  return SCRIPT_CATEGORIES.map((cat) => ({
    key: cat.key,
    label: cat.label,
    folderId: null,
    count: 0,
  }));
}

function escapeDriveQueryValue(value: string): string {
  return value.replaceAll("\\", "\\\\").replaceAll("'", "\\'");
}

/**
 * Membersihkan ekstensi `.pdf` dan mengekstrak metadata opsional
 * dari pola `Judul - Penulis (Tahun)` tanpa merusak judul bebas lainnya.
 */
export function parseScriptFileName(rawName: string): {
  title: string;
  author: string | null;
  year: string | null;
} {
  const cleanSegment = (value: string) =>
    value
      .replace(/(?:\.(?:pdf|docx?|rtf|txt))+$/i, "")
      .replace(/\s+/g, " ")
      .trim();

  const withoutExt = cleanSegment(rawName);
  if (!withoutExt) {
    return { title: rawName, author: null, year: null };
  }

  // Pola 1: "Judul - Penulis (2023)" (mendukung tanda hubung dengan spasi di kedua sisi)
  const fullMatch = withoutExt.match(
    /^(.+?)\s+[-–—]\s+(.+?)\s*\(((?:19|20)\d{2})\)\s*$/
  );
  if (fullMatch) {
    const cleanAuthor = cleanSegment(fullMatch[2]);
    return {
      title: cleanSegment(fullMatch[1]),
      author: cleanAuthor || null,
      year: fullMatch[3].trim(),
    };
  }

  // Pola 2: "Judul - Penulis"
  const authorMatch = withoutExt.match(/^(.+?)\s+[-–—]\s+(.+?)\s*$/);
  if (authorMatch) {
    const cleanAuthor = cleanSegment(authorMatch[2]);
    return {
      title: cleanSegment(authorMatch[1]),
      author: cleanAuthor || null,
      year: null,
    };
  }

  // Pola 3: "Judul (2023)"
  const yearMatch = withoutExt.match(/^(.+?)\s*\(((?:19|20)\d{2})\)\s*$/);
  if (yearMatch) {
    return {
      title: cleanSegment(yearMatch[1]),
      author: null,
      year: yearMatch[2].trim(),
    };
  }

  return {
    title: withoutExt,
    author: null,
    year: null,
  };
}

function matchCategoryFolder(
  folderName: string
): ScriptCategoryDefinition | null {
  const normalized = folderName.trim().toLowerCase();
  if (!normalized) return null;

  // Prioritas 1: kecocokan eksak nama kategori
  const exact = SCRIPT_CATEGORIES.find(
    (cat) => cat.label.toLowerCase() === normalized
  );
  if (exact) return exact;

  // Prioritas 2: fallback substring kata kunci kategori
  return (
    SCRIPT_CATEGORIES.find((cat) => normalized.includes(cat.keyword)) ?? null
  );
}

async function listDriveFiles(
  query: string,
  fields: string,
  apiKey: string,
  orderBy?: string
): Promise<DriveApiFile[]> {
  const collected: DriveApiFile[] = [];
  let pageToken: string | undefined;
  let pageCount = 0;

  do {
    pageCount += 1;
    const url = new URL("https://www.googleapis.com/drive/v3/files");
    url.searchParams.set("q", query);
    url.searchParams.set("fields", `nextPageToken,files(${fields})`);
    url.searchParams.set("pageSize", "100");
    url.searchParams.set("supportsAllDrives", "true");
    url.searchParams.set("includeItemsFromAllDrives", "true");
    url.searchParams.set("key", apiKey);
    if (orderBy) {
      url.searchParams.set("orderBy", orderBy);
    }
    if (pageToken) {
      url.searchParams.set("pageToken", pageToken);
    }

    const res = await fetch(url.toString(), { cache: "no-store" });
    const json = (await res.json()) as DriveFilesListResponse;

    if (!res.ok) {
      throw new Error(json.error?.message ?? `Google Drive API HTTP ${res.status}`);
    }

    if (Array.isArray(json.files)) {
      collected.push(...json.files);
    }

    pageToken = json.nextPageToken;
  } while (pageToken && pageCount < 20);

  return collected;
}

async function fetchScriptBankUncached(
  rootFolderId: string,
  apiKey: string
): Promise<ScriptBankResult> {
  const defaultCategories = buildEmptyCategories();

  try {
    const safeRootId = escapeDriveQueryValue(rootFolderId);
    const folderQuery = `'${safeRootId}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
    const subfolders = await listDriveFiles(folderQuery, "id,name", apiKey, "name");

    const folderMap = new Map<ScriptCategoryKey, string>();
    for (const folder of subfolders) {
      if (!folder.id || !folder.name) continue;
      const matched = matchCategoryFolder(folder.name);
      if (matched && !folderMap.has(matched.key)) {
        folderMap.set(matched.key, folder.id);
      }
    }

    if (folderMap.size === 0) {
      return {
        status: "empty",
        message:
          "Subfolder kategori Bank Naskah (Naskah Monolog, Naskah Drama, Naskah Cerpen, Naskah Puisi) belum ditemukan di dalam folder Google Drive yang ditautkan.",
        scripts: [],
        categories: defaultCategories,
        fetchedAt: new Date().toISOString(),
      };
    }

    const perCategoryResults = await Promise.all(
      SCRIPT_CATEGORIES.map(async (cat) => {
        const folderId = folderMap.get(cat.key) ?? null;
        if (!folderId) {
          return {
            summary: {
              key: cat.key,
              label: cat.label,
              folderId: null,
              count: 0,
            } satisfies ScriptCategorySummary,
            items: [] as ScriptFileItem[],
          };
        }

        const safeFolderId = escapeDriveQueryValue(folderId);
        const pdfQuery = `'${safeFolderId}' in parents and mimeType = 'application/pdf' and trashed = false`;
        const files = await listDriveFiles(
          pdfQuery,
          "id,name,size,modifiedTime",
          apiKey,
          "name"
        );

        const items: ScriptFileItem[] = [];
        for (const file of files) {
          if (!file.id || !file.name) continue;
          const parsed = parseScriptFileName(file.name);
          const numericSize =
            typeof file.size === "string" && /^\d+$/.test(file.size)
              ? Number(file.size)
              : null;

          items.push({
            id: file.id,
            fileName: file.name,
            title: parsed.title,
            author: parsed.author,
            year: parsed.year,
            categoryKey: cat.key,
            categoryLabel: cat.label,
            sizeBytes: numericSize,
            modifiedTime: file.modifiedTime ?? null,
            previewUrl: `https://drive.google.com/file/d/${file.id}/preview`,
            downloadUrl: `https://drive.google.com/uc?export=download&id=${file.id}`,
            viewUrl: `https://drive.google.com/file/d/${file.id}/view`,
          });
        }

        return {
          summary: {
            key: cat.key,
            label: cat.label,
            folderId,
            count: items.length,
          } satisfies ScriptCategorySummary,
          items,
        };
      })
    );

    const categories = perCategoryResults.map((entry) => entry.summary);
    const scripts = perCategoryResults
      .flatMap((entry) => entry.items)
      .sort((a, b) => a.title.localeCompare(b.title, "id"));

    if (scripts.length === 0) {
      return {
        status: "empty",
        message:
          "Folder Bank Naskah terhubung, namun belum ada berkas PDF di dalam keempat kategori.",
        scripts: [],
        categories,
        fetchedAt: new Date().toISOString(),
      };
    }

    return {
      status: "ok",
      message: null,
      scripts,
      categories,
      fetchedAt: new Date().toISOString(),
    };
  } catch (err) {
    const detail =
      err instanceof Error ? err.message : "Kesalahan jaringan Google Drive API.";
    return {
      status: "error",
      message: `Gagal menyinkronkan Bank Naskah dari Google Drive: ${detail}`,
      scripts: [],
      categories: defaultCategories,
      fetchedAt: null,
    };
  }
}

const getCachedScriptBank = unstable_cache(
  fetchScriptBankUncached,
  ["bank-naskah-drive-catalog"],
  {
    tags: [BANK_NASKAH_CACHE_TAG],
    revalidate: 3600,
  }
);

/**
 * Mengambil katalog naskah PDF dari Google Drive API v3 untuk 4 kategori baku.
 * - Prioritas Folder ID: `overrideFolderId` -> `app_settings.drive_root_folder_id` -> `GOOGLE_DRIVE_ROOT_FOLDER_ID`
 * - Di-cache 1 jam dengan tag `'bank-naskah'` agar bisa direvalidasi dari `/admin`.
 */
export async function getScriptBankCatalog(
  overrideFolderId?: string
): Promise<ScriptBankResult> {
  const defaultCategories = buildEmptyCategories();
  const apiKey = process.env.GOOGLE_DRIVE_API_KEY?.trim();

  if (!apiKey || PLACEHOLDER_API_KEYS.has(apiKey)) {
    return {
      status: "missing_api_key",
      message:
        "Integrasi Google Drive belum aktif: GOOGLE_DRIVE_API_KEY belum diisi di .env.local.",
      scripts: [],
      categories: defaultCategories,
      fetchedAt: null,
    };
  }

  let rootFolderId = overrideFolderId?.trim() ?? "";

  if (!rootFolderId) {
    const settings = await getAppSettings();
    rootFolderId =
      settings.drive_root_folder_id?.trim() ||
      process.env.GOOGLE_DRIVE_ROOT_FOLDER_ID?.trim() ||
      "";
  }

  if (!rootFolderId || PLACEHOLDER_FOLDER_IDS.has(rootFolderId)) {
    return {
      status: "missing_folder_id",
      message:
        "ID folder utama Bank Naskah belum dikonfigurasi pada pengaturan admin atau .env.local.",
      scripts: [],
      categories: defaultCategories,
      fetchedAt: null,
    };
  }

  return getCachedScriptBank(rootFolderId, apiKey);
}
