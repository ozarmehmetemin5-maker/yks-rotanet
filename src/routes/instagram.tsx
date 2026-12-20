import { createFileRoute } from "@tanstack/react-router";
import { CampaignPage } from "@/components/campaign-page";
import { SITE_URL } from "@/lib/growth";

const TITLE = "Instagram’dan gelenler için Rotanet – Videodaki soruyu burada çöz";
const DESCRIPTION = "Videoda gördüğün YKS sorularının çözümleri ve tartışmaları Rotanet’te. Ücretsiz başla, günün sorusunu çöz.";

export const Route = createFileRoute("/instagram")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { property: "og:url", content: `${SITE_URL}/instagram` },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "canonical", href: `${SITE_URL}/instagram` }],
  }),
  component: () => <CampaignPage source="instagram" />,
});
