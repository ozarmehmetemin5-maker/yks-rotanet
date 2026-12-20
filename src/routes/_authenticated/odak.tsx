import { createFileRoute, redirect } from "@tanstack/react-router";

/** Odak Modu was removed; old links land on Çalışma Arenası, where study time is entered. */
export const Route = createFileRoute("/_authenticated/odak")({
  staticData: { sitemap: false },
  beforeLoad: () => {
    throw redirect({ to: "/arena", replace: true });
  },
});
