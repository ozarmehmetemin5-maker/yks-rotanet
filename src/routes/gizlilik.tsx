import { createFileRoute } from "@tanstack/react-router";
import { InfoPage, infoHead } from "@/components/info-page";

const TITLE = "Gizlilik / KVKK";
const LEAD = "Rotanet’in hangi bilgileri sakladığını ve bunları kimin görebildiğini sade bir dille anlatır.";

export const Route = createFileRoute("/gizlilik")({
  staticData: { sitemap: true },
  head: () => infoHead(TITLE, LEAD),
  component: Page,
});

function Page() {
  return (
    <InfoPage title={TITLE} lead={LEAD}>
      <section>
        <h2>Sakladığımız bilgiler</h2>
        <ul>
          <li>Hesap bilgilerin: e-posta adresin, adın, kullanıcı adın ve eklediysen profil fotoğrafın</li>
          <li>Paylaştığın sorular, çözümler, çözüm videoları, yorumlar ve sohbet mesajları</li>
          <li>Girdiğin çalışma süreleri, denemeler, hedefler ve seçtiğin paket</li>
          <li>Soru asistanıyla yaptığın yazışmalar</li>
        </ul>
      </section>
      <section>
        <h2>Bu bilgileri kim görür?</h2>
        <ul>
          <li>Profil bilgilerini yalnızca sen ve yöneticiler görebilir.</li>
          <li>Yayınladığın sorular, çözümler ve yorumlar diğer kullanıcılara görünür; taslakların görünmez.</li>
          <li>Çalışma Arenası’na katılırsan adın ve çalışma sürelerin sıralamada görünür.</li>
          <li>Deneme ve çalışma kayıtlarını, koç koduyla bağlandığın koç da görebilir.</li>
        </ul>
      </section>
      <section>
        <h2>Ödeme bilgisi</h2>
        <p>Şu an hiçbir ücret alınmıyor ve kart bilgisi istenmiyor.</p>
      </section>
      <section>
        <h2>Verilerini yönetme</h2>
        <p>Arşivim sayfasından verilerinin yedeğini indirebilir, paylaştığın soruları ve çözümleri silebilirsin.</p>
      </section>
      <section>
        <h2>Not</h2>
        <p>Bu sayfa bilgilendirme amacıyla hazırlanmış bir özettir; veri sorumlusunun kimliği ve başvuru adresi eklendiğinde güncellenecektir.</p>
      </section>
    </InfoPage>
  );
}
