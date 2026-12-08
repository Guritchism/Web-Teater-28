"use client";

import { useMemo, useRef, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { TEAM_DIMENSIONS } from "@/data/organization";
import type { AdminContentData } from "@/lib/queries/admin";
import {
  MAX_PUBLIC_ASSET_BYTES,
  slugifyText,
  type PublicAssetFolder,
} from "@/lib/validations/admin";
import {
  compressImageIfNeeded,
  formatFileSizeMb,
} from "@/lib/utils/image-compress";
import { detectPhotoFaceFocus } from "@/lib/utils/face-focus";
import { formatShortDateWib } from "@/lib/utils/format";
import type {
  Announcement,
  Production,
  ProgramCategory,
  TeamDimension,
  TeamEntryType,
  TeamMember,
} from "@/types/database";

interface ContentManagerClientProps {
  initialData: AdminContentData;
}

type ContentTab = "team" | "vision" | "productions" | "announcements" | "sync";

const PROGRAM_CATEGORY_LABELS: Record<ProgramCategory, string> = {
  "pentas-keliling": "Pentas Keliling",
  resital: "Resital",
  sme: "SME",
  bst: "BST",
  lainnya: "Lainnya",
};

/**
 * Menerima ID YouTube mentah (11 karakter) maupun tautan penuh
 * (youtube.com/watch?v=..., youtu.be/..., youtube.com/shorts/...)
 */
function extractYoutubeVideoId(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;

  try {
    const parsed = new URL(trimmed);
    const vParam = parsed.searchParams.get("v");
    if (vParam && /^[a-zA-Z0-9_-]{11}$/.test(vParam)) return vParam;

    const segments = parsed.pathname.split("/").filter(Boolean);
    const last = segments[segments.length - 1] ?? "";
    if (/^[a-zA-Z0-9_-]{11}$/.test(last)) return last;
  } catch {
    // Kembalikan apa adanya agar validasi server memberi pesan jelas
  }
  return trimmed;
}

function getDimensionLabel(key: TeamDimension): string {
  return TEAM_DIMENSIONS.find((d) => d.key === key)?.label ?? key;
}

export function ContentManagerClient({
  initialData,
}: ContentManagerClientProps) {
  const router = useRouter();
  const { productions, teamMembers, announcements, visionMission } = initialData;

  const [activeTab, setActiveTab] = useState<ContentTab>("team");

  // State Visi, Misi & Periode Kepengurusan
  const [orgPeriod, setOrgPeriod] = useState(visionMission.organization_period);
  const [visionText, setVisionText] = useState(visionMission.vision_text);
  const [missionItems, setMissionItems] = useState<string[]>(
    visionMission.mission_items.length > 0
      ? visionMission.mission_items
      : [""]
  );
  const [isSavingVision, setIsSavingVision] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "error" | "success";
    message: string;
  } | null>(null);

  const memberFormRef = useRef<HTMLFormElement | null>(null);
  const prodFormRef = useRef<HTMLFormElement | null>(null);
  const annFormRef = useRef<HTMLFormElement | null>(null);

  // Filter tab Kepengurusan
  const [selectedDimensionFilter, setSelectedDimensionFilter] = useState<
    "all" | TeamDimension
  >("all");
  const [teamSearch, setTeamSearch] = useState("");

  // Filter tab Arsip Karya
  const [prodCategoryFilter, setProdCategoryFilter] = useState<
    "all" | ProgramCategory
  >("all");
  const [prodSearch, setProdSearch] = useState("");

  // State Sinkronisasi Manual Drive & YouTube
  const [syncingTarget, setSyncingTarget] = useState<
    "bank-naskah" | "youtube-playlists" | null
  >(null);
  const [syncLog, setSyncLog] = useState<{
    drive?: { message: string; syncedAt: string };
    youtube?: { message: string; syncedAt: string };
  }>({});

  // Form Arsip Karya (productions)
  const [showProdForm, setShowProdForm] = useState(false);
  const [prodId, setProdId] = useState<string | null>(null);
  const [prodTitle, setProdTitle] = useState("");
  const [prodSlug, setProdSlug] = useState("");
  const [prodYear, setProdYear] = useState("2025");
  const [prodCategory, setProdCategory] =
    useState<ProgramCategory>("pentas-keliling");
  const [prodSynopsis, setProdSynopsis] = useState("");
  const [prodDirector, setProdDirector] = useState("");
  const [prodWriter, setProdWriter] = useState("");
  const [prodPosterUrl, setProdPosterUrl] = useState("");
  const [prodDocsText, setProdDocsText] = useState("");
  const [prodYoutubeInput, setProdYoutubeInput] = useState("");
  const [prodFeatured, setProdFeatured] = useState(false);
  const [isSavingProd, setIsSavingProd] = useState(false);

  // Form Kepengurusan (team_members)
  const [showMemberForm, setShowMemberForm] = useState(false);
  const [memberId, setMemberId] = useState<string | null>(null);
  const [memberEntryType, setMemberEntryType] =
    useState<TeamEntryType>("individual");
  const [memberName, setMemberName] = useState("");
  const [memberRole, setMemberRole] = useState("");
  const [memberGroupNamesText, setMemberGroupNamesText] = useState("");
  const [memberDimension, setMemberDimension] = useState<TeamDimension>("inti");
  const [memberPhotoUrl, setMemberPhotoUrl] = useState("");
  const [memberFocusX, setMemberFocusX] = useState(50);
  const [memberFocusY, setMemberFocusY] = useState(22);
  const [isDetectingFace, setIsDetectingFace] = useState(false);
  const [faceFocusHint, setFaceFocusHint] = useState<string | null>(null);
  const [memberOrder, setMemberOrder] = useState("1");
  const [memberPeriod, setMemberPeriod] = useState("2025/2026");
  const [isSavingMember, setIsSavingMember] = useState(false);

  // Form Pengumuman (announcements)
  const [showAnnForm, setShowAnnForm] = useState(false);
  const [annId, setAnnId] = useState<string | null>(null);
  const [annTitle, setAnnTitle] = useState("");
  const [annSummary, setAnnSummary] = useState("");
  const [annBody, setAnnBody] = useState("");
  const [annImageUrl, setAnnImageUrl] = useState("");
  const [annActive, setAnnActive] = useState(true);
  const [isSavingAnn, setIsSavingAnn] = useState(false);

  const [isUploading, setIsUploading] = useState(false);

  const uploadContentImage = async (
    file: File,
    folder: PublicAssetFolder = "content"
  ): Promise<string | null> => {
    setIsUploading(true);
    try {
      let fileToUpload = file;
      const shouldAutoCompress =
        folder !== "posters" && folder !== "documentation";

      if (shouldAutoCompress && file.size > MAX_PUBLIC_ASSET_BYTES) {
        const result = await compressImageIfNeeded(file, {
          maxBytes: MAX_PUBLIC_ASSET_BYTES,
        });
        fileToUpload = result.file;
        if (result.compressed) {
          setFeedback({
            type: "success",
            message: `Foto otomatis dikompres dari ${formatFileSizeMb(result.originalSize)} menjadi ${formatFileSizeMb(result.finalSize)}.`,
          });
        }
      }

      const fd = new FormData();
      fd.append("folder", folder);
      fd.append("file", fileToUpload);
      const res = await fetch("/api/admin/upload-asset", {
        method: "POST",
        body: fd,
      });
      const json = (await res.json()) as {
        ok: boolean;
        url?: string;
        error?: string;
      };
      if (!res.ok || !json.ok || !json.url) {
        setFeedback({
          type: "error",
          message: json.error ?? "Gagal mengunggah gambar.",
        });
        return null;
      }
      return json.url;
    } catch (err) {
      setFeedback({
        type: "error",
        message:
          err instanceof Error
            ? err.message
            : "Gagal memproses gambar sebelum diunggah.",
      });
      return null;
    } finally {
      setIsUploading(false);
    }
  };

  // --- Data Terkelompok per Dimensi ---
  const dimensionCounts = useMemo(() => {
    const counts: Record<TeamDimension, number> = {
      inti: 0,
      sastra: 0,
      musik: 0,
      pementasan: 0,
      jaringan: 0,
    };
    for (const m of teamMembers) {
      if (m.dimension in counts) {
        counts[m.dimension] += 1;
      }
    }
    return counts;
  }, [teamMembers]);

  const groupedDimensions = useMemo(() => {
    const q = teamSearch.trim().toLowerCase();
    return TEAM_DIMENSIONS.filter(
      (dim) =>
        selectedDimensionFilter === "all" ||
        dim.key === selectedDimensionFilter
    ).map((dim) => {
      const members = teamMembers
        .filter((m) => m.dimension === dim.key)
        .filter((m) => {
          if (!q) return true;
          return (
            m.name.toLowerCase().includes(q) ||
            m.role_title.toLowerCase().includes(q) ||
            m.period_label.toLowerCase().includes(q) ||
            m.group_members.some((gm) => gm.toLowerCase().includes(q))
          );
        })
        .sort(
          (a, b) =>
            a.display_order - b.display_order || a.name.localeCompare(b.name)
        );
      return { dimension: dim, members };
    });
  }, [teamMembers, selectedDimensionFilter, teamSearch]);

  const filteredProductions = useMemo(() => {
    const q = prodSearch.trim().toLowerCase();
    return productions.filter((prod) => {
      if (
        prodCategoryFilter !== "all" &&
        prod.program_category !== prodCategoryFilter
      ) {
        return false;
      }
      if (!q) return true;
      const director =
        typeof prod.credits?.sutradara === "string"
          ? prod.credits.sutradara
          : "";
      return (
        prod.title.toLowerCase().includes(q) ||
        String(prod.year).includes(q) ||
        director.toLowerCase().includes(q)
      );
    });
  }, [productions, prodCategoryFilter, prodSearch]);

  const handleSync = async (target: "bank-naskah" | "youtube-playlists") => {
    setSyncingTarget(target);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        message?: string;
        syncedAt?: string;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        setFeedback({
          type: "error",
          message: json.error ?? "Gagal memperbarui data.",
        });
      } else {
        const msg = json.message ?? "Pembaruan selesai.";
        const syncedAt = json.syncedAt ?? new Date().toISOString();
        setSyncLog((prev) =>
          target === "bank-naskah"
            ? { ...prev, drive: { message: msg, syncedAt } }
            : { ...prev, youtube: { message: msg, syncedAt } }
        );
        setFeedback({ type: "success", message: msg });
      }
    } finally {
      setSyncingTarget(null);
    }
  };

  // --- Handlers Visi & Misi ---
  const handleMissionChange = (index: number, value: string) => {
    setMissionItems((prev) => {
      const next = [...prev];
      next[index] = value;
      return next;
    });
  };

  const handleAddMission = () => {
    setMissionItems((prev) => [...prev, ""]);
  };

  const handleRemoveMission = (index: number) => {
    setMissionItems((prev) =>
      prev.length <= 1 ? prev : prev.filter((_, idx) => idx !== index)
    );
  };

  const handleSaveVisionMission = async (
    e: React.FormEvent<HTMLFormElement>
  ) => {
    e.preventDefault();
    const cleanMissions = missionItems.map((m) => m.trim()).filter(Boolean);
    if (cleanMissions.length === 0) {
      setFeedback({
        type: "error",
        message: "Isi minimal 1 poin misi sebelum menyimpan.",
      });
      return;
    }

    setIsSavingVision(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/content/vision-mission", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organization_period: orgPeriod.trim(),
          vision_text: visionText.trim(),
          mission_items: cleanMissions,
        }),
      });
      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setFeedback({
          type: "error",
          message: json.error ?? "Gagal menyimpan Visi & Misi.",
        });
      } else {
        setMissionItems(cleanMissions);
        setFeedback({
          type: "success",
          message: `Visi & Misi periode ${orgPeriod.trim()} berhasil diperbarui dan langsung tampil di halaman Tentang.`,
        });
        router.refresh();
      }
    } catch {
      setFeedback({
        type: "error",
        message: "Koneksi terputus saat menyimpan Visi & Misi.",
      });
    } finally {
      setIsSavingVision(false);
    }
  };

  // --- Handlers Team ---
  const getNextOrderForDimension = (dim: TeamDimension): number => {
    const orders = teamMembers
      .filter((m) => m.dimension === dim)
      .map((m) => m.display_order);
    return orders.length > 0 ? Math.max(...orders) + 1 : 1;
  };

  const openCreateMember = (
    presetDimension?: TeamDimension,
    presetType: TeamEntryType = "individual"
  ) => {
    const targetDim =
      presetDimension ??
      (selectedDimensionFilter !== "all" ? selectedDimensionFilter : "inti");
    setMemberId(null);
    setMemberEntryType(presetType);
    setMemberName("");
    setMemberRole(
      presetType === "group"
        ? `Anggota ${getDimensionLabel(targetDim)}`
        : ""
    );
    setMemberGroupNamesText("");
    setMemberDimension(targetDim);
    setMemberPhotoUrl("");
    setMemberFocusX(50);
    setMemberFocusY(presetType === "group" ? 35 : 22);
    setFaceFocusHint(null);
    setMemberOrder(String(getNextOrderForDimension(targetDim)));
    setMemberPeriod(orgPeriod || teamMembers[0]?.period_label || "2025/2026");
    setShowMemberForm(true);
    setFeedback(null);
    window.setTimeout(() => {
      memberFormRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, 50);
  };

  const loadMemberForEdit = (m: TeamMember) => {
    setMemberId(m.id);
    setMemberEntryType(m.entry_type === "group" ? "group" : "individual");
    setMemberName(m.name);
    setMemberRole(m.role_title);
    setMemberGroupNamesText((m.group_members ?? []).join("\n"));
    setMemberDimension(m.dimension);
    setMemberPhotoUrl(m.photo_url ?? "");
    setMemberFocusX(m.photo_focus_x ?? 50);
    setMemberFocusY(m.photo_focus_y ?? (m.entry_type === "group" ? 35 : 22));
    setFaceFocusHint(null);
    setMemberOrder(String(m.display_order));
    setMemberPeriod(m.period_label);
    setShowMemberForm(true);
    setFeedback(null);
    window.setTimeout(() => {
      memberFormRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, 50);
  };

  const runFaceDetection = async (
    source: File | string,
    entryType: TeamEntryType
  ) => {
    setIsDetectingFace(true);
    try {
      const detected = await detectPhotoFaceFocus(source, entryType);
      setMemberFocusX(detected.x);
      setMemberFocusY(detected.y);
      if (detected.method === "native-face-detector") {
        setFaceFocusHint(
          detected.facesCount > 1
            ? `${detected.facesCount} wajah terdeteksi otomatis, framing disesuaikan untuk seluruh anggota.`
            : "Wajah terdeteksi otomatis, posisi framing sudah diarahkan tepat ke wajah."
        );
      } else if (detected.method === "portrait-saliency") {
        setFaceFocusHint(
          "Titik wajah diperkirakan otomatis, klik pada foto pratinjau bila ingin menggeser manual."
        );
      } else {
        setFaceFocusHint(
          "Menggunakan posisi default atas-tengah, klik langsung pada foto untuk menggeser titik fokus."
        );
      }
    } finally {
      setIsDetectingFace(false);
    }
  };

  const handleManualFocusClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = Math.min(
      100,
      Math.max(0, Math.round(((e.clientX - rect.left) / rect.width) * 100))
    );
    const y = Math.min(
      100,
      Math.max(0, Math.round(((e.clientY - rect.top) / rect.height) * 100))
    );
    setMemberFocusX(x);
    setMemberFocusY(y);
    setFaceFocusHint(`Titik fokus diatur manual ke (${x}%, ${y}%).`);
  };

  const handleSaveMember = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsSavingMember(true);
    setFeedback(null);

    const parsedGroupMembers =
      memberEntryType === "group"
        ? Array.from(
            new Set(
              memberGroupNamesText
                .split(/[\n,]+/)
                .map((s) => s.trim())
                .filter(Boolean)
            )
          )
        : [];

    try {
      const isEdit = Boolean(memberId);
      const res = await fetch(
        isEdit
          ? `/api/admin/content/team/${memberId}`
          : "/api/admin/content/team",
        {
          method: isEdit ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: memberName,
            role_title: memberRole,
            dimension: memberDimension,
            entry_type: memberEntryType,
            group_members: parsedGroupMembers,
            photo_url: memberPhotoUrl || null,
            photo_focus_x: memberFocusX,
            photo_focus_y: memberFocusY,
            display_order: Number(memberOrder) || 0,
            period_label: memberPeriod,
          }),
        }
      );

      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setFeedback({
          type: "error",
          message: json.error ?? "Gagal menyimpan data pengurus.",
        });
      } else {
        setFeedback({
          type: "success",
          message: isEdit
            ? `Data "${memberName}" berhasil diperbarui.`
            : `"${memberName}" ditambahkan ke ${getDimensionLabel(memberDimension)}.`,
        });
        setShowMemberForm(false);
        setMemberId(null);
        router.refresh();
      }
    } finally {
      setIsSavingMember(false);
    }
  };

  const handleDeleteMember = async (m: TeamMember) => {
    if (
      !window.confirm(
        `Hapus "${m.name}" (${m.role_title}) dari ${getDimensionLabel(m.dimension)}?`
      )
    ) {
      return;
    }
    const res = await fetch(`/api/admin/content/team/${m.id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setFeedback({ type: "success", message: `Data "${m.name}" dihapus.` });
      router.refresh();
    }
  };

  // --- Handlers Productions ---
  const openCreateProd = () => {
    setProdId(null);
    setProdTitle("");
    setProdSlug("");
    setProdYear(String(new Date().getFullYear()));
    setProdCategory("pentas-keliling");
    setProdSynopsis("");
    setProdDirector("");
    setProdWriter("");
    setProdPosterUrl("");
    setProdDocsText("");
    setProdYoutubeInput("");
    setProdFeatured(false);
    setShowProdForm(true);
    setFeedback(null);
    window.setTimeout(() => {
      prodFormRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, 50);
  };

  const loadProdForEdit = (prod: Production) => {
    setProdId(prod.id);
    setProdTitle(prod.title);
    setProdSlug(prod.slug);
    setProdYear(String(prod.year));
    setProdCategory(prod.program_category);
    setProdSynopsis(prod.synopsis);
    setProdDirector(
      typeof prod.credits?.sutradara === "string" ? prod.credits.sutradara : ""
    );
    setProdWriter(
      typeof prod.credits?.penulis_naskah === "string"
        ? prod.credits.penulis_naskah
        : ""
    );
    setProdPosterUrl(prod.poster_url ?? "");
    setProdDocsText(prod.documentation_images.join("\n"));
    setProdYoutubeInput(prod.youtube_video_id ?? "");
    setProdFeatured(prod.is_featured);
    setShowProdForm(true);
    setFeedback(null);
    window.setTimeout(() => {
      prodFormRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, 50);
  };

  const handleSaveProduction = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsSavingProd(true);
    setFeedback(null);

    const credits: Record<string, string> = {};
    if (prodDirector.trim()) credits.sutradara = prodDirector.trim();
    if (prodWriter.trim()) credits.penulis_naskah = prodWriter.trim();

    const docImages = Array.from(
      new Set(
        prodDocsText
          .split(/[\n,]+/)
          .map((s) => s.trim())
          .filter(Boolean)
      )
    );
    const computedSlug = prodSlug.trim() || slugifyText(prodTitle);
    const extractedYoutubeId = extractYoutubeVideoId(prodYoutubeInput);

    try {
      const isEdit = Boolean(prodId);
      const res = await fetch(
        isEdit
          ? `/api/admin/content/productions/${prodId}`
          : "/api/admin/content/productions",
        {
          method: isEdit ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: prodTitle,
            slug: computedSlug,
            year: Number(prodYear) || 2025,
            program_category: prodCategory,
            synopsis: prodSynopsis,
            credits,
            poster_url: prodPosterUrl || null,
            documentation_images: docImages,
            youtube_video_id: extractedYoutubeId || null,
            is_featured: prodFeatured,
          }),
        }
      );

      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setFeedback({
          type: "error",
          message: json.error ?? "Gagal menyimpan karya.",
        });
      } else {
        setFeedback({
          type: "success",
          message: isEdit
            ? `Arsip karya "${prodTitle}" diperbarui.`
            : `Karya "${prodTitle}" berhasil ditambahkan.`,
        });
        setShowProdForm(false);
        setProdId(null);
        router.refresh();
      }
    } finally {
      setIsSavingProd(false);
    }
  };

  const handleDeleteProduction = async (prod: Production) => {
    if (!window.confirm(`Hapus arsip karya "${prod.title}"?`)) return;
    const res = await fetch(`/api/admin/content/productions/${prod.id}`, {
      method: "DELETE",
    });
    const json = (await res.json()) as { ok: boolean; error?: string };
    if (!res.ok || !json.ok) {
      setFeedback({
        type: "error",
        message: json.error ?? "Gagal menghapus karya.",
      });
    } else {
      setFeedback({
        type: "success",
        message: `Karya "${prod.title}" dihapus.`,
      });
      router.refresh();
    }
  };

  // --- Handlers Announcements ---
  const openCreateAnn = () => {
    setAnnId(null);
    setAnnTitle("");
    setAnnSummary("");
    setAnnBody("");
    setAnnImageUrl("");
    setAnnActive(true);
    setShowAnnForm(true);
    setFeedback(null);
    window.setTimeout(() => {
      annFormRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, 50);
  };

  const loadAnnForEdit = (a: Announcement) => {
    setAnnId(a.id);
    setAnnTitle(a.title);
    setAnnSummary(a.summary);
    setAnnBody(a.body);
    setAnnImageUrl(a.image_url ?? "");
    setAnnActive(a.is_active);
    setShowAnnForm(true);
    setFeedback(null);
    window.setTimeout(() => {
      annFormRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, 50);
  };

  const handleSaveAnn = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsSavingAnn(true);
    setFeedback(null);

    try {
      const isEdit = Boolean(annId);
      const res = await fetch(
        isEdit
          ? `/api/admin/content/announcements/${annId}`
          : "/api/admin/content/announcements",
        {
          method: isEdit ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: annTitle,
            summary: annSummary,
            body: annBody,
            image_url: annImageUrl || null,
            is_active: annActive,
          }),
        }
      );
      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setFeedback({
          type: "error",
          message: json.error ?? "Gagal menyimpan pengumuman.",
        });
      } else {
        setFeedback({
          type: "success",
          message: isEdit
            ? "Pengumuman berhasil diperbarui."
            : "Pengumuman baru berhasil disimpan.",
        });
        setShowAnnForm(false);
        setAnnId(null);
        router.refresh();
      }
    } finally {
      setIsSavingAnn(false);
    }
  };

  const handleToggleAnnActive = async (a: Announcement) => {
    const res = await fetch(`/api/admin/content/announcements/${a.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_active: !a.is_active }),
    });
    if (res.ok) {
      router.refresh();
    }
  };

  const handleDeleteAnn = async (a: Announcement) => {
    if (!window.confirm(`Hapus pengumuman "${a.title}"?`)) return;
    const res = await fetch(`/api/admin/content/announcements/${a.id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setFeedback({
        type: "success",
        message: `Pengumuman "${a.title}" dihapus.`,
      });
      router.refresh();
    }
  };

  const docImagesCount = prodDocsText
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean).length;

  return (
    <div className="space-y-8">
      {/* 4 Tab Konten Utama */}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-border-subtle">
        <button
          type="button"
          onClick={() => {
            setActiveTab("team");
            setFeedback(null);
          }}
          className={`min-h-[44px] pb-3 text-sm border-b-2 -mb-[1px] transition-colors ${
            activeTab === "team"
              ? "border-accent-red text-text-primary font-medium"
              : "border-transparent text-text-secondary hover:text-accent-red"
          }`}
        >
          Kepengurusan (
          <span className="numeric-tabular">{teamMembers.length}</span>)
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("vision");
            setFeedback(null);
          }}
          className={`min-h-[44px] pb-3 text-sm border-b-2 -mb-[1px] transition-colors ${
            activeTab === "vision"
              ? "border-accent-red text-text-primary font-medium"
              : "border-transparent text-text-secondary hover:text-accent-red"
          }`}
        >
          Visi &amp; Misi
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("productions");
            setFeedback(null);
          }}
          className={`min-h-[44px] pb-3 text-sm border-b-2 -mb-[1px] transition-colors ${
            activeTab === "productions"
              ? "border-accent-red text-text-primary font-medium"
              : "border-transparent text-text-secondary hover:text-accent-red"
          }`}
        >
          Arsip Karya (
          <span className="numeric-tabular">{productions.length}</span>)
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("announcements");
            setFeedback(null);
          }}
          className={`min-h-[44px] pb-3 text-sm border-b-2 -mb-[1px] transition-colors ${
            activeTab === "announcements"
              ? "border-accent-red text-text-primary font-medium"
              : "border-transparent text-text-secondary hover:text-accent-red"
          }`}
        >
          Pengumuman (
          <span className="numeric-tabular">{announcements.length}</span>)
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("sync");
            setFeedback(null);
          }}
          className={`min-h-[44px] pb-3 text-sm border-b-2 -mb-[1px] transition-colors ${
            activeTab === "sync"
              ? "border-accent-red text-text-primary font-medium"
              : "border-transparent text-text-secondary hover:text-accent-red"
          }`}
        >
          Sinkronisasi Drive &amp; YouTube
        </button>
      </div>

      {feedback ? (
        <div
          role="status"
          className={`border p-4 text-sm ${
            feedback.type === "error"
              ? "border-status-error bg-elevated text-text-primary"
              : "border-status-valid bg-elevated text-text-primary"
          }`}
        >
          {feedback.message}
        </div>
      ) : null}

      {/* Tab kepengurusan */}
      {activeTab === "team" ? (
        <div className="space-y-6">
          {/* Baris Cari & Tambah Pengurus */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <input
              type="search"
              value={teamSearch}
              onChange={(e) => setTeamSearch(e.target.value)}
              placeholder="Cari nama atau jabatan pengurus..."
              className="w-full sm:max-w-sm min-h-[44px] px-3.5 bg-elevated border border-border-subtle focus:border-border-strong text-sm text-text-primary placeholder:text-text-muted"
            />
            <button
              type="button"
              onClick={() =>
                showMemberForm ? setShowMemberForm(false) : openCreateMember()
              }
              className={showMemberForm ? "btn-editorial" : "btn-primary-action"}
            >
              {showMemberForm ? "Tutup Form" : "+ Tambah Pengurus"}
            </button>
          </div>

          {/* Filter Pil per Dimensi */}
          <div
            role="group"
            aria-label="Saring pengurus berdasarkan dimensi"
            className="flex flex-wrap items-center gap-2"
          >
            <button
              type="button"
              onClick={() => setSelectedDimensionFilter("all")}
              className={`min-h-[38px] px-3.5 border text-xs font-medium transition-colors ${
                selectedDimensionFilter === "all"
                  ? "border-accent-gold bg-elevated text-accent-gold"
                  : "border-border-subtle bg-surface-alt text-text-secondary hover:text-text-primary"
              }`}
            >
              Semua Dimensi (
              <span className="numeric-tabular">{teamMembers.length}</span>)
            </button>

            {TEAM_DIMENSIONS.map((dim) => {
              const active = selectedDimensionFilter === dim.key;
              return (
                <button
                  key={dim.key}
                  type="button"
                  onClick={() => setSelectedDimensionFilter(dim.key)}
                  className={`min-h-[38px] px-3.5 border text-xs font-medium transition-colors ${
                    active
                      ? "border-accent-gold bg-elevated text-accent-gold"
                      : "border-border-subtle bg-surface-alt text-text-secondary hover:text-text-primary"
                  }`}
                >
                  {dim.label} (
                  <span className="numeric-tabular">
                    {dimensionCounts[dim.key]}
                  </span>
                  )
                </button>
              );
            })}
          </div>

          {/* Form Tambah / Sunting Pengurus (Hanya Muncul Saat Dibutuhkan) */}
          {showMemberForm ? (
            <form
              ref={memberFormRef}
              onSubmit={handleSaveMember}
              className="border border-accent-gold/60 bg-surface-alt p-5 sm:p-6 space-y-5 scroll-mt-24"
            >
              <div className="flex items-center justify-between gap-4 border-b border-border-subtle pb-3">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.1em] text-accent-gold">
                    {getDimensionLabel(memberDimension)}
                  </p>
                  <h3 className="font-display text-2xl text-text-primary">
                    {memberId
                      ? "Sunting Data Pengurus"
                      : memberEntryType === "group"
                        ? "Tambah Foto Kelompok / Bersama"
                        : "Tambah Pengurus Perorangan"}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowMemberForm(false);
                    setMemberId(null);
                  }}
                  className="min-h-[36px] px-3 border border-border-subtle text-xs uppercase tracking-[0.08em] text-text-secondary hover:text-accent-red"
                >
                  Batal
                </button>
              </div>

              {/* Pilihan Jenis Foto: Perorangan (Ketua/Individu) vs Kelompok/Bersama */}
              <div className="space-y-2">
                <p className="text-xs uppercase tracking-[0.08em] text-text-secondary">
                  Format Tampilan Foto *
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setMemberEntryType("individual")}
                    className={`p-3.5 text-left border transition-colors ${
                      memberEntryType === "individual"
                        ? "border-accent-gold bg-elevated text-text-primary"
                        : "border-border-subtle bg-canvas/60 text-text-secondary hover:text-text-primary"
                    }`}
                  >
                    <p className="text-sm font-medium">
                      Foto Perorangan (1 Orang)
                    </p>
                    <p className="text-xs text-text-muted mt-0.5">
                      Khusus Ketua Dimensi, Steering Committee, atau foto
                      individu (potret 3:4).
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setMemberEntryType("group")}
                    className={`p-3.5 text-left border transition-colors ${
                      memberEntryType === "group"
                        ? "border-accent-gold bg-elevated text-text-primary"
                        : "border-border-subtle bg-canvas/60 text-text-secondary hover:text-text-primary"
                    }`}
                  >
                    <p className="text-sm font-medium">
                      Foto Kelompok / Bersama
                    </p>
                    <p className="text-xs text-text-muted mt-0.5">
                      1 foto untuk beberapa orang atau seluruh anggota dimensi
                      (lanskap lebar).
                    </p>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                    {memberEntryType === "group"
                      ? "Judul Kelompok Foto *"
                      : "Nama Lengkap *"}
                  </label>
                  <input
                    type="text"
                    required
                    value={memberName}
                    onChange={(e) => setMemberName(e.target.value)}
                    placeholder={
                      memberEntryType === "group"
                        ? "Contoh: Anggota Dimensi Jaringan"
                        : "Contoh: Raka Pratama"
                    }
                    className="w-full min-h-[44px] px-3 bg-elevated border border-border-subtle text-sm text-text-primary"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                    {memberEntryType === "group"
                      ? "Keterangan / Sub-Bidang *"
                      : "Jabatan *"}
                  </label>
                  <input
                    type="text"
                    required
                    value={memberRole}
                    onChange={(e) => setMemberRole(e.target.value)}
                    placeholder={
                      memberEntryType === "group"
                        ? "Contoh: Seluruh Anggota / Tim Artistik"
                        : "Contoh: Ketua Dimensi / Koordinator"
                    }
                    className="w-full min-h-[44px] px-3 bg-elevated border border-border-subtle text-sm text-text-primary"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                    Dimensi / Kelompok *
                  </label>
                  <select
                    value={memberDimension}
                    onChange={(e) => {
                      const nextDim = e.target.value as TeamDimension;
                      setMemberDimension(nextDim);
                      if (!memberId) {
                        setMemberOrder(String(getNextOrderForDimension(nextDim)));
                      }
                    }}
                    className="w-full min-h-[44px] px-3 bg-elevated border border-border-subtle text-sm text-text-primary"
                  >
                    {TEAM_DIMENSIONS.map((dim) => (
                      <option key={dim.key} value={dim.key}>
                        {dim.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                    Periode Kepengurusan *
                  </label>
                  <input
                    type="text"
                    required
                    value={memberPeriod}
                    onChange={(e) => setMemberPeriod(e.target.value)}
                    placeholder="2025/2026"
                    className="numeric-tabular w-full min-h-[44px] px-3 bg-elevated border border-border-subtle text-sm text-text-primary"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                    Nomor Urut di Dimensi Ini
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={memberOrder}
                    onChange={(e) => setMemberOrder(e.target.value)}
                    className="numeric-tabular w-full min-h-[44px] px-3 bg-elevated border border-border-subtle text-sm text-text-primary"
                  />
                  <p className="text-[11px] text-text-muted">
                    Angka lebih kecil tampil paling atas/kiri.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                    {memberEntryType === "group"
                      ? "Foto Kelompok (Lanskap)"
                      : "Foto Pengurus (Potret 3:4)"}
                  </label>
                  <div className="flex items-center gap-3">
                    <div
                      className={`relative bg-elevated border border-border-subtle shrink-0 overflow-hidden ${
                        memberEntryType === "group"
                          ? "w-16 aspect-[4/3]"
                          : "w-11 aspect-[3/4]"
                      }`}
                    >
                      <Image
                        src={memberPhotoUrl || "/images/placeholder-portrait.svg"}
                        alt="Pratinjau foto pengurus"
                        fill
                        sizes="64px"
                        className="object-cover"
                      />
                    </div>
                    <div className="flex-1 min-w-0 space-y-1">
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        disabled={isUploading || isDetectingFace}
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const [url] = await Promise.all([
                            uploadContentImage(file, "content"),
                            runFaceDetection(file, memberEntryType),
                          ]);
                          if (url) setMemberPhotoUrl(url);
                        }}
                        className="block w-full text-xs text-text-secondary file:mr-2.5 file:min-h-[38px] file:px-3 file:border file:border-border-subtle file:bg-elevated file:text-xs file:text-text-primary cursor-pointer"
                      />
                      {isUploading || isDetectingFace ? (
                        <p className="text-[11px] text-accent-gold">
                          {isDetectingFace
                            ? "Mendeteksi posisi wajah..."
                            : "Mengunggah foto..."}
                        </p>
                      ) : (
                        <p className="text-[11px] text-text-muted">
                          Wajah dideteksi otomatis &amp; foto &gt;5 MB dikompres
                          otomatis.
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Pratinjau Crop & Penyesuaian Titik Fokus Wajah */}
              {memberPhotoUrl ? (
                <div className="border border-border-subtle bg-canvas p-4 sm:p-5 flex flex-col sm:flex-row items-start gap-5">
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={handleManualFocusClick}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setMemberFocusX(50);
                        setMemberFocusY(memberEntryType === "group" ? 35 : 22);
                      }
                    }}
                    title="Klik titik wajah pada foto untuk menggeser framing"
                    className={`relative shrink-0 bg-elevated border border-border-strong overflow-hidden cursor-crosshair select-none ${
                      memberEntryType === "group"
                        ? "w-full sm:w-64 aspect-[16/10]"
                        : "w-36 aspect-[3/4]"
                    }`}
                  >
                    <Image
                      src={memberPhotoUrl}
                      alt="Pratinjau framing wajah"
                      fill
                      sizes="260px"
                      style={{
                        objectPosition: `${memberFocusX}% ${memberFocusY}%`,
                      }}
                      className="object-cover"
                    />
                    <span
                      aria-hidden="true"
                      style={{
                        left: `${memberFocusX}%`,
                        top: `${memberFocusY}%`,
                      }}
                      className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 size-4 rounded-full border-2 border-accent-gold bg-accent-red/50 shadow"
                    />
                  </div>

                  <div className="space-y-3 min-w-0 flex-1">
                    <div className="space-y-1">
                      <p className="text-xs font-medium uppercase tracking-[0.1em] text-accent-gold">
                        Pratinjau Framing Wajah ({memberFocusX}%, {memberFocusY}%)
                      </p>
                      <p className="text-xs text-text-secondary leading-[1.6]">
                        {faceFocusHint ??
                          "Ini adalah hasil pemotongan yang akan tampil di halaman Tentang. Klik langsung di area wajah pada foto di samping bila ingin menggeser posisi fokus."}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isDetectingFace}
                        onClick={() =>
                          void runFaceDetection(memberPhotoUrl, memberEntryType)
                        }
                        className="min-h-[36px] px-3 border border-border-strong bg-elevated text-xs font-medium uppercase tracking-[0.08em] text-text-primary hover:border-accent-gold hover:text-accent-gold disabled:opacity-40"
                      >
                        {isDetectingFace
                          ? "Mendeteksi..."
                          : "Deteksi Wajah Otomatis"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMemberFocusX(50);
                          setMemberFocusY(
                            memberEntryType === "group" ? 35 : 22
                          );
                          setFaceFocusHint("Titik fokus dikembalikan ke default.");
                        }}
                        className="min-h-[36px] px-3 border border-border-subtle text-xs uppercase tracking-[0.08em] text-text-secondary hover:text-text-primary"
                      >
                        Reset Default
                      </button>
                    </div>
                  </div>
                </div>
              ) : null}

              {memberEntryType === "group" ? (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                      Daftar Nama Anggota di Foto Ini (1 Nama per Baris)
                    </label>
                    <span className="numeric-tabular text-xs text-accent-gold">
                      {
                        memberGroupNamesText
                          .split(/[\n,]+/)
                          .map((s) => s.trim())
                          .filter(Boolean).length
                      }{" "}
                      nama
                    </span>
                  </div>
                  <textarea
                    rows={4}
                    value={memberGroupNamesText}
                    onChange={(e) => setMemberGroupNamesText(e.target.value)}
                    placeholder={"Nama anggota 1\nNama anggota 2\nNama anggota 3"}
                    className="w-full p-3 bg-elevated border border-border-subtle focus:border-border-strong text-sm text-text-primary leading-[1.6]"
                  />
                  <p className="text-[11px] text-text-muted">
                    Seluruh nama ini akan tampil rapi di bawah foto kelompok
                    pada halaman Tentang.
                  </p>
                </div>
              ) : null}

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="submit"
                  disabled={isSavingMember || isUploading}
                  className="btn-primary-action"
                >
                  {isSavingMember
                    ? "Menyimpan..."
                    : memberId
                      ? "Simpan Perubahan"
                      : "Simpan Pengurus"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowMemberForm(false);
                    setMemberId(null);
                  }}
                  className="btn-editorial"
                >
                  Batal
                </button>
              </div>
            </form>
          ) : null}

          {/* Daftar Pengurus Dikelompokkan per Dimensi */}
          <div className="space-y-6">
            {groupedDimensions.map(({ dimension, members }) => (
              <section
                key={dimension.key}
                className="border border-border-subtle bg-surface-alt"
              >
                <div className="p-4 sm:p-5 border-b border-border-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2.5">
                      <h3 className="font-display font-medium text-xl sm:text-2xl text-text-primary">
                        {dimension.label}
                      </h3>
                      <span className="numeric-tabular px-2 py-0.5 border border-border-subtle text-[11px] text-accent-gold">
                        {members.length} orang
                      </span>
                    </div>
                    <p className="text-xs text-text-secondary">
                      {dimension.description}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-center">
                    <button
                      type="button"
                      onClick={() => openCreateMember(dimension.key, "individual")}
                      className="min-h-[38px] px-3 border border-border-strong bg-elevated text-xs font-medium uppercase tracking-[0.08em] text-text-primary hover:border-accent-red hover:text-accent-red"
                    >
                      + Perorangan
                    </button>
                    <button
                      type="button"
                      onClick={() => openCreateMember(dimension.key, "group")}
                      className="min-h-[38px] px-3 border border-accent-gold/60 bg-canvas text-xs font-medium uppercase tracking-[0.08em] text-accent-gold hover:border-accent-gold"
                    >
                      + Foto Kelompok
                    </button>
                  </div>
                </div>

                {members.length === 0 ? (
                  <p className="p-5 text-xs text-text-muted">
                    {teamSearch.trim()
                      ? `Tidak ada pengurus yang cocok dengan pencarian "${teamSearch}" di ${dimension.label}.`
                      : `Belum ada anggota di ${dimension.label}.`}
                  </p>
                ) : (
                  <div className="divide-y divide-border-subtle">
                    {members.map((m) => (
                      <div
                        key={m.id}
                        className="p-4 flex items-center justify-between gap-4 hover:bg-elevated/40 transition-colors"
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <span className="numeric-tabular text-xs text-text-muted w-6 shrink-0">
                            #{m.display_order}
                          </span>
                          <div
                            className={`relative bg-elevated border border-border-subtle shrink-0 overflow-hidden ${
                              m.entry_type === "group"
                                ? "w-14 aspect-[4/3]"
                                : "w-10 aspect-[3/4]"
                            }`}
                          >
                            <Image
                              src={m.photo_url || "/images/placeholder-portrait.svg"}
                              alt={m.name}
                              fill
                              sizes="56px"
                              style={{
                                objectPosition: `${m.photo_focus_x ?? 50}% ${m.photo_focus_y ?? 22}%`,
                              }}
                              className="object-cover"
                            />
                          </div>
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-sm font-medium text-text-primary truncate">
                                {m.name}
                              </p>
                              {m.entry_type === "group" ? (
                                <span className="px-1.5 py-0.5 border border-accent-gold/60 text-[10px] uppercase tracking-[0.08em] text-accent-gold shrink-0">
                                  Foto Kelompok
                                  {m.group_members.length > 0
                                    ? ` (${m.group_members.length})`
                                    : ""}
                                </span>
                              ) : null}
                            </div>
                            <p className="text-xs text-text-secondary truncate">
                              {m.role_title} ·{" "}
                              <span className="numeric-tabular text-text-muted">
                                {m.period_label}
                              </span>
                            </p>
                            {m.entry_type === "group" &&
                            m.group_members.length > 0 ? (
                              <p className="text-[11px] text-text-muted line-clamp-1">
                                Anggota: {m.group_members.join(", ")}
                              </p>
                            ) : null}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => loadMemberForEdit(m)}
                            className="min-h-[36px] px-3 border border-border-strong text-xs uppercase tracking-[0.08em] text-text-primary hover:border-accent-red hover:text-accent-red"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteMember(m)}
                            className="min-h-[36px] px-3 border border-border-subtle text-xs uppercase tracking-[0.08em] text-status-error hover:border-status-error"
                          >
                            Hapus
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            ))}
          </div>
        </div>
      ) : null}

      {/* Tab visi dan misi */}
      {activeTab === "vision" ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleSaveVisionMission}
            className="lg:col-span-7 border border-border-subtle bg-surface-alt p-5 sm:p-6 md:p-8 space-y-6"
          >
            <div className="border-b border-border-subtle pb-4 space-y-1">
              <h2 className="font-display font-medium text-2xl text-text-primary">
                Atur Visi &amp; Misi Kepengurusan
              </h2>
              <p className="text-xs text-text-secondary leading-[1.6]">
                Ubah di sini setiap pergantian periode kepengurusan. Perubahan
                langsung tampil pada halaman publik{" "}
                <span className="text-text-primary">/tentang</span>.
              </p>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="vision-period"
                className="block text-xs uppercase tracking-[0.08em] text-text-secondary"
              >
                Periode Kepengurusan Aktif *
              </label>
              <input
                id="vision-period"
                type="text"
                required
                value={orgPeriod}
                onChange={(e) => setOrgPeriod(e.target.value)}
                placeholder="Contoh: 2025/2026"
                className="numeric-tabular w-full max-w-xs min-h-[44px] px-3.5 bg-elevated border border-border-subtle focus:border-border-strong text-sm text-text-primary"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="vision-text"
                className="block text-xs uppercase tracking-[0.08em] text-text-secondary"
              >
                Visi Organisasi *
              </label>
              <textarea
                id="vision-text"
                rows={4}
                required
                value={visionText}
                onChange={(e) => setVisionText(e.target.value)}
                placeholder="Tuliskan visi UKM Teater 28 untuk periode ini..."
                className="w-full p-3.5 bg-elevated border border-border-subtle focus:border-border-strong text-sm text-text-primary leading-[1.6]"
              />
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                  Daftar Poin Misi *
                </label>
                <span className="numeric-tabular text-xs text-text-muted">
                  {missionItems.length} poin
                </span>
              </div>

              <div className="space-y-3">
                {missionItems.map((item, idx) => (
                  <div key={idx} className="flex items-start gap-2.5">
                    <span className="numeric-tabular text-xs font-medium text-accent-gold pt-3 w-6 shrink-0">
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                    <textarea
                      rows={2}
                      required
                      value={item}
                      onChange={(e) => handleMissionChange(idx, e.target.value)}
                      placeholder={`Tuliskan poin misi ke-${idx + 1}...`}
                      aria-label={`Poin misi ke-${idx + 1}`}
                      className="flex-1 p-3 bg-elevated border border-border-subtle focus:border-border-strong text-sm text-text-primary leading-[1.55]"
                    />
                    <button
                      type="button"
                      disabled={missionItems.length <= 1}
                      onClick={() => handleRemoveMission(idx)}
                      className="min-h-[40px] px-3 border border-border-subtle text-xs uppercase tracking-[0.08em] text-status-error hover:border-status-error disabled:opacity-30 shrink-0"
                    >
                      Hapus
                    </button>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={handleAddMission}
                disabled={missionItems.length >= 15}
                className="min-h-[40px] px-3.5 border border-dashed border-border-strong text-xs font-medium uppercase tracking-[0.08em] text-text-secondary hover:border-accent-gold hover:text-accent-gold disabled:opacity-40"
              >
                + Tambah Poin Misi
              </button>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={isSavingVision}
                className="btn-primary-action"
              >
                {isSavingVision ? "Menyimpan..." : "Simpan Visi & Misi"}
              </button>
            </div>
          </form>

          {/* Pratinjau Langsung Tampilan Halaman Tentang */}
          <aside className="lg:col-span-5 border border-border-subtle bg-canvas p-5 sm:p-6 space-y-6">
            <div className="border-b border-border-subtle pb-3 space-y-1">
              <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-accent-gold">
                Pratinjau Halaman Tentang
              </p>
              <p className="numeric-tabular text-xs text-text-muted">
                Periode {orgPeriod.trim() || "-"}
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-accent-gold">
                Visi
              </p>
              <p className="font-display italic text-xl leading-[1.4] text-text-primary">
                “{visionText.trim() || "Visi belum diisi..."}”
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-accent-gold">
                Misi
              </p>
              <ol className="divide-y divide-border-subtle border-y border-border-subtle">
                {missionItems
                  .map((m) => m.trim())
                  .filter(Boolean)
                  .map((m, idx) => (
                    <li
                      key={idx}
                      className="py-3 flex items-baseline gap-3 text-xs sm:text-sm text-text-secondary leading-[1.6]"
                    >
                      <span className="numeric-tabular text-[11px] text-accent-gold shrink-0">
                        {String(idx + 1).padStart(2, "0")}
                      </span>
                      <span>{m}</span>
                    </li>
                  ))}
              </ol>
            </div>
          </aside>
        </div>
      ) : null}

      {/* Tab arsip karya */}
      {activeTab === "productions" ? (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <input
              type="search"
              value={prodSearch}
              onChange={(e) => setProdSearch(e.target.value)}
              placeholder="Cari judul karya, tahun, atau sutradara..."
              className="w-full sm:max-w-sm min-h-[44px] px-3.5 bg-elevated border border-border-subtle focus:border-border-strong text-sm text-text-primary placeholder:text-text-muted"
            />
            <button
              type="button"
              onClick={() =>
                showProdForm ? setShowProdForm(false) : openCreateProd()
              }
              className={showProdForm ? "btn-editorial" : "btn-primary-action"}
            >
              {showProdForm ? "Tutup Form" : "+ Tambah Karya Baru"}
            </button>
          </div>

          {/* Filter Program */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setProdCategoryFilter("all")}
              className={`min-h-[36px] px-3 border text-xs font-medium transition-colors ${
                prodCategoryFilter === "all"
                  ? "border-accent-gold bg-elevated text-accent-gold"
                  : "border-border-subtle bg-surface-alt text-text-secondary hover:text-text-primary"
              }`}
            >
              Semua Program ({productions.length})
            </button>
            {(Object.keys(PROGRAM_CATEGORY_LABELS) as ProgramCategory[]).map(
              (cat) => {
                const count = productions.filter(
                  (p) => p.program_category === cat
                ).length;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setProdCategoryFilter(cat)}
                    className={`min-h-[36px] px-3 border text-xs font-medium transition-colors ${
                      prodCategoryFilter === cat
                        ? "border-accent-gold bg-elevated text-accent-gold"
                        : "border-border-subtle bg-surface-alt text-text-secondary hover:text-text-primary"
                    }`}
                  >
                    {PROGRAM_CATEGORY_LABELS[cat]} (
                    <span className="numeric-tabular">{count}</span>)
                  </button>
                );
              }
            )}
          </div>

          {showProdForm ? (
            <form
              ref={prodFormRef}
              onSubmit={handleSaveProduction}
              className="border border-accent-gold/60 bg-surface-alt p-5 sm:p-6 space-y-5 scroll-mt-24"
            >
              <div className="flex items-center justify-between border-b border-border-subtle pb-3">
                <h3 className="font-display text-2xl text-text-primary">
                  {prodId ? "Sunting Arsip Karya" : "Tambah Arsip Karya Baru"}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setShowProdForm(false);
                    setProdId(null);
                  }}
                  className="min-h-[36px] px-3 border border-border-subtle text-xs uppercase tracking-[0.08em] text-text-secondary hover:text-accent-red"
                >
                  Batal
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                    Judul Lakon / Karya *
                  </label>
                  <input
                    type="text"
                    required
                    value={prodTitle}
                    onChange={(e) => {
                      const val = e.target.value;
                      setProdTitle(val);
                      if (!prodId) setProdSlug(slugifyText(val));
                    }}
                    placeholder="Contoh: SOBRAT"
                    className="w-full min-h-[44px] px-3 bg-elevated border border-border-subtle text-sm text-text-primary"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                      Tahun *
                    </label>
                    <input
                      type="number"
                      min={1990}
                      max={2100}
                      required
                      value={prodYear}
                      onChange={(e) => setProdYear(e.target.value)}
                      className="numeric-tabular w-full min-h-[44px] px-3 bg-elevated border border-border-subtle text-sm text-text-primary"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                      Program *
                    </label>
                    <select
                      value={prodCategory}
                      onChange={(e) =>
                        setProdCategory(e.target.value as ProgramCategory)
                      }
                      className="w-full min-h-[44px] px-3 bg-elevated border border-border-subtle text-sm text-text-primary"
                    >
                      {(
                        Object.keys(
                          PROGRAM_CATEGORY_LABELS
                        ) as ProgramCategory[]
                      ).map((cat) => (
                        <option key={cat} value={cat}>
                          {PROGRAM_CATEGORY_LABELS[cat]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                    Sutradara
                  </label>
                  <input
                    type="text"
                    value={prodDirector}
                    onChange={(e) => setProdDirector(e.target.value)}
                    placeholder="Nama sutradara"
                    className="w-full min-h-[44px] px-3 bg-elevated border border-border-subtle text-sm text-text-primary"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                    Penulis Naskah
                  </label>
                  <input
                    type="text"
                    value={prodWriter}
                    onChange={(e) => setProdWriter(e.target.value)}
                    placeholder="Nama penulis naskah"
                    className="w-full min-h-[44px] px-3 bg-elevated border border-border-subtle text-sm text-text-primary"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                    Poster Utama
                  </label>
                  <div className="flex items-center gap-3">
                    {prodPosterUrl ? (
                      <div className="relative w-12 aspect-[4/5] bg-elevated border border-border-subtle shrink-0 overflow-hidden">
                        <Image
                          src={prodPosterUrl}
                          alt="Pratinjau poster"
                          fill
                          sizes="48px"
                          className="object-cover"
                        />
                      </div>
                    ) : null}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={isUploading}
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const url = await uploadContentImage(file, "posters");
                        if (url) setProdPosterUrl(url);
                      }}
                      className="block w-full text-xs text-text-secondary file:mr-3 file:min-h-[40px] file:px-3 file:border file:border-border-subtle file:bg-elevated file:text-xs file:text-text-primary cursor-pointer"
                    />
                  </div>
                  <p className="text-[11px] text-text-muted">
                    Poster beresolusi tinggi boleh di atas 5 MB (maks. 20 MB).
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                    Link Video YouTube (Opsional)
                  </label>
                  <input
                    type="text"
                    value={prodYoutubeInput}
                    onChange={(e) => setProdYoutubeInput(e.target.value)}
                    placeholder="Tempel link YouTube penuh atau ID video"
                    className="w-full min-h-[44px] px-3 bg-elevated border border-border-subtle text-sm text-text-primary placeholder:text-text-muted"
                  />
                  <p className="text-[11px] text-text-muted">
                    Bisa langsung tempel tautan `https://youtu.be/...` atau
                    `https://youtube.com/watch?v=...`
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                    Unggah Foto Dokumentasi Pementasan (Bisa Pilih Banyak)
                  </label>
                  <span className="numeric-tabular text-xs text-accent-gold">
                    {docImagesCount} foto tersimpan
                  </span>
                </div>
                <input
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp"
                  disabled={isUploading}
                  onChange={async (e) => {
                    const files = Array.from(e.target.files ?? []);
                    for (const file of files) {
                      const url = await uploadContentImage(file, "documentation");
                      if (url) {
                        setProdDocsText((prev) =>
                          prev ? `${prev}\n${url}` : url
                        );
                      }
                    }
                  }}
                  className="block w-full text-xs text-text-secondary file:mr-3 file:min-h-[40px] file:px-3 file:border file:border-border-subtle file:bg-elevated file:text-xs file:text-text-primary cursor-pointer"
                />
                <p className="text-[11px] text-text-muted">
                  Foto dokumentasi panggung boleh di atas 5 MB (maks. 20 MB per foto).
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                  Sinopsis Singkat
                </label>
                <textarea
                  rows={3}
                  value={prodSynopsis}
                  onChange={(e) => setProdSynopsis(e.target.value)}
                  className="w-full p-3 bg-elevated border border-border-subtle text-sm text-text-primary"
                />
              </div>

              <label className="flex items-center gap-3 text-sm text-text-primary cursor-pointer">
                <input
                  type="checkbox"
                  checked={prodFeatured}
                  onChange={(e) => setProdFeatured(e.target.checked)}
                  className="size-4 accent-accent-red"
                />
                <span>Tandai sebagai Karya Unggulan</span>
              </label>

              <details className="border border-border-subtle bg-canvas/60 p-4">
                <summary className="cursor-pointer text-xs font-medium uppercase tracking-[0.08em] text-text-secondary select-none">
                  Opsi Tambahan (Alamat Link &amp; Daftar URL Foto)
                </summary>
                <div className="space-y-4 pt-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                      Alamat Halaman (/karya/...)
                    </label>
                    <input
                      type="text"
                      value={prodSlug}
                      onChange={(e) => setProdSlug(e.target.value)}
                      className="w-full min-h-[42px] px-3 bg-elevated border border-border-subtle text-sm text-text-primary"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                      Daftar URL Foto Dokumentasi (1 per baris)
                    </label>
                    <textarea
                      rows={3}
                      value={prodDocsText}
                      onChange={(e) => setProdDocsText(e.target.value)}
                      className="w-full p-3 bg-elevated border border-border-subtle text-xs text-text-primary"
                    />
                  </div>
                </div>
              </details>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="submit"
                  disabled={isSavingProd || isUploading}
                  className="btn-primary-action"
                >
                  {isSavingProd
                    ? "Menyimpan..."
                    : prodId
                      ? "Simpan Perubahan"
                      : "Simpan Karya"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowProdForm(false);
                    setProdId(null);
                  }}
                  className="btn-editorial"
                >
                  Batal
                </button>
              </div>
            </form>
          ) : null}

          <div className="divide-y divide-border-subtle border border-border-subtle bg-surface-alt">
            {filteredProductions.length === 0 ? (
              <p className="p-6 text-sm text-text-secondary text-center">
                Tidak ada karya yang cocok dengan pencarian/filter ini.
              </p>
            ) : (
              filteredProductions.map((prod) => (
                <div
                  key={prod.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-elevated/40 transition-colors"
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="relative w-12 aspect-[4/5] bg-elevated border border-border-subtle shrink-0 overflow-hidden">
                      <Image
                        src={prod.poster_url || "/images/placeholder-portrait.svg"}
                        alt={prod.title}
                        fill
                        sizes="48px"
                        className="object-cover"
                      />
                    </div>
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="numeric-tabular text-accent-gold font-medium">
                          {prod.year}
                        </span>
                        <span className="text-text-muted">
                          · {PROGRAM_CATEGORY_LABELS[prod.program_category]}
                        </span>
                        {prod.is_featured ? (
                          <span className="text-status-valid">· Unggulan</span>
                        ) : null}
                      </div>
                      <p className="font-display text-xl text-text-primary truncate">
                        {prod.title}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => loadProdForEdit(prod)}
                      className="min-h-[38px] px-3 border border-border-strong text-xs uppercase tracking-[0.08em] text-text-primary hover:border-accent-red hover:text-accent-red"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteProduction(prod)}
                      className="min-h-[38px] px-3 border border-border-subtle text-xs uppercase tracking-[0.08em] text-status-error hover:border-status-error"
                    >
                      Hapus
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      ) : null}

      {/* Tab pengumuman */}
      {activeTab === "announcements" ? (
        <div className="space-y-6">
          <div className="flex items-center justify-between gap-4">
            <p className="text-xs text-text-secondary">
              Simpan catatan atau pengumuman kegiatan organisasi.
            </p>
            <button
              type="button"
              onClick={() =>
                showAnnForm ? setShowAnnForm(false) : openCreateAnn()
              }
              className={showAnnForm ? "btn-editorial" : "btn-primary-action"}
            >
              {showAnnForm ? "Tutup Form" : "+ Buat Pengumuman"}
            </button>
          </div>

          {showAnnForm ? (
            <form
              ref={annFormRef}
              onSubmit={handleSaveAnn}
              className="border border-accent-gold/60 bg-surface-alt p-5 sm:p-6 space-y-5 scroll-mt-24"
            >
              <div className="flex items-center justify-between border-b border-border-subtle pb-3">
                <h3 className="font-display text-2xl text-text-primary">
                  {annId ? "Sunting Pengumuman" : "Buat Pengumuman Baru"}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setShowAnnForm(false);
                    setAnnId(null);
                  }}
                  className="min-h-[36px] px-3 border border-border-subtle text-xs uppercase tracking-[0.08em] text-text-secondary hover:text-accent-red"
                >
                  Batal
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                    Judul Pengumuman *
                  </label>
                  <input
                    type="text"
                    required
                    value={annTitle}
                    onChange={(e) => setAnnTitle(e.target.value)}
                    className="w-full min-h-[44px] px-3 bg-elevated border border-border-subtle text-sm text-text-primary"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                    Gambar Lampiran (Opsional)
                  </label>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={isUploading}
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const url = await uploadContentImage(file);
                      if (url) setAnnImageUrl(url);
                    }}
                    className="block w-full text-xs text-text-secondary file:mr-3 file:min-h-[40px] file:px-3 file:border file:border-border-subtle file:bg-elevated file:text-xs file:text-text-primary cursor-pointer"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                  Ringkasan Singkat *
                </label>
                <input
                  type="text"
                  required
                  value={annSummary}
                  onChange={(e) => setAnnSummary(e.target.value)}
                  className="w-full min-h-[44px] px-3 bg-elevated border border-border-subtle text-sm text-text-primary"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs uppercase tracking-[0.08em] text-text-secondary">
                  Isi Lengkap *
                </label>
                <textarea
                  rows={4}
                  required
                  value={annBody}
                  onChange={(e) => setAnnBody(e.target.value)}
                  className="w-full p-3 bg-elevated border border-border-subtle text-sm text-text-primary"
                />
              </div>

              <label className="flex items-center gap-3 text-sm text-text-primary cursor-pointer">
                <input
                  type="checkbox"
                  checked={annActive}
                  onChange={(e) => setAnnActive(e.target.checked)}
                  className="size-4 accent-accent-red"
                />
                <span>Status Aktif</span>
              </label>

              <button
                type="submit"
                disabled={isSavingAnn || isUploading}
                className="btn-primary-action"
              >
                {isSavingAnn
                  ? "Menyimpan..."
                  : annId
                    ? "Simpan Perubahan"
                    : "Terbitkan Pengumuman"}
              </button>
            </form>
          ) : null}

          <div className="divide-y divide-border-subtle border border-border-subtle bg-surface-alt">
            {announcements.length === 0 ? (
              <p className="p-6 text-sm text-text-secondary text-center">
                Belum ada pengumuman yang dibuat.
              </p>
            ) : (
              announcements.map((a) => (
                <div
                  key={a.id}
                  className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2.5 text-xs">
                      <span className="numeric-tabular text-text-muted">
                        {formatShortDateWib(a.published_at)}
                      </span>
                      <span
                        className={`uppercase tracking-[0.08em] ${
                          a.is_active ? "text-status-valid" : "text-text-muted"
                        }`}
                      >
                        · {a.is_active ? "Aktif" : "Disembunyikan"}
                      </span>
                    </div>
                    <p className="font-display text-xl text-text-primary">
                      {a.title}
                    </p>
                    <p className="text-xs text-text-secondary">{a.summary}</p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggleAnnActive(a)}
                      className="min-h-[36px] px-3 border border-border-subtle text-xs uppercase tracking-[0.08em] text-text-secondary hover:text-text-primary"
                    >
                      {a.is_active ? "Sembunyikan" : "Aktifkan"}
                    </button>
                    <button
                      type="button"
                      onClick={() => loadAnnForEdit(a)}
                      className="min-h-[36px] px-3 border border-border-strong text-xs uppercase tracking-[0.08em] text-text-primary"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteAnn(a)}
                      className="min-h-[36px] px-3 border border-border-subtle text-xs uppercase tracking-[0.08em] text-status-error"
                    >
                      Hapus
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      ) : null}

      {/* Tab sinkronisasi Drive dan YouTube */}
      {activeTab === "sync" ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="border border-border-subtle bg-surface-alt p-6 flex flex-col justify-between gap-5">
            <div className="space-y-2">
              <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-accent-gold">
                Google Drive
              </p>
              <h3 className="font-display text-2xl text-text-primary">
                Perbarui Bank Naskah
              </h3>
              <p className="text-sm text-text-secondary leading-[1.6]">
                {syncLog.drive?.message ??
                  "Tekan tombol di bawah setiap kali Anda menambah atau menghapus file PDF naskah di folder Google Drive agar halaman Bank Naskah langsung terbarui."}
              </p>
              {syncLog.drive?.syncedAt ? (
                <p className="numeric-tabular text-xs text-status-valid">
                  Terakhir diperbarui:{" "}
                  {formatShortDateWib(syncLog.drive.syncedAt)}
                </p>
              ) : null}
            </div>
            <button
              type="button"
              disabled={syncingTarget === "bank-naskah"}
              onClick={() => handleSync("bank-naskah")}
              className="btn-primary-action w-full"
            >
              {syncingTarget === "bank-naskah"
                ? "Memperbarui Daftar Naskah..."
                : "Perbarui Bank Naskah Sekarang"}
            </button>
          </div>

          <div className="border border-border-subtle bg-surface-alt p-6 flex flex-col justify-between gap-5">
            <div className="space-y-2">
              <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-accent-gold">
                YouTube Resmi Teater 28
              </p>
              <h3 className="font-display text-2xl text-text-primary">
                Perbarui Playlist Pementasan
              </h3>
              <p className="text-sm text-text-secondary leading-[1.6]">
                {syncLog.youtube?.message ??
                  "Tekan tombol di bawah setelah menambahkan video baru ke playlist YouTube UKM Teater 28 agar langsung tampil di beranda."}
              </p>
              {syncLog.youtube?.syncedAt ? (
                <p className="numeric-tabular text-xs text-status-valid">
                  Terakhir diperbarui:{" "}
                  {formatShortDateWib(syncLog.youtube.syncedAt)}
                </p>
              ) : null}
            </div>
            <button
              type="button"
              disabled={syncingTarget === "youtube-playlists"}
              onClick={() => handleSync("youtube-playlists")}
              className="btn-primary-action w-full"
            >
              {syncingTarget === "youtube-playlists"
                ? "Memperbarui Playlist..."
                : "Perbarui Playlist YouTube Sekarang"}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
