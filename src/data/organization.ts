import type { ProgramCategory, TeamDimension } from "@/types/database";

const WP_ASSET_BASE =
  "https://osbmfjhddjiqyqzeyyvt.supabase.co/storage/v1/object/public/public-assets/wp-migration";

export const ORGANIZATION_IDENTITY = {
  name: "UKM Teater 28 Universitas Siliwangi",
  shortName: "UKM Teater 28",
  slogan: "VIVA TEATER, VIVA AKTOR!",
  tagline: "Berkarya sejak 1990",
  motto: "Proses harga mati",
  foundedDate: "28 Oktober 1990",
  foundedYear: 1990,
  secretariat:
    "Gd. Mandala Lantai 2, Pusat Kegiatan Mahasiswa Universitas Siliwangi, Jl. Siliwangi No. 24 Tasikmalaya – 46115",
  email: "ukmteater28@unsil.ac.id",
  humasPhone: "087775240918",
  humasWhatsappUrl: "https://wa.me/6287775240918",
  logoPath: "/images/logo-teater28.png",
  heroVideoPath: "/videos/hero-28.webm",
  heroImagePath: `${WP_ASSET_BASE}/showcase/hero-main.jpg`,
  joinBannerImagePath: `${WP_ASSET_BASE}/showcase/join-banner.jpg`,
  portraitPlaceholderPath: "/images/placeholder-portrait.svg",
  socialLinks: {
    instagram: "https://www.instagram.com/ukmteater28/?hl=id",
    youtube: "https://www.youtube.com/@teater28channel",
    tiktok: "https://www.tiktok.com/@ukmteater28",
  },
} as const;

export const ORGANIZATION_INTRO = {
  eyebrow: "Profil Organisasi",
  headline: "UKM Teater 28",
  paragraphs: [
    "Unit Kegiatan Mahasiswa (UKM) Teater 28 adalah salah satu wadah ekspresi berkesenian yang ada di lingkungan Universitas Siliwangi. UKM Teater 28 sudah ada sejak tahun 1990 tepatnya pada 28 Oktober 1990 dengan berbagai macam kegiatan dan prestasi yang diraih.",
    "UKM Teater 28 bukan hanya fokus sebagai bagian dari kesenian, tetapi sebagai sebuah organisasi, UKM Teater 28 berusaha terus menciptakan iklim kehidupan positif melalui program kerja dan berbagai macam kegiatannya. Di dalam prosesnya, tidak pernah terlepas dari sistem kerja kolektif antar individu yang menjadi satu kekuatan besar bagi UKM Teater 28. Proses harga mati.",
  ],
} as const;

export const STANISLAVSKI_QUOTE = {
  text: "Love the art in yourself, not yourself in the art.",
  translation: "Cintailah seni di dalam dirimu, bukan dirimu di dalam seni.",
  author: "Konstantin Stanislavski",
} as const;

export interface HistoryMilestone {
  year: string;
  title: string;
  description: string;
}

export interface FounderFigure {
  name: string;
  role: string;
  note: string;
}

export const ORGANIZATION_HISTORY = {
  heading: "Sejarah Pendirian, 28 Oktober 1990",
  lead: "Lahir dari semangat Sanggar Sastra dan kunjungan ke Bengkel Teater Rendra pada 1989, menguat melalui Lokakarya Teater Kampus se-Indonesia di IKIP Bandung, hingga pentas perdana drama musikal Kanta Tetakwa.",
  milestones: [
    {
      year: "1989",
      title: "Semangat Sanggar Sastra & Kunjungan ke Bengkel Teater Rendra",
      description:
        "UKM Teater 28 Universitas Siliwangi lahir dari semangat Sanggar Sastra dan pengalaman berharga kunjungan ke Bengkel Teater Rendra pada 1989, ketika W. S. Rendra berpesan, “Kampus itu harus memiliki teater.” Dukungan para budayawan dan penyair turut membesarkan langkah awalnya.",
    },
    {
      year: "10–14 Oktober 1990",
      title: "Lokakarya Teater Kampus se-Indonesia di IKIP Bandung",
      description:
        "Momentum pendirian semakin menguat setelah Universitas Siliwangi mengikuti Lokakarya Teater Kampus se-Indonesia di IKIP Bandung pada 10–14 Oktober 1990 yang mempertemukan gagasan dan jejaring pelaku teater mahasiswa lintas daerah.",
    },
    {
      year: "28 Oktober 1990",
      title: "Resmi Berdirinya UKM Teater 28 Universitas Siliwangi",
      description:
        "Dari pertemuan dan dukungan tersebut, bersama para pendiri (Drs. Jojo Nuryanto, Drs. Nana Setialaksana, Dra. Titin Sertiatin, dan perwakilan mahasiswa), UKM Teater 28 Universitas Siliwangi resmi berdiri pada 28 Oktober 1990.",
    },
    {
      year: "Pentas Perdana",
      title: "Drama Musikal 'Kanta Tetakwa'",
      description:
        "Pementasan perdananya, Kanta Tetakwa, berupa drama musikal dalam malam Dies Natalis Universitas Siliwangi, menjadi tonggak awal perjalanan panjang UKM Teater 28 sebagai rumah kreatif seni pertunjukan hingga kini.",
    },
  ] satisfies HistoryMilestone[],
  foundersNote:
    "Langkah awal UKM Teater 28 Universitas Siliwangi dibesarkan oleh para pendiri bersama dukungan budayawan serta penyair yang mengawal tumbuhnya ruang kesenian di kampus.",
  foundersAndCulturalFigures: [
    {
      name: "Drs. Jojo Nuryanto, Drs. Nana Setialaksana, Dra. Titin Sertiatin & Perwakilan Mahasiswa",
      role: "Pendiri UKM Teater 28",
      note: "Mengukuhkan berdirinya UKM Teater 28 Universitas Siliwangi pada 28 Oktober 1990 selepas mengikuti Lokakarya Teater Kampus se-Indonesia.",
    },
    {
      name: "Acep Zamzam Noor, Nazarudin Azhar, Ahmad Nur, Pak Aten Warus, Pak Ade Komaludin, Pak Dedi Juliansyah, Dedi Nata Wijaya & Asep Budiman",
      role: "Budayawan & Penyair Pendukung",
      note: "Para budayawan dan penyair yang memberikan dukungan serta ikut membesarkan langkah awal perjalanan UKM Teater 28.",
    },
    {
      name: "W. S. Rendra & Bengkel Teater Rendra",
      role: "Inspirasi Awal (1989)",
      note: "Kunjungan pada tahun 1989 meninggalkan pesan penuntun bagi berdirinya teater kampus: “Kampus itu harus memiliki teater.”",
    },
    {
      name: "Lokakarya Teater Kampus se-Indonesia",
      role: "IKIP Bandung (10–14 Oktober 1990)",
      note: "Forum pertemuan teater kampus nasional yang menguatkan tekad berdirinya UKM Teater 28 menjelang pementasan perdana Kanta Tetakwa.",
    },
  ] satisfies FounderFigure[],
} as const;

export const VISION_MISSION = {
  vision:
    "Terwujudnya UKM Teater 28 sebagai miniatur masyarakat seni yang inovatif, berdampak dan berkelanjutan.",
  missions: [
    "Mengembangkan kreativitas dan inovasi yang berdampak positif bagi masyarakat serta mendukung pelestarian budaya.",
    "Menciptakan lingkungan yang inklusif, kolaboratif, dan mendorong keberlanjutan karya seni yang berkualitas.",
  ],
} as const;

export interface TeamDimensionMeta {
  key: TeamDimension;
  label: string;
  shortLabel: string;
  description: string;
}

export const TEAM_DIMENSIONS: readonly TeamDimensionMeta[] = [
  {
    key: "inti",
    label: "Steering Committee",
    shortLabel: "Steering Committee",
    description:
      "Mengarahkan haluan organisasi, tata kelola administrasi, keuangan, dan koordinasi lintas dimensi.",
  },
  {
    key: "sastra",
    label: "Dimensi Sastra",
    shortLabel: "Sastra",
    description:
      "Mengelola kajian dramaturgi, penulisan naskah lakon, puisi, cerpen, serta kurasi Bank Naskah.",
  },
  {
    key: "musik",
    label: "Dimensi Musik",
    shortLabel: "Musik",
    description:
      "Merancang ilustrasi bunyi, komposisi musik panggung, dan eksplorasi akustik pertunjukan.",
  },
  {
    key: "pementasan",
    label: "Dimensi Pementasan",
    shortLabel: "Pementasan",
    description:
      "Mengawal keaktoran, penyutradaraan, tata artistik, tata cahaya, dan manajemen produksi panggung.",
  },
  {
    key: "jaringan",
    label: "Dimensi Jaringan",
    shortLabel: "Jaringan",
    description:
      "Membangun relasi publik, kerja sama sekolah/instansi, publikasi media, dan jejaring teater lintas kampus.",
  },
] as const;

export interface ProgramWork {
  slug: "pentas-keliling" | "bst" | "sme" | "resital";
  category: ProgramCategory;
  orderLabel: string;
  title: string;
  shortTitle: string;
  tagline: string;
  summary: string;
  description: string[];
  highlights: string[];
  coverImage: string;
  galleryImages: string[];
}

export const PROGRAMS: readonly ProgramWork[] = [
  {
    slug: "pentas-keliling",
    category: "pentas-keliling",
    orderLabel: "01",
    title: "Pentas Keliling",
    shortTitle: "Pentas Keliling",
    tagline: "Mengenalkan seni teater ke berbagai wilayah di Indonesia.",
    summary:
      "Pentas Keliling adalah program kerja UKM Teater 28 yang bertujuan mengenalkan seni teater ke berbagai wilayah di Indonesia, membawa karya ke lingkungan akademik, komunitas, hingga ruang publik agar masyarakat lebih dekat dengan seni teater.",
    description: [
      "Pentas Keliling adalah program kerja unggulan UKM Teater 28 yang membawa karya pertunjukan berkeliling ke lingkungan akademik, komunitas, dan ruang publik di berbagai wilayah agar masyarakat dapat berjumpa lebih dekat dengan seni teater.",
      "Selain menjadi ajang pertunjukan tahunan lintas kota (mulai dari Tasikmalaya, Cirebon, hingga Wonosobo), Pentas Keliling menjadi ruang edukasi publik, memperluas apresiasi seni, serta melatih anggota tampil dan beradaptasi di beragam kondisi panggung.",
    ],
    highlights: [
      "Membawa karya teater ke lingkungan akademik, komunitas, dan ruang publik lintas wilayah",
      "Media edukasi publik dan perluasan apresiasi seni pertunjukan",
      "Melatih daya adaptasi aktor, pemusik, dan kru di beragam kondisi panggung",
    ],
    coverImage: `${WP_ASSET_BASE}/programs/pentas-keliling/pk-01.jpg`,
    galleryImages: [
      `${WP_ASSET_BASE}/programs/pentas-keliling/pk-01.jpg`,
      `${WP_ASSET_BASE}/programs/pentas-keliling/pk-02.jpg`,
      `${WP_ASSET_BASE}/programs/pentas-keliling/pk-03.jpg`,
      `${WP_ASSET_BASE}/programs/pentas-keliling/pk-04.jpg`,
      `${WP_ASSET_BASE}/programs/pentas-keliling/pk-tasikmalaya.jpeg`,
      `${WP_ASSET_BASE}/programs/pentas-keliling/pk-cirebon.jpeg`,
      `${WP_ASSET_BASE}/programs/pentas-keliling/pk-wonosobo.jpeg`,
      `${WP_ASSET_BASE}/programs/pentas-keliling/pk-05.jpeg`,
    ],
  },
  {
    slug: "bst",
    category: "bst",
    orderLabel: "02",
    title: "Bimbingan Studi Teater (BST)",
    shortTitle: "BST",
    tagline: "Fondasi regenerasi aktor, sutradara, dan kru produksi baru.",
    summary:
      "Bimbingan Studi Teater (BST) adalah ruang pembelajaran yang dirancang untuk menumbuhkan kreativitas, kepercayaan diri, serta kemampuan berkomunikasi calon anggota UKM Teater 28 melalui rangkaian BST Kampus dan BST Lapangan.",
    description: [
      "Bimbingan Studi Teater (BST) dirancang untuk membantu calon anggota menggali potensi diri, memahami dasar-dasar teater, dan mengimplementasikan pengetahuan tersebut secara langsung dalam lingkungan belajar yang suportif melalui dua rangkaian utama: BST Kampus dan BST Lapangan.",
      "BST menjadi fondasi regenerasi organisasi untuk membentuk aktor, sutradara, dan kru produksi baru yang disiplin serta selaras dengan nilai UKM Teater 28.",
    ],
    highlights: [
      "Dua rangkaian pembelajaran terpadu: BST Kampus dan BST Lapangan",
      "Menumbuhkan kreativitas, kepercayaan diri, dan kemampuan komunikasi",
      "Fondasi regenerasi aktor, sutradara, dan kru produksi baru UKM Teater 28",
    ],
    coverImage: `${WP_ASSET_BASE}/programs/bst/bst-01.jpg`,
    galleryImages: [
      `${WP_ASSET_BASE}/programs/bst/bst-01.jpg`,
      `${WP_ASSET_BASE}/programs/bst/bst-02.jpg`,
      `${WP_ASSET_BASE}/programs/bst/bst-03.jpg`,
    ],
  },
  {
    slug: "sme",
    category: "sme",
    orderLabel: "03",
    title: "Siliwangi Monologue Event (SME)",
    shortTitle: "SME",
    tagline: "Wadah apresiasi, kompetisi, dan pengembangan seni monolog nasional.",
    summary:
      "Siliwangi Monologue Event (SME) hadir sebagai program dua tahunan UKM Teater 28 yang menjadi wadah apresiasi, kompetisi, dan pengembangan seni monolog tingkat mahasiswa se-Nasional.",
    description: [
      "Siliwangi Monologue Event (SME) membuka ruang kreativitas yang luas, mempertemukan para pelaku teater muda dari berbagai daerah di Indonesia, serta mendorong pertumbuhan artistik melalui proses yang profesional dan berjejaring.",
      "Sebagai ajang kompetisi sekaligus ruang pembelajaran, SME memperkuat silaturahmi komunitas teater, memperkaya wawasan seni pertunjukan, dan turut menjaga keberlanjutan seni monolog di Indonesia.",
    ],
    highlights: [
      "Program dua tahunan tingkat mahasiswa se-Nasional",
      "Mempertemukan pelaku teater muda dan komunitas monolog dari berbagai daerah",
      "Kompetisi sekaligus ruang pembelajaran dan penguatan jejaring seni pertunjukan",
    ],
    coverImage: `${WP_ASSET_BASE}/programs/sme/sme-01.jpg`,
    galleryImages: [
      `${WP_ASSET_BASE}/programs/sme/sme-01.jpg`,
      `${WP_ASSET_BASE}/programs/sme/sme-02.jpg`,
      `${WP_ASSET_BASE}/programs/sme/sme-03.jpg`,
    ],
  },
  {
    slug: "resital",
    category: "resital",
    orderLabel: "04",
    title: "Resital",
    shortTitle: "Resital",
    tagline: "Puncak perjalanan kreatif calon anggota menuju panggung utuh.",
    summary:
      "Ujian Resital UKM Teater 28 adalah puncak perjalanan calon anggota dalam mengekspresikan kemampuan, menghayati proses kreatif, dan membuktikan kesiapan mereka menjadi bagian utuh dari keluarga besar Teater 28.",
    description: [
      "Ujian Resital merangkum seni, kerja sama kolektif, serta pembelajaran produksi dalam satu pengalaman panggung yang utuh bagi calon anggota UKM Teater 28.",
      "Berbagai pementasan Resital yang telah lahir, di antaranya Pertempuran Perempuan (2023), SUTTT!!! (2024), dan SOLMERA (2025), menandai lahirnya energi kreatif serta penggerak panggung generasi baru.",
    ],
    highlights: [
      "Ujian Resital sebagai puncak proses kreatif calon anggota UKM Teater 28",
      "Memadukan keaktoran, kerja kolektif, dan manajemen produksi panggung",
      "Rekam karya terbaru: Pertempuran Perempuan (2023), SUTTT!!! (2024), SOLMERA (2025)",
    ],
    coverImage: `${WP_ASSET_BASE}/programs/resital/resital-01.jpg`,
    galleryImages: [
      `${WP_ASSET_BASE}/programs/resital/resital-01.jpg`,
      `${WP_ASSET_BASE}/programs/resital/resital-02.jpg`,
      `${WP_ASSET_BASE}/programs/resital/resital-03.jpg`,
      `${WP_ASSET_BASE}/programs/resital/resital-04.jpg`,
      `${WP_ASSET_BASE}/programs/resital/resital-05.jpg`,
    ],
  },
] as const;

export function getProgramBySlug(slug: string): ProgramWork | undefined {
  return PROGRAMS.find((program) => program.slug === slug);
}

export function getProgramByCategory(category: ProgramCategory): ProgramWork | undefined {
  return PROGRAMS.find((program) => program.category === category);
}
