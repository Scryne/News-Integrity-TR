# Arayüz işlev envanteri

Arayüz sıfırdan tasarlanmadan önceki işlevlerin koddan sayımı (`8cbd300`, 2027-01-01) ve her birinin yeni arayüzdeki yeri. Kaynak sütunu eski kodu gösterir. Hiçbir işlev kaldırılmadı.

**Yeni yeri** sütununun sonundaki harf nasıl sınandığını söyler: **U** uçtan uca test (`npm run e2e`), **B** birim testi, **P** backend testleri (`pytest`), **H** gerçek eklentide elle yazılmış hal denemesi (X benzeri sayfa, geçici veri), **A** axe ve klavye turu, **G** görüntüye bakarak, **K** yalnız kod okuyarak; çalışırken denenmedi.

Yol kısaltmaları: `ic/` = `extension/src/content/`, `arka/` = `extension/src/background/`, `be/` = `backend/app/`. İki noktadan sonraki sayı satır numarasıdır.

## 0. Yüzeyler

| # | Yüzey | Bugün | Kaynak | Yeni yeri |
|---|---|---|---|---|
| 1 | Gönderi düğmeleri | Her gönderide `nit-strip` gölge kökü | `ic/index.ts:16` |Avatarın altında iki küçük tuş (`index.ts`, `placement.ts`); U |
| 2 | Yakalama paneli | Sağda 400 px, koyu, `nit-panel` gölge kökü | `ic/overlay.ts:384`, `ic/panel.ts` |Alttan gelen klavye, `data-kind="capture"` (`capture-form.ts`, `panel.ts`); U |
| 3 | Kenar paneli | Aynı kabuk, ayrı form | `ic/overlay.ts:554` |Aynı kabuk, dar, `data-kind="edge"` (`edge-form.ts`); U |
| 4 | Eklenti adı ve açıklaması | "News Integrity TR — Kanıt Yakalama", kısa ad "NIT Kanıt" | `extension/static/manifest.json` |Değişmedi (`manifest.json`); K |
| 5 | Eklenti simgesi | 16, 48, 128 px; derleme sırasında çizilir, renkler betiğe gömülü | `extension/scripts/build.mjs` |Koyu tuş üstünde iki kırpma köşesi arasında etiket (`build.mjs`); G |
| 6 | Araç çubuğu açılır penceresi | **Yok** (manifest'te `action` yok) | `extension/static/manifest.json` |Yine yok; eklenmedi |
| 7 | Seçenekler sayfası | **Yok** (`options_ui` yok) | `extension/static/manifest.json` |Yine yok; eklenmedi |
| 8 | Komut satırı | Typer, dört grup | `be/cli.py` |Değişmedi; P |
| 9 | Dışa aktarılan belgeler | CSV, iki JSON | `be/services/exports.py` |Değişmedi; P |
| 10 | Kanıt yan dosyası | Görüntünün yanında mühürlü JSON | `be/services/evidence_store.py` |Değişmedi; P, U |
| 11 | Backend günlüğü | Başlangıç bilgisi, uyarılar, ayar hatası | `be/main.py:48`, `:108`, `:160` |Değişmedi; U |

## 1. Gönderi düğmeleri

| # | İşlev | Ayrıntı | Kaynak | Yeni yeri |
|---|---|---|---|---|
| 12 | `Yakala` | İpucu: "Bu gönderiyi kanıt olarak kodla ve kaydet" | `ic/index.ts:124` |Üst tuş; dar satırda simge, adı aynı; U |
| 13 | `Kenar` | İpucu: "Bu gönderideki etkileşimi kenar olarak kaydet" | `ic/index.ts:125` |Alt ya da sağdaki tuş; U |
| 14 | Erişilebilirlik | `aria-haspopup="dialog"`, görünür klavye odağı, `lang="tr"` | `ic/index.ts:101` |Aynen; A |
| 15 | Geri planda durma | %82 opaklık; üzerine gelince ya da odakta tam | `ic/index.ts:19` |Opaklık kalktı: düğmeler artık hiçbir şeyin üstünde değil, tema renginde sakin durur; G |
| 16 | Yerleşim | X'in kendi düğmelerinin soluna; pencere boyutu değişince yeniden | `ic/index.ts:139`, `:166` |Avatarın altı → başlık boşluğu → kendi satırı; U (1280, 1024, 390, 320) |
| 17 | Yeni gelen gönderiler | DOM değişince 150 ms gecikmeyle süslenir | `ic/index.ts:151`, `:159` |Aynı gecikme; U |
| 18 | Gönderiyi açmama | Tık ve tuş olayları X'e geçmez | `ic/index.ts:97` |Aynen; U |
| 19 | Doğru gönderiyi izleme | Satır yeniden kullanılsa da gönderi kimliğiyle bulunur | `ic/index.ts:39` (`PostRef`) |Aynen; U |
| 20 | Çekimde gizlenme | Düğmeler görüntüye girmez, çekim sırasında yenisi eklenmez | `ic/index.ts:62`, `:151` |Yerleşimden de çıkarlar; U (piksel kıyası) |
| 21 | Hareket azaltma | Geçişler kapanır | `ic/index.ts:28` |Aynen; U |

## 2. Panel kabuğu (iki panelde ortak)

| # | İşlev | Ayrıntı | Kaynak | Yeni yeri |
|---|---|---|---|---|
| 22 | Başlık ve alt başlık | Panelin adı, bir cümle açıklama | `ic/panel.ts:46` |Ad ekran okuyucuya, açıklama şeridin sağındaki yazıda; yüklenirken ad görünür; A |
| 23 | Durum satırı | "aşama VK1 · kod kitabı 1.1" | `ic/overlay.ts:410` |Kimlik satırının sağ ucu; H |
| 24 | ✕ düğmesi | Adı "Paneli kapat" | `ic/panel.ts:53` |Sağ üst; U |
| 25 | `Esc` | Kapatır; odak sayfa gövdesindeyken de çalışır | `ic/panel.ts:143`, `:150` |Aynen; `Vazgeç` tuşunda "Esc" yazar; U |
| 26 | `Ctrl+Enter` / `Cmd+Enter` | Ana düğmeye basar; basılı tutmak ikinci kez göndermez | `ic/panel.ts:153` |Aynen; `Kanıtı kaydet` tuşunda "Ctrl ↵" yazar; U |
| 27 | `Tab` döngüsü | Odak panelde kalır | `ic/panel.ts:156` |Aynen; A, U |
| 28 | Tuşların X'e sızmaması | Not yazarken X kısayolları (beğen, paylaş) tetiklenmez | `ic/panel.ts:139` |Panel açıkken bütün tuşlar; sayfadaki yazı alanı ayrık; U |
| 29 | IME koşulu | Karakter birleştirme sürerken kısayol çalışmaz | `ic/panel.ts:149` |Kod tuşlarını da kapsar; U, B |
| 30 | Meşgul hali | Kapanmaz, yeniden açılmaz; `aria-busy`, `aria-disabled` | `ic/panel.ts:93` |Aynen; H |
| 31 | Çekimde gizlenme | Panel görüntüye girmez, odak sonra geri verilir | `ic/panel.ts:104` |Köşe işaretleriyle birlikte; U |
| 32 | Odağın dönüşü | Kapanınca paneli açan düğmeye | `ic/panel.ts:84` |Aynen; U |
| 33 | Geç gelen cevap | Kapanmış ya da başka gönderiye geçmiş panele yazılmaz | `ic/panel.ts:46` (`generation`) |Aynen (`panel.ts` `generation`); K |
| 34 | Sorun alanı | Düğmelerin hemen üstünde, kaydırmadan görünür | `ic/panel.ts:124` |Tuşların üstünde, kimliğin altında; U, H |
| 35 | Alt satır | "Ctrl+Enter kaydeder · Esc kapatır", `Vazgeç`, ana düğme | `ic/overlay.ts:228` |Klavyedeki Esc ve Enter yerlerinde iki tuş; U |
| 36 | Dar ekran | 480 px altında 85dvh alt sayfa; kısayol satırı gizli | `ic/overlay-styles.ts:21` |899 px altında sekmeler, 699 px altında alt sayfa, kaydet altta sabit; U, G |
| 37 | Yüksek karşıtlık | `forced-colors` için seçim ve damga çerçevesi | `ic/overlay-styles.ts:125` |Seçili tuşta 3 px çerçeve; G |
| 38 | Hareket azaltma | Geçişler kapanır | `ic/overlay-styles.ts:126` |Bütün geçişler kapanır, kaydırma anında; U |

## 3. Yakalama formu

| # | İşlev | Ayrıntı | Kaynak | Yeni yeri |
|---|---|---|---|---|
| 39 | Gönderi özeti | @ad, gönderi zamanı ya da "zaman okunamadı" | `ic/overlay.ts:79`, `:85` |Kimlik satırı; H |
| 40 | Gönderi metni | En çok beş satır ya da "(metin yok ya da yalnız medya)" | `ic/overlay.ts:97` |Kimlik satırında tek satır; tam metin üstteki gönderide açık, damgada iki satır; H |
| 41 | Gönderi numarası | "gönderi …" | `ic/overlay.ts:98` |Kimlik satırının sağı; U |
| 42 | Kısaltılmış metin uyarısı | "X bu metni kısaltmış…" | `ic/overlay.ts:99` |Kimliğin altında simgeli satır; U |
| 43 | Ad uyuşmazlığı uyarısı | "Satırda @a, bağlantıda @b yazıyor; bu yüzden kimlik okunmadı." | `ic/overlay.ts:102` |Aynı yer; H |
| 44 | Kimlik doğrulandı | Kaynağıyla: takip düğmesi, profil başlığı, açık kart; sayısal kimlik görünür | `ic/overlay.ts:106`, `:267` |"Kimlik okundu (kaynak) numara"; U |
| 45 | Kimlik okunamadı | Nedeni ve ne yapılacağı | `ic/overlay.ts:280` |Kimlik alanının yanında; U |
| 46 | Elle `rest_id` alanı | Sayısal klavye, en çok 25 hane | `ic/overlay.ts:122` |Aynı kutuda; U |
| 47 | `Kayıtlı kimliği kullan` | Ad daha önce kaydedildiyse; birden çok kimlik varsa hepsi | `ic/overlay.ts:130` |Alanın yanında, hepsi; H |
| 48 | Kategori | 5 seçenek, zorunlu | `ic/overlay.ts:419` |Alt sıranın C V B N M tuşları, yerel radyo; U |
| 49 | H ekseni | H1–H8, Haber Manipülasyonu | `ic/overlay.ts:286`, `taxonomy.json` |1–8 tuşları; U |
| 50 | E ekseni | E1–E7, Etkileşim Manipülasyonu | `ic/overlay.ts:286`, `taxonomy.json` |Q–U tuşları; U |
| 51 | I ekseni | I1–I5, İçerik İstismarı | `ic/overlay.ts:286`, `taxonomy.json` |A–G tuşları; U |
| 52 | Y ekseni | Y1–Y2, Yayın Sonrası Bütünlük | `ic/overlay.ts:286`, `taxonomy.json` |Z, X tuşları; U |
| 53 | Çoklu seçim | Her kod bağımsız açılır, kapanır | `ic/overlay.ts:292` |Her tuş bağımsız; ikinci basış geri alır; U |
| 54 | Kod tanımı | İpucunda ve seçilince altında; "EN:" karşılığıyla | `ic/overlay.ts:299` |Son basılan kodun tanımı şeridin sağında; ipucu da durur; A |
| 55 | Kod sayacı | "En az bir kod seçin" / "N kod seçili" | `ic/overlay.ts:288` |Şeridin başında; U |
| 56 | Etkileşimi de kaydet | Alıntı, yanıt; alıntı baştan seçili, `Kaydetme` seçeneği var | `ic/overlay.ts:388`, `:440` |Kimliğin yanında seçenekler; U |
| 57 | Not | İsteğe bağlı, en çok 5000 karakter | `ic/overlay.ts:426` |Boş üç tuşun yerinde; U |
| 58 | Yarım form saklama | Gönderi başına kod, kategori, not, kimlik ve kenar seçimi (sayfa açık kaldıkça) | `ic/overlay.ts:263`, `:384` |Aynen; U |
| 59 | Geri yükleme bildirimi | "Bu gönderi için yarım kalan kodlama geri yüklendi." + `Temizle` | `ic/overlay.ts:457` |Tuşların üstünde tek satır; U |
| 60 | Kod kitabı değişince | Artık olmayan kod ve kategori seçimden düşer | `ic/overlay.ts:412` |Aynen (`capture-form.ts` `show`); B |
| 61 | Yükleniyor | "Kod listesi yükleniyor…" | `ic/overlay.ts:397` |Boş tuşlar ve durum yazısı; U |
| 62 | İlk odak | Kimlik eksikse kimlik alanı, değilse kategori | `ic/overlay.ts:546` |Kimlik eksikse kimlik alanı; değilse panelin kendisi, harfler hemen çalışır, ilk Tab ilk koda gider; U |
| 63 | `Kanıtı kaydet` | Kaydederken "Kaydediliyor…" | `ic/overlay.ts:238`, `:545` |İki sıra boyunda Enter tuşu; U |

## 4. Kaydetme sırasındaki denetimler

| # | İşlev | Ayrıntı | Kaynak | Yeni yeri |
|---|---|---|---|---|
| 64 | Eksik alan listesi | Hepsi birden; alan işaretlenir, ilkine odaklanılır | `ic/overlay.ts:156`, `:165` |Aynen; kod eksikse şeritteki sayaç da işaretlenir; U |
| 65 | Alan iletileri | Kimlik gerekli / yalnız rakam, kategori, kod, bağlantı okunamadı | `ic/meta.ts:70` |Aynen; U |
| 66 | Yeniden paylaşım engeli | Satır içi kenar olarak kaydedilmez, `Kenar`a yönlendirir | `ic/meta.ts:87` |Seçenek olarak sunulmaz, `Kenar`da durur; H, B |
| 67 | Backend yoklaması | Kaydetmeden önce; kapalıysa çekim yapılmaz | `ic/overlay.ts:520` |Aynen; U, H |
| 68 | Aşama ya da kitap değişti | "Backend yeniden başlatılmış…", form yenilenir, seçimler gözden geçirilir | `ic/overlay.ts:526` |Aynen; seçimler durur; H |
| 69 | Gönderiyi yeniden okuma | Gönderi, ad ya da kimlik değiştiyse hiçbir şey kaydedilmez | `ic/meta.ts:52`, `ic/overlay.ts:489` |Aynen; U, B |
| 70 | Görünür alana getirme | Çekimden önce gönderi kaydırılır, görselleri beklenir | `ic/viewport.ts:76` |Aynen; ayrıca panel açılırken yalnız örtülen gönderi kayar; U |
| 71 | Çekim denemeleri | Sayfa oynarsa yeniden; durmazsa kırpmasız tam ekran | `arka/index.ts:195` |Aynen; U |
| 72 | Yineleme koruması | `request_id`: kaybolan yanıttan sonra aynı kayıt döner | `ic/overlay.ts:497`, `be/services/captures.py` |Aynen; U |

## 5. Hata halleri

Ortak düzen: başlık, neden, ipucu, eylem (`ic/overlay.ts:180`–`:220`).

| # | Hal | Başlık | Eylem | Kaynak | Yeni yeri |
|---|---|---|---|---|---|
| 73 | Arka uç kapalı | "Yerel backend'e ulaşılamıyor"; cevap yok / zamanında cevap vermedi; başlatma komutu | `Yeniden dene` | `ic/overlay.ts:181`, `arka/index.ts:75` |Aynı düzen, tek düğme; U |
| 74 | Yanıt kayboldu | "Gönderim sırasında backend bağlantısı koptu… kanıt o arada kaydedildiyse aynı kayıt döner." | `Yeniden dene` | `arka/index.ts:252` |Aynen; U |
| 75 | Reddedildi | "Kayıt reddedildi"; girdiler durur | `Yeniden dene` | `ic/overlay.ts:182` |Aynen; U |
| 76 | Kimlik çelişkisi | "Bu kimlik kayıtlarla çelişiyor"; iki yönlü açıklama | `Yine de bu kimlikle kaydet` | `ic/overlay.ts:183`, `be/services/accounts.py:87`, `:96` |Aynen; H |
| 77 | Sunucu hatası | "Kayıt tamamlanamadı"; disk dolu, yazılamadı, doğrulanamadı, veritabanı meşgul | `Yeniden dene` | `ic/overlay.ts:184`, `be/errors.py:19`, `be/main.py:132` |Aynen; U (500) |
| 78 | Görüntü alınamadı | x.com dışı, başka sekmeye geçildi, tarayıcı vermedi | `Yeniden dene` | `ic/overlay.ts:185`, `arka/index.ts:137`–`:159` |Aynen; U (başka sekme) |
| 79 | Yanlış ya da kaybolan gönderi | "Gönderi artık sayfada değil"; kodlama saklanır | Yok, ipucu `Yakala`ya yönlendirir | `ic/overlay.ts:186`, `:199` |`Yeniden dene` düğmesi geldi; U |
| 80 | Eklenti güncellendi | "Sayfanın yenilenmesi gerekiyor"; notu kopyalama uyarısı | `Sayfayı yenile` | `ic/overlay.ts:187`, `ic/client.ts:16` |Aynen; U |
| 81 | Arka plan sustu | "Eklentinin arka planı cevap vermedi" | `Yeniden dene` | `ic/client.ts:20` |Aynen (`client.ts`); K |
| 82 | Zaman aşımı | Kısa istek 8 sn, kanıt gönderimi 60 sn | `Yeniden dene` | `arka/index.ts:35` |Aynen; H (kısa istek) |
| 83 | Alan doğrulama iletileri | Backend'in Türkçe alan hataları | `Yeniden dene` | `be/errors.py:59`, `arka/index.ts:52` |Aynen; U (422) |
| 84 | Bekleyen kayıt başka hesapta | "gönderi … hesabı için sırada bekliyor…" | `Yeniden dene` | `be/services/captures.py:157` |Aynen; H |

## 6. Kayıt damgası

| # | İşlev | Ayrıntı | Kaynak | Yeni yeri |
|---|---|---|---|---|
| 85 | Başlık | "Kanıt kaydedildi" ya da "Bekleyen kayıt tamamlandı" | `ic/overlay.ts:358` |Basılan etiketin başlığı; U, H |
| 86 | Kanonik ad | Uzantısız dosya adı | `ic/overlay.ts:359` |Etiketin en büyük yazısı; U |
| 87 | Özet | SHA-256'nın ilk 12 hanesi (yanıtta 64'ü de var) | `ic/overlay.ts:360` |Artık 64 hanenin tamamı; U |
| 88 | Kapsam notu | Kırpıldı, üstü örtülü, kırpma yapılamadı | `ic/overlay.ts:346` |Etiketin altında; U, H |
| 89 | Yineleme notu | "…ikinci bir kayıt açılmadı." | `ic/overlay.ts:362` |Aynı yer; U |
| 90 | Saat uyarısı | Bilgisayar saati gönderiden geride | `ic/overlay.ts:364` |Aynı yer; U |
| 91 | Arşiv notu | "Arşiv işleri kuyruğa alındı." | `ic/overlay.ts:365` |Aynı yer; U |
| 92 | Kaydedilen kodlama | Kategori, kod ve adları | `ic/overlay.ts:330` |"Bu gönderide gözlenen" altında; kategori kimlik satırında; U |
| 93 | `Kapat` | Odak buraya gelir | `ic/overlay.ts:224`, `:543` |Etiketin sağ altı; U |

## 7. Kenar formu

| # | İşlev | Ayrıntı | Kaynak | Yeni yeri |
|---|---|---|---|---|
| 94 | Algılanan etkileşimler | Alıntı, yanıt, yeniden paylaşım; "@kaynak → @hedef" | `ic/overlay.ts:34`, `:673` |Sol sütunda seçenekler, yön şeritte de yazar; U, H |
| 95 | Algılanmadı hali | "Etkileşim algılanmadı" | `ic/overlay.ts:673` |Aynı yer; H |
| 96 | `Anma (elle)` | Kullanıcı adı alanı; yazınca kendiliğinden seçilir | `ic/overlay.ts:584`, `:627` |Seçeneklerin sonuncusu; U |
| 97 | Kaynak kimliği | Sayfadan okunamadıysa zorunlu alan | `ic/overlay.ts:597` |Sağ sütun; H |
| 98 | Hedef kimliği | İsteğe bağlı; yoksa kullanıcı adıyla saklanır | `ic/overlay.ts:605` |Sağ sütun; U, H |
| 99 | Kimliklerin hesaba bağlı kalması | Aday değişince yazılan kimlik kendi hesabında durur | `ic/overlay.ts:589` |Aynen; H |
| 100 | Kayıtlı kimlik önerisi | İki alanda da | `ic/overlay.ts:130` |İki alanda da; U, H |
| 101 | Not | İsteğe bağlı, en çok 5000 karakter | `ic/overlay.ts:588` |Sol alt; U |
| 102 | Doğrulama | Ad biçimi, aynı hesap, aynı kimlik, rakam dışı kimlik | `ic/meta.ts:128` |Aynen; H, B |
| 103 | Kimlik çelişkisi | Yakalamadakiyle aynı onay | `ic/overlay.ts:219` |Aynen; H |
| 104 | Bağlantı okunamadı | "…gönderiyi açıp tekrar deneyin." | `ic/overlay.ts:561` |Aynen; H |
| 105 | Sonuç | "Kenar kaydedildi", "kenar #N", tür, yön, hedefin nasıl saklandığı | `ic/overlay.ts:657` |Aynı etiket biçimi; U, H |

## 8. Komut satırı

| # | Komut | Kollar ve çıktı | Kaynak | Yeni yeri |
|---|---|---|---|---|
| 106 | `bulk-archive` | `--handle`, `--urls-file`, `--rest-id`, `--yes`/`-y`, `--confirm-identity`; onay sorusu, eklenen ve atlanan liste | `be/cli.py:102` |Değişmedi; P, H |
| 107 | `pending list` | Tamamlanmayı bekleyen gönderiler | `be/cli.py:173` |Değişmedi; P, H |
| 108 | `pending archive-only` | Geri alınamaz; onay, `--note`, `--yes` | `be/cli.py:185` |Değişmedi; P |
| 109 | `archive pending` | Elle bekleyen ve başarısız işler, son hata | `be/cli.py:206` |Değişmedi; P |
| 110 | `archive manual` | `--browser/--no-browser`; boş atlar, `q` bitirir | `be/cli.py:222` |Değişmedi; P |
| 111 | `archive retry` | İşi kuyruğa geri koyar | `be/cli.py:268` |Değişmedi, backend kodu aynı; K |
| 112 | `export edges` | `-o`; verilmezse ekrana | `be/cli.py:275` |Değişmedi; P |
| 113 | `export case-file` | Hesap kimliği, `-o` | `be/cli.py:281` |Değişmedi; P |
| 114 | `export manifest` | `--verify`, `-o`; uyuşmazlıkta çıkış kodu 1 | `be/cli.py:290` |Değişmedi; P, H |
| 115 | Doğrulama etiketleri | DEĞİŞMİŞ, EKSİK, OKUNAMADI, HASH YOK, KAYIT, KAYITSIZ | `be/cli.py:307` |Değişmedi; P |
| 116 | Renk dili | Yeşil oldu, sarı dikkat, kırmızı hata; hata `stderr`'e | `be/cli.py:57` |Değişmedi; P |

## 9. Dışa aktarılan belgeler

| # | Belge | İçerik | Kaynak | Yeni yeri |
|---|---|---|---|---|
| 117 | `edges.csv` | Kaynak, hedef, tür, aşama, bağlantı, gözlem zamanı, kanıt | `be/services/exports.py:33` |Değişmedi; P |
| 118 | `case-file.json` | Hesap, ad geçmişi, kademe sayıları, kanıtlar, kenarlar | `be/services/exports.py:131` |Değişmedi; P |
| 119 | Kademe etiketleri | Tam, yalnız arşiv (düşük), henüz kanıt değil | `be/services/exports.py:28` |Değişmedi; P |
| 120 | Manifest | Dosya başına SHA-256; `verify` ile diskle kıyas | `be/services/exports.py:163` |Değişmedi; P |

## 10. Ayar ve derleme kolları

| # | Kol | Görünen etkisi | Kaynak | Yeni yeri |
|---|---|---|---|---|
| 121 | `NIT_BACKEND` | Eklentinin konuştuğu adres, hata metninde görünür; yalnız 127.0.0.1 | `extension/scripts/build.mjs:16` |Değişmedi; U |
| 122 | `NIT_OUT`, `--out` | Derleme klasörü | `extension/scripts/build.mjs:13` |Değişmedi; U |
| 123 | `NIT_BROWSER`, `NIT_PYTHON`, `--headless` | Uçtan uca test | `extension/scripts/e2e.mjs:32`, `extension/scripts/e2e-run.mjs:21` |Değişmedi; U |
| 124 | `NIT_PHASE` | Panelin durum satırı ve her kaydın aşaması | `be/config.py:48` |Kimlik satırı; H |
| 125 | `NIT_EXTENSION_ID` | Yoksa başlangıçta günlük uyarısı | `be/config.py:54`, `be/main.py:108` |Değişmedi; U |
| 126 | `NIT_DATA_DIR`, `NIT_PORT` | Veri klasörü, port | `be/config.py:40`, `:44` |Değişmedi; U |
| 127 | `NIT_ARCHIVE_WORKER`, `NIT_ARCHIVE_MAX_ATTEMPTS`, `NIT_ARCHIVE_TODAY_MIN_INTERVAL_S`, `NIT_WAYBACK_MIN_INTERVAL_S` | Arşiv kuyruğunun işleyişi | `be/config.py:61`–`:66` |Değişmedi, backend kodu aynı; K |
| 128 | `NIT_WAYBACK_S3_ACCESSKEY` (ya da `NIT_WAYBACK_S3_ACCESS`), `NIT_WAYBACK_S3_SECRET` | Yoksa Wayback işleri elle bekler | `be/config.py:69` |Değişmedi, backend kodu aynı; K |

## Soruların cevapları (2027-01-01)

1. Tema sayfanın arka planından okunur; okunamazsa açık tema. Panel açıkken değişirse uyar.
2. İfade "Kimlik okundu", kaynağı hep yanında.
3. Kenar formu da gönderi başına saklanır. Kenar yanıtı yineleme bilgisi taşımaz; eklemek backend sözleşmesini değiştirir, **açık soru**.
4. Damgada küçük görüntü yok; mesaj sözleşmesi değişmedi.
5. Panel açılırken yalnız örteceği gönderi kaydırılır.
6. Kaybolan gönderide `Yeniden dene` var.
7. Harfle kod seçme var; eşleme `taxonomy.json`'dan türer, tuşa sığmayan kod tıklanır ve Tab'la ulaşılır.
