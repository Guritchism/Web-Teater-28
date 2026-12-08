import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ORGANIZATION_IDENTITY } from "@/data/organization";
import { getCurrentStaff } from "@/lib/auth/admin-guard";
import { AdminLoginForm } from "@/components/admin/AdminLoginForm";

export const metadata: Metadata = {
  title: "Masuk Panel Admin",
  robots: {
    index: false,
    follow: false,
  },
};

async function AdminLoginContent() {
  await connection();
  const staff = await getCurrentStaff();
  if (staff) {
    redirect(staff.role === "gate_officer" ? "/admin/scanner" : "/admin");
  }

  return <AdminLoginForm />;
}

export default function AdminLoginPage() {
  return (
    <div className="min-h-screen bg-canvas text-text-primary flex flex-col justify-between px-5 py-10">
      <div className="flex items-center justify-between max-w-md w-full mx-auto">
        <Link href="/">
          <Image
            src={ORGANIZATION_IDENTITY.logoPath}
            alt="Logo UKM Teater 28"
            width={108}
            height={36}
            priority
            className="h-8 w-auto object-contain"
          />
        </Link>

        <Link
          href="/"
          className="min-h-[44px] inline-flex items-center text-sm font-medium text-text-secondary hover:text-accent-red-text transition-colors"
        >
          ← Beranda publik
        </Link>
      </div>

      <main className="w-full max-w-md mx-auto my-12 space-y-6">
        <div className="space-y-2">
          <h1 className="font-display font-medium text-3xl md:text-4xl leading-[1.15] text-text-primary">
            Panel Admin &amp; Gate
          </h1>
          <p className="text-sm text-text-secondary leading-[1.6]">
            Masuk dengan akun pengurus atau petugas pintu UKM Teater 28
            Universitas Siliwangi.
          </p>
        </div>

        <Suspense
          fallback={
            <div className="border border-border-subtle bg-surface-alt p-8 text-sm text-text-muted">
              Memeriksa sesi autentikasi...
            </div>
          }
        >
          <AdminLoginContent />
        </Suspense>
      </main>

      <footer className="max-w-md w-full mx-auto text-xs text-text-muted">
        {ORGANIZATION_IDENTITY.name}
      </footer>
    </div>
  );
}
