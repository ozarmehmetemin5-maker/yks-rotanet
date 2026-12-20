import { createFileRoute } from "@tanstack/react-router";
import { questionImageResponse } from "@/lib/og-image.server";

// Public on purpose: link previews (WhatsApp, Instagram, X) fetch it without signing in. It serves only what a signed-out visitor may already see.
export const Route = createFileRoute("/api/public/soru-gorsel/$id")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      GET: async ({ params }) => questionImageResponse(params.id),
    },
  },
});
