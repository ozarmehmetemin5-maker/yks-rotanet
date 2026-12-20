import { createFileRoute } from "@tanstack/react-router";
import { questionVideoResponse } from "@/lib/question-video.server";

// Public on purpose: students watch without signing in. It serves only the video of a question a signed-out visitor may already see.
export const Route = createFileRoute("/api/public/soru-video/$id")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      GET: async ({ params, request }) => questionVideoResponse(params.id, request),
    },
  },
});
