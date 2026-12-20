# Current tasks

- [x] Atölye rework: typed equations up to degree 5, derivative/integral scene with coloured area, typed analytic geometry, circle scene removed, Atölye tab in the phone bottom menu.

- [x] Görsel Atölye (/atolye): parabola, analytic geometry and circle scenes with sliders, discovery notes and topic links; 7 maths tests pass, desktop and mobile slider checks and Keşfet topic link verified.

- [x] Add clickable five-star difficulty to create/edit, cards, details and Keşfet; legacy levels preserved, 19 focused tests pass, desktop/mobile selection and existing-question display verified without changing records.

- [x] Add Maarif as a third exam type for sharing, filters and badges; home, share form and Keşfet verified in the browser. No Maarif topics seeded yet.

- [x] Question assistant: private per-question AI chat that explains step by step; live reply, follow-up, reload restore, mobile and clear verified in the browser as the owner.

- [x] Verify actual storage uploader binding for shared image reads and close only the selected storage finding; 5 focused tests pass (including a live published-image download), 5 session-dependent tests skipped. Generic scanner still flags intentional public sharing; selected finding closed after checking the live ownership rule.

- [x] Restrict role lookups to the caller without changing administrative checks.
- [x] Replace shareable storage tokens with permission-checked local images; 22 tests and browser image checks pass.
- [x] Apply owner/admin-only profile reads; 3 privacy tests pass, including anonymous live access.
- [ ] Mark the selected profile finding fixed after it is restored from ignored status in Security; management tool cannot change ignored findings.

- [x] Official badges: protected administrator approval, badges and official-only Keşfet filter.
- [x] Critical confirmations: deletion, bulk archive operations and status/administrative changes.
- [x] Hidden-by-default solution toggles on cards and details.
- [x] Verify all three changes and existing difficulty/topics/archive/admin flows; only temporary test records removed.

- [x] Apply Modern & Ferah visual refresh; desktop, mobile and dark-theme browser checks pass without changes to data flows.

- [x] Atölye: Türev ve İntegral sahnelerini ayır
- [x] Atölye: Analitik Geometri için doğru denklemi yazma alanı (x + 3 gibi)
- [x] Koç & Öğrenci deneme takibi (/deneme): tablo, analiz, AI taktik
- [x] Deneme takibi: ayrı Koç paneli, koç koduyla öğrenci bağlama, koç tüm öğrencilerini görür
- [x] Deneme takibi: TYT Genel ve AYT Genel deneme alanları

## Premium platform expansion
- [x] Database: packages, goals, 20 trials, study/focus sessions, arena (max 50), chat, coach role and notes; profile updates limited to own fields
- [x] Premium theme, desktop sidebar, phone bottom menu
- [x] Package welcome screen, Beni Hatırla, profile settings
- [x] Home dashboard
- [x] Çalışma Arenası, Odak Modu, Kampüs Sohbeti (live, replies, report, removal)
- [x] Koç Paneli (authorised only), admin coach management, coach notes
- [x] Öğrenci Takip: TYT/AYT tabs, charts, goals; AI analysis prompt; JSON backup/restore v2
- [x] Checked in the browser as a temporary student (phone and desktop) and with database probes
- [ ] Not exercised live: password sign-in with "Beni Hatırla" unticked, the 51st arena join, admin removing another member's chat message, admin assigning a real student to a coach, coach notes between two accounts

## Açık işler
- [x] Odak Modu: koyu YPT görünümü, ders bazlı sayaçlar, izinli araçlar, ihlal uyarısı, canlı çalışma grubu
- [x] 15 öğrenciyle sistemin yavaşlayıp yavaşlamayacağını kontrol et
- [x] Ödeme yöntemleri kısmı (profil): fiyatlar 0 TL, tahsilat yok
- [ ] Gerçek tahsilat: kullanıcı fiyatları belirleyince açılacak

## Arayüz yenilemesi (lacivert-amber)
- [x] Tema, alt menü, ana sayfa, ilerleme/seviye/rozet, soru kartı, deneme farkları, alt bilgi sayfaları (telefon ve masaüstünde test öğrencisiyle denendi)
- [ ] Sahibine hatırlat: İletişim adresi için ayrı bir site açmak istiyor (şimdilik İletişim sayfasında adres yok)

## Eksik özellikler (20 Aralık isteği)
- [x] Küfür filtresi, kayıtta kural onayı, ünite > konu ve sözel dersler, "Çözdü", sunucuda puan/rozet, günlük soru hedefi ve seri, yeni bildirim türleri, arkadaş grupları, haftalık ilk 3 rozeti, deneme hedefi ve ders bazlı net, haftalık soru özeti
- [x] Arena Pomodoro: 25/50 dk çalışma, 5/10 dk mola, duraklat/devam et, onaylı sıfırlama; yenilemede korunur, tamamlanan çalışma bir kez otomatik kaydedilir. Test öğrencisiyle telefon/masaüstü, çalışma bitişi, mola ve güvenlik denendi.
- [ ] Sahibine sor: öğrencinin öğrenciyi engellemesi isteniyor mu (şimdilik yalnızca yönetici engelliyor)

## YouTube/Instagram'dan gelenler (20 Aralık, ikinci istek)
- [x] Soruya video linki, /youtube ve /instagram, kayıt kaynağı listesi, üye ol penceresi ve soruya dönüş, 3 adımlı karşılama, günün sorusu, hikâye kartları, QR ve kısa link, davet sistemi, paylaşım görseli

## Yönetici çözüm videosu ve sınırsız günlük hedef (20 Aralık, üçüncü istek)
- [x] Soruya yönetici çözüm videosu (dosya ya da YouTube/Vimeo), kapak, ilerleme çubuğu, değiştir/sil; izleme oynatıcısı (hız, 10 sn, kaldığın yerden devam, tekrar dene); günlük soru sayısında ve yüzdede üst sınır kaldırıldı. Test hesabıyla telefonda denendi.
- [ ] Denenmedi: gerçek 200 MB'a yakın dosya, iPhone Safari'de tam ekran, YouTube/Vimeo videosunun kendisinin oynaması

## Google sitemap (20 Aralık)
- [x] Dinamik sitemap: istenen yedi sayfa ve tüm yayınlanmış sorular, kayıtların gerçek güncelleme tarihi; robots.txt bildirimi. Girişsiz tarayıcıda /sitemap.xml 200 XML ile açıldı (7 sayfa + 8 soru). Çok sayfalı okuma ve sonraki sayfada hata testleri geçti; toplam 108 test başarılı, oturum isteyen 12 test atlandı. Canlı siteye geçmesi yeniden yayınlamayı bekliyor.

## Gemini anahtarı (20 Aralık)
- [x] İki AI özelliği sunucu tarafındaki GOOGLE_API_KEY ile Gemini’ye bağlı; akış, kayıt ve ayrı taktik testleri geçti. Ekran değişikliği yok.
- [x] Test öğrencisiyle gerçek Gemini soru yanıtı, akış ve yenileme sonrası sohbet kaydı doğrulandı; iki AI adresi girişsiz isteği reddediyor. 124 test geçti. Deneme analizinin ayrı taktikleri otomatik testte doğrulandı; gerçek deneme verisiyle model çıktısı ayrıca denenmedi.

## Canlı Gemini hatası — Adım adım çöz (20 Aralık)
- [x] Canlı soru asistanı kayıtlarında 503; aynı anahtarla Google model listesi 200, gerçek üretim çağrısı 503 UNAVAILABLE. Anahtar geçersizliği/kota/ödeme hatası doğrulanmadı.
- [x] İki AI yolunda geçici Google 503 ile eksik anahtar ayrıldı; yalnızca güvenli kategori ve durum loglanıyor. Adım adım çöz hata görünümü simüle Google hatasıyla tarayıcıda doğrulandı; 130 test geçti, 12 oturum isteyen test atlandı.
- [ ] Google servisinin tekrar yanıt vermesi ve canlı sitede yeni hata mesajı: Google hizmetinin toparlanması ve yeniden yayınlama bekleniyor.
