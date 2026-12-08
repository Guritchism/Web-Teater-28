import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { getActiveTicketingEvent } from "@/lib/queries/public";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { ScrollProgressHairline } from "@/components/layout/ScrollProgressHairline";
import { BackToTopButton } from "@/components/layout/BackToTopButton";
import { StageIntroLoader } from "@/components/layout/StageIntroLoader";

interface PublicShellProps {
  children: ReactNode;
  hasActiveEvent?: boolean;
}

async function HeaderWithActiveEvent({
  overrideHasActiveEvent,
}: {
  overrideHasActiveEvent?: boolean;
}) {
  await connection();

  const resolvedHasActiveEvent =
    typeof overrideHasActiveEvent === "boolean"
      ? overrideHasActiveEvent
      : Boolean(await getActiveTicketingEvent());

  return <SiteHeader hasActiveEvent={resolvedHasActiveEvent} />;
}

export function PublicShell({ children, hasActiveEvent }: PublicShellProps) {
  return (
    <div className="min-h-screen flex flex-col bg-canvas text-text-primary">
      <a href="#main-content" className="skip-link">
        Lewati ke konten utama
      </a>
      <StageIntroLoader />
      <ScrollProgressHairline />

      <Suspense
        fallback={
          <SiteHeader
            hasActiveEvent={
              typeof hasActiveEvent === "boolean" ? hasActiveEvent : false
            }
          />
        }
      >
        <HeaderWithActiveEvent overrideHasActiveEvent={hasActiveEvent} />
      </Suspense>

      <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
        {children}
      </main>

      <SiteFooter />
      <BackToTopButton />
    </div>
  );
}
