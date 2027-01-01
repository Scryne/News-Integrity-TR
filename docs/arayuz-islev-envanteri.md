# Arayüz işlev envanteri

Arayüz sıfırdan tasarlanmadan önce bugünkü işlevlerin koddan sayımı (`8cbd300`, 2027-01-01). Yeni arayüzde her satırın bir yeri olmalı; **Yeni yeri** sütunu Kapı B'de doldurulur. Hiçbir işlev bu belgeyle kaldırılmış sayılmaz; sorunlu görünenler sondaki sorulara yazıldı.

Yol kısaltmaları: `ic/` = `extension/src/content/`, `arka/` = `extension/src/background/`, `be/` = `backend/app/`. İki noktadan sonraki sayı satır numarasıdır.

## 0. Yüzeyler

| # | Yüzey | Bugün | Kaynak | Yeni yeri |
|---|---|---|---|---|
| 1 | Gönderi düğmeleri | Her gönderide `nit-strip` gölge kökü | `ic/index.ts:16` | |
| 2 | Yakalama paneli | Sağda 400 px, koyu, `nit-panel` gölge kökü | `ic/overlay.ts:384`, `ic/panel.ts` | |
| 3 | Kenar paneli | Aynı kabuk, ayrı form | `ic/overlay.ts:554` | |
| 4 | Eklenti adı ve açıklaması | "News Integrity TR — Kanıt Yakalama", kısa ad "NIT Kanıt" | `extension/static/manifest.json` | |
| 5 | Eklenti simgesi | 16, 48, 128 px; derleme sırasında çizilir, renkler betiğe gömülü | `extension/scripts/build.mjs` | |
| 6 | Araç çubuğu açılır penceresi | **Yok** (manifest'te `action` yok) | `extension/static/manifest.json` | |
| 7 | Seçenekler sayfası | **Yok** (`options_ui` yok) | `extension/static/manifest.json` | |
| 8 | Komut satırı | Typer, dört grup | `be/cli.py` | |
| 9 | Dışa aktarılan belgeler | CSV, iki JSON | `be/services/exports.py` | |
| 10 | Kanıt yan dosyası | Görüntünün yanında mühürlü JSON | `be/services/evidence_store.py` | |
| 11 | Backend günlüğü | Başlangıç bilgisi, uyarılar, ayar hatası | `be/main.py:48`, `:108`, `:160` | |

## 1. Gönderi düğmeleri

| # | İşlev | Ayrıntı | Kaynak | Yeni yeri |
|---|---|---|---|---|
| 12 | `Yakala` | İpucu: "Bu gönderiyi kanıt olarak kodla ve kaydet" | `ic/index.ts:124` | |
| 13 | `Kenar` | İpucu: "Bu gönderideki etkileşimi kenar olarak kaydet" | `ic/index.ts:125` | |
| 14 | Erişilebilirlik | `aria-haspopup="dialog"`, görünür klavye odağı, `lang="tr"` | `ic/index.ts:101` | |
| 15 | Geri planda durma | %82 opaklık; üzerine gelince ya da odakta tam | `ic/index.ts:19` | |
| 16 | Yerleşim | X'in kendi düğmelerinin soluna; pencere boyutu değişince yeniden | `ic/index.ts:139`, `:166` | |
| 17 | Yeni gelen gönderiler | DOM değişince 150 ms gecikmeyle süslenir | `ic/index.ts:151`, `:159` | |
| 18 | Gönderiyi açmama | Tık ve tuş olayları X'e geçmez | `ic/index.ts:97` | |
| 19 | Doğru gönderiyi izleme | Satır yeniden kullanılsa da gönderi kimliğiyle bulunur | `ic/index.ts:39` (`PostRef`) | |
| 20 | Çekimde gizlenme | Düğmeler görüntüye girmez, çekim sırasında yenisi eklenmez | `ic/index.ts:62`, `:151` | |
| 21 | Hareket azaltma | Geçişler kapanır | `ic/index.ts:28` | |

## 2. Panel kabuğu (iki panelde ortak)

| # | İşlev | Ayrıntı | Kaynak | Yeni yeri |
|---|---|---|---|---|
| 22 | Başlık ve alt başlık | Panelin adı, bir cümle açıklama | `ic/panel.ts:46` | |
| 23 | Durum satırı | "aşama VK1 · kod kitabı 1.1" | `ic/overlay.ts:410` | |
| 24 | ✕ düğmesi | Adı "Paneli kapat" | `ic/panel.ts:53` | |
| 25 | `Esc` | Kapatır; odak sayfa gövdesindeyken de çalışır | `ic/panel.ts:143`, `:150` | |
| 26 | `Ctrl+Enter` / `Cmd+Enter` | Ana düğmeye basar; basılı tutmak ikinci kez göndermez | `ic/panel.ts:153` | |
| 27 | `Tab` döngüsü | Odak panelde kalır | `ic/panel.ts:156` | |
| 28 | Tuşların X'e sızmaması | Not yazarken X kısayolları (beğen, paylaş) tetiklenmez | `ic/panel.ts:139` | |
| 29 | IME koşulu | Karakter birleştirme sürerken kısayol çalışmaz | `ic/panel.ts:149` | |
| 30 | Meşgul hali | Kapanmaz, yeniden açılmaz; `aria-busy`, `aria-disabled` | `ic/panel.ts:93` | |
| 31 | Çekimde gizlenme | Panel görüntüye girmez, odak sonra geri verilir | `ic/panel.ts:104` | |
| 32 | Odağın dönüşü | Kapanınca paneli açan düğmeye | `ic/panel.ts:84` | |
| 33 | Geç gelen cevap | Kapanmış ya da başka gönderiye geçmiş panele yazılmaz | `ic/panel.ts:46` (`generation`) | |
| 34 | Sorun alanı | Düğmelerin hemen üstünde, kaydırmadan görünür | `ic/panel.ts:124` | |
| 35 | Alt satır | "Ctrl+Enter kaydeder · Esc kapatır", `Vazgeç`, ana düğme | `ic/overlay.ts:228` | |
| 36 | Dar ekran | 480 px altında 85dvh alt sayfa; kısayol satırı gizli | `ic/overlay-styles.ts:21` | |
| 37 | Yüksek karşıtlık | `forced-colors` için seçim ve damga çerçevesi | `ic/overlay-styles.ts:125` | |
| 38 | Hareket azaltma | Geçişler kapanır | `ic/overlay-styles.ts:126` | |

## 3. Yakalama formu

| # | İşlev | Ayrıntı | Kaynak | Yeni yeri |
|---|---|---|---|---|
| 39 | Gönderi özeti | @ad, gönderi zamanı ya da "zaman okunamadı" | `ic/overlay.ts:79`, `:85` | |
| 40 | Gönderi metni | En çok beş satır ya da "(metin yok ya da yalnız medya)" | `ic/overlay.ts:97` | |
| 41 | Gönderi numarası | "gönderi …" | `ic/overlay.ts:98` | |
| 42 | Kısaltılmış metin uyarısı | "X bu metni kısaltmış…" | `ic/overlay.ts:99` | |
| 43 | Ad uyuşmazlığı uyarısı | "Satırda @a, bağlantıda @b yazıyor; bu yüzden kimlik okunmadı." | `ic/overlay.ts:102` | |
| 44 | Kimlik doğrulandı | Kaynağıyla: takip düğmesi, profil başlığı, açık kart; sayısal kimlik görünür | `ic/overlay.ts:106`, `:267` | |
| 45 | Kimlik okunamadı | Nedeni ve ne yapılacağı | `ic/overlay.ts:280` | |
| 46 | Elle `rest_id` alanı | Sayısal klavye, en çok 25 hane | `ic/overlay.ts:122` | |
| 47 | `Kayıtlı kimliği kullan` | Ad daha önce kaydedildiyse; birden çok kimlik varsa hepsi | `ic/overlay.ts:130` | |
| 48 | Kategori | 5 seçenek, zorunlu | `ic/overlay.ts:419` | |
| 49 | H ekseni | H1–H8, Haber Manipülasyonu | `ic/overlay.ts:286`, `taxonomy.json` | |
| 50 | E ekseni | E1–E7, Etkileşim Manipülasyonu | `ic/overlay.ts:286`, `taxonomy.json` | |
| 51 | I ekseni | I1–I5, İçerik İstismarı | `ic/overlay.ts:286`, `taxonomy.json` | |
| 52 | Y ekseni | Y1–Y2, Yayın Sonrası Bütünlük | `ic/overlay.ts:286`, `taxonomy.json` | |
| 53 | Çoklu seçim | Her kod bağımsız açılır, kapanır | `ic/overlay.ts:292` | |
| 54 | Kod tanımı | İpucunda ve seçilince altında; "EN:" karşılığıyla | `ic/overlay.ts:299` | |
| 55 | Kod sayacı | "En az bir kod seçin" / "N kod seçili" | `ic/overlay.ts:288` | |
| 56 | Etkileşimi de kaydet | Alıntı, yanıt; alıntı baştan seçili, `Kaydetme` seçeneği var | `ic/overlay.ts:388`, `:440` | |
| 57 | Not | İsteğe bağlı, en çok 5000 karakter | `ic/overlay.ts:426` | |
| 58 | Yarım form saklama | Gönderi başına kod, kategori, not, kimlik ve kenar seçimi (sayfa açık kaldıkça) | `ic/overlay.ts:263`, `:384` | |
| 59 | Geri yükleme bildirimi | "Bu gönderi için yarım kalan kodlama geri yüklendi." + `Temizle` | `ic/overlay.ts:457` | |
| 60 | Kod kitabı değişince | Artık olmayan kod ve kategori seçimden düşer | `ic/overlay.ts:412` | |
| 61 | Yükleniyor | "Kod listesi yükleniyor…" | `ic/overlay.ts:397` | |
| 62 | İlk odak | Kimlik eksikse kimlik alanı, değilse kategori | `ic/overlay.ts:546` | |
| 63 | `Kanıtı kaydet` | Kaydederken "Kaydediliyor…" | `ic/overlay.ts:238`, `:545` | |

## 4. Kaydetme sırasındaki denetimler

| # | İşlev | Ayrıntı | Kaynak | Yeni yeri |
|---|---|---|---|---|
| 64 | Eksik alan listesi | Hepsi birden; alan işaretlenir, ilkine odaklanılır | `ic/overlay.ts:156`, `:165` | |
| 65 | Alan iletileri | Kimlik gerekli / yalnız rakam, kategori, kod, bağlantı okunamadı | `ic/meta.ts:70` | |
| 66 | Yeniden paylaşım engeli | Satır içi kenar olarak kaydedilmez, `Kenar`a yönlendirir | `ic/meta.ts:87` | |
| 67 | Backend yoklaması | Kaydetmeden önce; kapalıysa çekim yapılmaz | `ic/overlay.ts:520` | |
| 68 | Aşama ya da kitap değişti | "Backend yeniden başlatılmış…", form yenilenir, seçimler gözden geçirilir | `ic/overlay.ts:526` | |
| 69 | Gönderiyi yeniden okuma | Gönderi, ad ya da kimlik değiştiyse hiçbir şey kaydedilmez | `ic/meta.ts:52`, `ic/overlay.ts:489` | |
| 70 | Görünür alana getirme | Çekimden önce gönderi kaydırılır, görselleri beklenir | `ic/viewport.ts:76` | |
| 71 | Çekim denemeleri | Sayfa oynarsa yeniden; durmazsa kırpmasız tam ekran | `arka/index.ts:195` | |
| 72 | Yineleme koruması | `request_id`: kaybolan yanıttan sonra aynı kayıt döner | `ic/overlay.ts:497`, `be/services/captures.py` | |

## 5. Hata halleri

Ortak düzen: başlık, neden, ipucu, eylem (`ic/overlay.ts:180`–`:220`).

| # | Hal | Başlık | Eylem | Kaynak | Yeni yeri |
|---|---|---|---|---|---|
| 73 | Arka uç kapalı | "Yerel backend'e ulaşılamıyor"; cevap yok / zamanında cevap vermedi; başlatma komutu | `Yeniden dene` | `ic/overlay.ts:181`, `arka/index.ts:75` | |
| 74 | Yanıt kayboldu | "Gönderim sırasında backend bağlantısı koptu… kanıt o arada kaydedildiyse aynı kayıt döner." | `Yeniden dene` | `arka/index.ts:252` | |
| 75 | Reddedildi | "Kayıt reddedildi"; girdiler durur | `Yeniden dene` | `ic/overlay.ts:182` | |
| 76 | Kimlik çelişkisi | "Bu kimlik kayıtlarla çelişiyor"; iki yönlü açıklama | `Yine de bu kimlikle kaydet` | `ic/overlay.ts:183`, `be/services/accounts.py:87`, `:96` | |
| 77 | Sunucu hatası | "Kayıt tamamlanamadı"; disk dolu, yazılamadı, doğrulanamadı, veritabanı meşgul | `Yeniden dene` | `ic/overlay.ts:184`, `be/errors.py:19`, `be/main.py:132` | |
| 78 | Görüntü alınamadı | x.com dışı, başka sekmeye geçildi, tarayıcı vermedi | `Yeniden dene` | `ic/overlay.ts:185`, `arka/index.ts:137`–`:159` | |
| 79 | Yanlış ya da kaybolan gönderi | "Gönderi artık sayfada değil"; kodlama saklanır | Yok, ipucu `Yakala`ya yönlendirir | `ic/overlay.ts:186`, `:199` | |
| 80 | Eklenti güncellendi | "Sayfanın yenilenmesi gerekiyor"; notu kopyalama uyarısı | `Sayfayı yenile` | `ic/overlay.ts:187`, `ic/client.ts:16` | |
| 81 | Arka plan sustu | "Eklentinin arka planı cevap vermedi" | `Yeniden dene` | `ic/client.ts:20` | |
| 82 | Zaman aşımı | Kısa istek 8 sn, kanıt gönderimi 60 sn | `Yeniden dene` | `arka/index.ts:35` | |
| 83 | Alan doğrulama iletileri | Backend'in Türkçe alan hataları | `Yeniden dene` | `be/errors.py:59`, `arka/index.ts:52` | |
| 84 | Bekleyen kayıt başka hesapta | "gönderi … hesabı için sırada bekliyor…" | `Yeniden dene` | `be/services/captures.py:157` | |

## 6. Kayıt damgası

| # | İşlev | Ayrıntı | Kaynak | Yeni yeri |
|---|---|---|---|---|
| 85 | Başlık | "Kanıt kaydedildi" ya da "Bekleyen kayıt tamamlandı" | `ic/overlay.ts:358` | |
| 86 | Kanonik ad | Uzantısız dosya adı | `ic/overlay.ts:359` | |
| 87 | Özet | SHA-256'nın ilk 12 hanesi (yanıtta 64'ü de var) | `ic/overlay.ts:360` | |
| 88 | Kapsam notu | Kırpıldı, üstü örtülü, kırpma yapılamadı | `ic/overlay.ts:346` | |
| 89 | Yineleme notu | "…ikinci bir kayıt açılmadı." | `ic/overlay.ts:362` | |
| 90 | Saat uyarısı | Bilgisayar saati gönderiden geride | `ic/overlay.ts:364` | |
| 91 | Arşiv notu | "Arşiv işleri kuyruğa alındı." | `ic/overlay.ts:365` | |
| 92 | Kaydedilen kodlama | Kategori, kod ve adları | `ic/overlay.ts:330` | |
| 93 | `Kapat` | Odak buraya gelir | `ic/overlay.ts:224`, `:543` | |

## 7. Kenar formu

| # | İşlev | Ayrıntı | Kaynak | Yeni yeri |
|---|---|---|---|---|
| 94 | Algılanan etkileşimler | Alıntı, yanıt, yeniden paylaşım; "@kaynak → @hedef" | `ic/overlay.ts:34`, `:673` | |
| 95 | Algılanmadı hali | "Etkileşim algılanmadı" | `ic/overlay.ts:673` | |
| 96 | `Anma (elle)` | Kullanıcı adı alanı; yazınca kendiliğinden seçilir | `ic/overlay.ts:584`, `:627` | |
| 97 | Kaynak kimliği | Sayfadan okunamadıysa zorunlu alan | `ic/overlay.ts:597` | |
| 98 | Hedef kimliği | İsteğe bağlı; yoksa kullanıcı adıyla saklanır | `ic/overlay.ts:605` | |
| 99 | Kimliklerin hesaba bağlı kalması | Aday değişince yazılan kimlik kendi hesabında durur | `ic/overlay.ts:589` | |
| 100 | Kayıtlı kimlik önerisi | İki alanda da | `ic/overlay.ts:130` | |
| 101 | Not | İsteğe bağlı, en çok 5000 karakter | `ic/overlay.ts:588` | |
| 102 | Doğrulama | Ad biçimi, aynı hesap, aynı kimlik, rakam dışı kimlik | `ic/meta.ts:128` | |
| 103 | Kimlik çelişkisi | Yakalamadakiyle aynı onay | `ic/overlay.ts:219` | |
| 104 | Bağlantı okunamadı | "…gönderiyi açıp tekrar deneyin." | `ic/overlay.ts:561` | |
| 105 | Sonuç | "Kenar kaydedildi", "kenar #N", tür, yön, hedefin nasıl saklandığı | `ic/overlay.ts:657` | |

## 8. Komut satırı

| # | Komut | Kollar ve çıktı | Kaynak | Yeni yeri |
|---|---|---|---|---|
| 106 | `bulk-archive` | `--handle`, `--urls-file`, `--rest-id`, `--yes`/`-y`, `--confirm-identity`; onay sorusu, eklenen ve atlanan liste | `be/cli.py:102` | |
| 107 | `pending list` | Tamamlanmayı bekleyen gönderiler | `be/cli.py:173` | |
| 108 | `pending archive-only` | Geri alınamaz; onay, `--note`, `--yes` | `be/cli.py:185` | |
| 109 | `archive pending` | Elle bekleyen ve başarısız işler, son hata | `be/cli.py:206` | |
| 110 | `archive manual` | `--browser/--no-browser`; boş atlar, `q` bitirir | `be/cli.py:222` | |
| 111 | `archive retry` | İşi kuyruğa geri koyar | `be/cli.py:268` | |
| 112 | `export edges` | `-o`; verilmezse ekrana | `be/cli.py:275` | |
| 113 | `export case-file` | Hesap kimliği, `-o` | `be/cli.py:281` | |
| 114 | `export manifest` | `--verify`, `-o`; uyuşmazlıkta çıkış kodu 1 | `be/cli.py:290` | |
| 115 | Doğrulama etiketleri | DEĞİŞMİŞ, EKSİK, OKUNAMADI, HASH YOK, KAYIT, KAYITSIZ | `be/cli.py:307` | |
| 116 | Renk dili | Yeşil oldu, sarı dikkat, kırmızı hata; hata `stderr`'e | `be/cli.py:57` | |

## 9. Dışa aktarılan belgeler

| # | Belge | İçerik | Kaynak | Yeni yeri |
|---|---|---|---|---|
| 117 | `edges.csv` | Kaynak, hedef, tür, aşama, bağlantı, gözlem zamanı, kanıt | `be/services/exports.py:33` | |
| 118 | `case-file.json` | Hesap, ad geçmişi, kademe sayıları, kanıtlar, kenarlar | `be/services/exports.py:131` | |
| 119 | Kademe etiketleri | Tam, yalnız arşiv (düşük), henüz kanıt değil | `be/services/exports.py:28` | |
| 120 | Manifest | Dosya başına SHA-256; `verify` ile diskle kıyas | `be/services/exports.py:163` | |

## 10. Ayar ve derleme kolları

| # | Kol | Görünen etkisi | Kaynak | Yeni yeri |
|---|---|---|---|---|
| 121 | `NIT_BACKEND` | Eklentinin konuştuğu adres, hata metninde görünür; yalnız 127.0.0.1 | `extension/scripts/build.mjs:16` | |
| 122 | `NIT_OUT`, `--out` | Derleme klasörü | `extension/scripts/build.mjs:13` | |
| 123 | `NIT_BROWSER`, `NIT_PYTHON`, `--headless` | Uçtan uca test | `extension/scripts/e2e.mjs:32`, `extension/scripts/e2e-run.mjs:21` | |
| 124 | `NIT_PHASE` | Panelin durum satırı ve her kaydın aşaması | `be/config.py:48` | |
| 125 | `NIT_EXTENSION_ID` | Yoksa başlangıçta günlük uyarısı | `be/config.py:54`, `be/main.py:108` | |
| 126 | `NIT_DATA_DIR`, `NIT_PORT` | Veri klasörü, port | `be/config.py:40`, `:44` | |
| 127 | `NIT_ARCHIVE_WORKER`, `NIT_ARCHIVE_MAX_ATTEMPTS`, `NIT_ARCHIVE_TODAY_MIN_INTERVAL_S`, `NIT_WAYBACK_MIN_INTERVAL_S` | Arşiv kuyruğunun işleyişi | `be/config.py:61`–`:66` | |
| 128 | `NIT_WAYBACK_S3_ACCESSKEY` (ya da `NIT_WAYBACK_S3_ACCESS`), `NIT_WAYBACK_S3_SECRET` | Yoksa Wayback işleri elle bekler | `be/config.py:69` | |

## Sorular (hiçbiri kendiliğinden değiştirilmedi)

1. Panelin renkleri sabit koyu; X'in teması okunmuyor. Yeni arayüz `body` arka planından temayı okuyabilir mi?
2. "Kimlik doğrulandı" yalnız sayfa içindeki ad eşleşmesini anlatır; ADR-026'ya göre dış kaynakla çapraz doğrulama yok. Kaynak hep yanında mı dursun, ifade "Kimlik okundu" mu olsun?
3. Kenar formunda yarım form saklanmıyor ve yanıt yineleme bilgisi taşımıyor. Bilerek mi?
4. Damgada yakalama zamanı ve küçük görüntü yok; yanıt bunları döndürmüyor. Göstermek mesaj sözleşmesini değiştirir (ARCHITECTURE: görüntü mesajlaşmadan geçmez). İstenir mi?
5. Gönderi bugün yalnız çekimden önce görünür alana kaydırılıyor. Panel açılırken de kaydırılabilir mi?
6. 79. satırda yeniden deneme düğmesi yok, yalnız ipucu var. Böyle mi kalsın?
7. Harfle kod seçme bugün yok; üç yön de getiriyor. Etkileşim değişikliği olarak kabul mü?
