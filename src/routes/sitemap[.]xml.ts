import { createFileRoute } from "@tanstack/react-router";
import { getRouterInstance } from "@tanstack/react-start";
import { sitemapResponse, sitemapUnavailableResponse, sitemapVisitorClient } from "@/lib/sitemap.server";

export const Route = createFileRoute("/sitemap.xml")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      GET: async () => {
        try {
          const router = await getRouterInstance();
          return sitemapResponse(router, sitemapVisitorClient());
        } catch {
          return sitemapUnavailableResponse();
        }
      },
    },
  },
});