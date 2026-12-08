import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

const gambetta = localFont({
  src: [
    {
      path: "./fonts/Gambetta-300-700-Regular.woff2",
      weight: "300 700",
      style: "normal",
    },
    {
      path: "./fonts/Gambetta-300-700-Italic.woff2",
      weight: "300 700",
      style: "italic",
    },
  ],
  variable: "--font-gambetta",
  display: "swap",
  fallback: ["Georgia", "Times New Roman", "serif"],
});

const satoshi = localFont({
  src: [
    {
      path: "./fonts/Satoshi-300-900-Regular.woff2",
      weight: "300 900",
      style: "normal",
    },
  ],
  variable: "--font-satoshi",
  display: "swap",
  fallback: ["system-ui", "-apple-system", "Segoe UI", "sans-serif"],
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0C0A09",
};

function getMetadataBaseUrl(): URL {
  const raw =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "") ||
    "http://localhost:3000";
  try {
    return new URL(raw);
  } catch {
    return new URL("http://localhost:3000");
  }
}

export const metadata: Metadata = {
  metadataBase: getMetadataBaseUrl(),
  title: {
    default: "UKM Teater 28 Universitas Siliwangi",
    template: "%s · UKM Teater 28",
  },
  description:
    "Website resmi, arsip dokumentasi pementasan, Bank Naskah, dan sistem tiketing UKM Teater 28 Universitas Siliwangi. VIVA TEATER, VIVA AKTOR! Berkarya sejak 1990.",
  openGraph: {
    type: "website",
    locale: "id_ID",
    siteName: "UKM Teater 28 Universitas Siliwangi",
    title: "UKM Teater 28 Universitas Siliwangi",
    description:
      "Arsip dokumentasi pementasan, Bank Naskah terbuka, dan loket tiket resmi UKM Teater 28 Universitas Siliwangi. Berkarya sejak 1990.",
    images: [
      {
        url: "/images/tentang-beranda.jpg",
        width: 1200,
        height: 630,
        alt: "UKM Teater 28 Universitas Siliwangi",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "UKM Teater 28 Universitas Siliwangi",
    description:
      "Arsip dokumentasi pementasan, Bank Naskah terbuka, dan loket tiket resmi UKM Teater 28 Universitas Siliwangi.",
    images: ["/images/tentang-beranda.jpg"],
  },
};

const INTRO_GATE_SCRIPT = `
(function(){
  try {
    if (window.location.pathname.indexOf('/admin') === 0) return;
    var rm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!rm && !window.sessionStorage.getItem('t28_intro_played_v4')) {
      document.documentElement.dataset.introActive = '1';
    }
  } catch (e) {}
})();
`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="id"
      suppressHydrationWarning
      className={`${gambetta.variable} ${satoshi.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: INTRO_GATE_SCRIPT }} />
      </head>
      <body className="min-h-full bg-canvas text-text-primary font-sans flex flex-col selection:bg-accent-red selection:text-text-primary">
        {children}
      </body>
    </html>
  );
}
