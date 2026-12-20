import { createFileRoute } from "@tanstack/react-router";

// Streams the question assistant's reply. Sign-in is checked inside the handler from the bearer token.
export const Route = createFileRoute("/api/soru-asistani")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { handleAssistantRequest } = await import("@/lib/assistant.server");
        return handleAssistantRequest(request);
      },
    },
  },
});
