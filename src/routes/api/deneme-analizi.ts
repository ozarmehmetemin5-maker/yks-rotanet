import { createFileRoute } from "@tanstack/react-router";

// Returns AI tactics for saved trial exams. Sign-in is checked inside the handler from the bearer token.
export const Route = createFileRoute("/api/deneme-analizi")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { handleTrialAnalysis } = await import("@/lib/trial-analysis.server");
        return handleTrialAnalysis(request);
      },
    },
  },
});
