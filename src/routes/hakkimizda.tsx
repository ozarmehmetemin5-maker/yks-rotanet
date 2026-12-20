import { createFileRoute } from "@tanstack/react-router";
import { InfoPage, infoHead } from "@/components/info-page";

const TITLE = "Hakkımızda";
const LEAD = "Rotanet, YKS’ye hazırlanan öğrencilerin soru paylaştığı ve çalışmasını takip ettiği bir topluluktur.";

export const Route = createFileRoute("/hakkimizda")({
  staticData: { sitemap: true },
  head: () => infoHead(TITLE, LEAD),
  component: Page,
});

function Page() {
  return (
    <InfoPage title={TITLE} lead={LEAD}>
      <section>
        <h2>Ne yapıyoruz?</h2>
        <p>Rotanet, YKS’ye hazırlanan öğrencilerin takıldığı soruları paylaştığı, çözümleri adım adım gördüğü ve çalışmasını düzenli olarak takip ettiği bir çalışma alanıdır.</p>
      </section>
      <section>
        <h2>Rotanet’te neler var?</h2>
        <ul>
          <li>TYT, AYT ve Maarif sorularını görselle paylaşma, yazılı ya da videolu çözüm ekleme</li>
          <li>Rotanet Sohbet’te soru tartışmaları</li>
          <li>Çalışma Arenası’nda günlük, haftalık ve genel çalışma sıralaması</li>
          <li>20 denemelik takip tablosu, net grafiği ve koç desteği</li>
        </ul>
      </section>
      <section>
        <h2>Ücret</h2>
        <p>Şu an bütün paketler ücretsizdir ve hiçbir ödeme alınmaz.</p>
      </section>
    </InfoPage>
  );
}
