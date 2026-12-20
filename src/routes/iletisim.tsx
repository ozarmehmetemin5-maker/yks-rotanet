import { createFileRoute } from "@tanstack/react-router";
import { InfoPage, infoHead } from "@/components/info-page";

const TITLE = "İletişim";
const LEAD = "Bir sorun yaşarsan ya da bir önerin varsa bize buradan ulaşabilirsin.";

export const Route = createFileRoute("/iletisim")({
  staticData: { sitemap: true },
  head: () => infoHead(TITLE, LEAD),
  component: Page,
});

function Page() {
  return (
    <InfoPage title={TITLE} lead={LEAD}>
      <section>
        <h2>Uygunsuz içerik</h2>
        <p>Bir soru, yorum ya da sohbet mesajı kurallara aykırıysa yanındaki “Bildir” düğmesini kullan; bildirimin doğrudan yöneticilere ulaşır.</p>
      </section>
      <section>
        <h2>Soru ve öneriler</h2>
        <p>Dersle ilgili sorularını Rotanet Sohbet’te paylaşabilirsin. Koçun varsa Öğrenci Takip ekranındaki notlar üzerinden ona yazabilirsin.</p>
      </section>
      <section>
        <h2>İletişim adresi</h2>
        <p>Doğrudan iletişim adresi henüz yayınlanmadı; açıldığında bu sayfaya eklenecek.</p>
      </section>
    </InfoPage>
  );
}
