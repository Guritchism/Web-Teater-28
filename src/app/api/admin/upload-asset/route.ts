import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth/admin-guard";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  ALLOWED_PUBLIC_ASSET_FOLDERS,
  MAX_HIGH_RES_ASSET_BYTES,
  MAX_PUBLIC_ASSET_BYTES,
  type PublicAssetFolder,
} from "@/lib/validations/admin";
import {
  ALLOWED_PAYMENT_PROOF_MIME_TYPES,
  detectImageTypeFromMagicBytes,
  type AllowedPaymentProofMime,
} from "@/lib/validations/ticketing";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
};

export async function POST(request: Request) {
  const guard = await requireAdminApi();
  if (!guard.ok) return guard.response;

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Format unggahan harus multipart/form-data." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const rawFolder = formData.get("folder");
  const folder =
    typeof rawFolder === "string" &&
    ALLOWED_PUBLIC_ASSET_FOLDERS.includes(rawFolder as PublicAssetFolder)
      ? (rawFolder as PublicAssetFolder)
      : "content";

  const rawFile = formData.get("file");
  if (!(rawFile instanceof File)) {
    return NextResponse.json(
      { ok: false, error: "Berkas gambar wajib dipilih." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  if (rawFile.size <= 0) {
    return NextResponse.json(
      { ok: false, error: "Berkas gambar kosong." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const isHighResFolder = folder === "posters" || folder === "documentation";
  const maxAllowedBytes = isHighResFolder
    ? MAX_HIGH_RES_ASSET_BYTES
    : MAX_PUBLIC_ASSET_BYTES;

  if (rawFile.size > maxAllowedBytes) {
    return NextResponse.json(
      {
        ok: false,
        error: isHighResFolder
          ? "Ukuran poster/dokumentasi maksimal 20 MB."
          : "Ukuran gambar maksimal 5 MB.",
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  if (
    !ALLOWED_PAYMENT_PROOF_MIME_TYPES.includes(
      rawFile.type as AllowedPaymentProofMime
    )
  ) {
    return NextResponse.json(
      { ok: false, error: "Format gambar harus JPG, PNG, atau WEBP." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const bytes = new Uint8Array(await rawFile.arrayBuffer());
  const detected = detectImageTypeFromMagicBytes(bytes);
  if (!detected) {
    return NextResponse.json(
      { ok: false, error: "Isi berkas bukan gambar JPG, PNG, atau WEBP yang valid." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const admin = createAdminClient();
  const storagePath = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${detected.ext}`;

  const { error: uploadError } = await admin.storage
    .from("public-assets")
    .upload(storagePath, Buffer.from(bytes), {
      contentType: detected.mime,
      upsert: false,
    });

  if (uploadError) {
    return NextResponse.json(
      { ok: false, error: `Gagal mengunggah gambar: ${uploadError.message}` },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  const { data: publicUrlData } = admin.storage
    .from("public-assets")
    .getPublicUrl(storagePath);

  return NextResponse.json(
    {
      ok: true,
      path: storagePath,
      url: publicUrlData.publicUrl,
    },
    { status: 201, headers: NO_STORE_HEADERS }
  );
}
