import { createFileRoute } from "@tanstack/react-router";
import { InfoPage, infoHead } from "@/components/info-page";

const TITLE = "Topluluk Kuralları";
const LEAD = "Burası odaklanılan bir çalışma alanı. Herkesin rahatça soru sorabilmesi için birkaç basit kural var.";

export const Route = createFileRoute("/kurallar")({
  staticData: { sitemap: true },
  head: () => infoHead(TITLE, LEAD),
  component: Page,
});

function Page() {
  return (
    <InfoPage title={TITLE} lead={LEAD}>
      <section>
        <h2>Saygılı ol</h2>
        <p>Soru soran kimseyle alay etme. Hakaret, küfür, ayrımcılık ve zorbalık içeren paylaşımlar kaldırılır.</p>
      </section>
      <section>
        <h2>Konuyla ilgili paylaş</h2>
        <ul>
          <li>Yalnızca derslerle ve YKS hazırlığıyla ilgili soru, çözüm ve mesaj paylaş.</li>
          <li>Reklam, tekrar eden mesaj ve ilgisiz bağlantı paylaşma.</li>
          <li>Soruyu doğru sınav türü, ders ve konuyla etiketle.</li>
        </ul>
      </section>
      <section>
        <h2>Emeğe saygı</h2>
        <p>Başkasına ait içeriği kendi çalışman gibi sunma. Yayınevlerinin ücretli içeriklerini toplu hâlde paylaşma.</p>
      </section>
      <section>
        <h2>Kişisel bilgilerini koru</h2>
        <p>Telefon numarası, adres ya da okul numarası gibi kişisel bilgilerini soru, yorum ve sohbet mesajlarına yazma.</p>
      </section>
      <section>
        <h2>Kurallara uymayan içerik</h2>
        <p>Uygunsuz bir soru, yorum ya da mesaj gördüğünde “Bildir” düğmesini kullan. Yöneticiler bildirilen içeriği inceler ve gerekirse kaldırır.</p>
      </section>
    </InfoPage>
  );
}
