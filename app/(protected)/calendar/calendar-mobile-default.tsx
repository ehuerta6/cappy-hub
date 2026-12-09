"use client";

import { useEffect } from "react";
import type { Route } from "next";
import { useRouter } from "next/navigation";

export default function CalendarMobileDefault({
  hasExplicitLayout,
  agendaHref,
}: {
  hasExplicitLayout: boolean;
  agendaHref: Route;
}) {
  const router = useRouter();

  useEffect(() => {
    if (hasExplicitLayout) return;
    if (typeof window === "undefined" || !window.matchMedia) return;
    if (window.matchMedia("(max-width: 1023px)").matches) {
      router.replace(agendaHref);
    }
  }, [agendaHref, hasExplicitLayout, router]);

  return null;
}
