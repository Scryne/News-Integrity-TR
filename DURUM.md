# DURUM — News Integrity TR — X kanıt yakalama araç seti

> **Ne bu dosya:** sertifika değil **envanter**. Ölçülen gerçek durum; "doğrulanmadı" yazan satır kusur değil, kayıt.
> Kapanış standardı: `ScryneOS/🎯 100-Command-Center/Kapanis-Standardi.md`

**Ölçüm tarihi:** 2026-12-31 (denetim turu 7; önceki: 2026-11-25)

**Yayına hazır karnesi (2026-11-25):** Kod ✅ · Ürün ✅ (fikstür x.com'da uçtan uca) · Ön yüz ✅ (vitrin: siniyor) · Belge ✅ ·
Kapı: ağaç temiz (`.docx` meta verisi temiz), geçmişte `f8eaf91` (11-03 `gh pr merge`) gerçek e-posta kimliği ve eski
fikstür hesabı `@gundemhaber`; geçmişi yeniden yazma kararı Scryne'da · Dış: canlı x.com'da ilk yakalama (Scryne'ın oturumu),
Gün 7 saha turu. Bundan sonra bulunan "v2 fikirleri"ne girer.

## 2027-01-01: yeni arayüz (`arayuz-kapi-b` dalı, birleştirilmedi)

Panel alttan açılan bir kodlama klavyesi oldu: `DESIGN.md`, ADR-033. 128 işlevin yeni yeri ve nasıl sınandığı:
`docs/arayuz-islev-envanteri.md`. Backend, API ve dışa aktarma biçimleri değişmedi.

- **Ölçüm:** eklenti tsc + **72** birim + derleme; uçtan uca **88** denetim (önce 35), X'inki gibi sıkı CSP altında;
  saklanan iki görüntü çıplak sayfayla piksel piksel aynı (dört yerleşim, üç tema).
- **Yapılmadı:** canlı x.com'da deneme, gerçek telefonda deneme, README kareleri.

## 2026-12-31: denetim turu 7

48 bulgu, hepsi kapalı: `docs/denetim-2026-12-30.md`. Yeni kararlar ADR-030…032.

- **Ölçüm:** backend pytest **149** (önce 55), ruff temiz; eklenti tsc + **56** birim (önce 26) + derleme; uçtan uca
  **35** denetim (önce 15), Edge pencereli ve Chromium başsız, tek komut `npm run e2e`, artık CI'da.
  `npm audit` 0 (önce 2), `pip-audit` 0.
- **Değişen davranış:** elle yazılan kimlik kayıtla çelişirse onay ister; elle yapıştırılan arşiv bağlantısı o gönderinin
  değilse reddedilir; aynı veri klasöründe ikinci backend açılmaz; başka sitelerden gelen istek reddedilir.
- **Scryne'da:** eklentiyi yeniden derle (`npm run build`), kartında Yenile'ye bas, açık X sekmelerini yenile. Canlı
  x.com'da ilk yakalama ve Gün 7 saha turu hâlâ yapılmadı.

## 2026-11-25

- **Fikstür hesabı:** test ve e2e fikstüründe tek gerçek görünen hesap `@gundemhaber` / "Gündem Haber" idi, manipülasyon
  kodlarıyla etiketli; diğerleri açıkça uydurma (`@hedefhesap`, `@kaynakhesap`). `@ornekhaber` / "Örnek Haber Hesabı"
  oldu (X adı en çok 15 karakter: ilk denenen 16 karakterlik ad ayıklayıcıda 12 testi düşürdü, kural doğru çalışıyor).
- **Ölçüm:** eklenti `npm run check` (tsc + 26 birim + derleme) temiz; backend pytest 55; Edge E2E 15/15 (ayrı veri kökü,
  port 8771; 8766 bu makinede Matbaa panelinde). `dist/` yeniden bu makinenin backend'ine (8770) derlendi. `npm audit` 0.
- **Proje sistemi:** `.claude/state.json` eklendi (aşama "olduğu gibi"); oturum bağlamı artık enjekte ediliyor.

## v2 fikirleri

- (yok; bulunan buraya)

---

**Önceki ölçüm: 2026-11-13**
**Tek cümle:** MVP yazıldı (PLAN Faz 0–5): backend yazma yolu, arşiv kuyruğu, CLI, dışa aktarımlar ve
MV3 eklentisi; gerçek tarayıcıda fixture x.com sayfasıyla uçtan uca sınandı. Kalan tek şey canlı x.com'da
oturum açık bir ilk yakalama ve Gün 7 saha turu.

## Ne çalışıyor (kanıtıyla)

- **Faz 0 kapalı:** S1 GO (ADR-026), S2 manuel öncelik (ADR-024/025), S3 GO + 2026-10-31 eki: x.com host izni
  `captureVisibleTab`'a yetmiyor (ADR-028), kırpmada kenar yuvarlaması 1 px kaymayı kapattı (`docs/SPIKES.md`).
- **Backend** (`backend/`, FastAPI + SQLite + Alembic 0001–0003): yakalama, birleştirme, kenarlar, hesaplar,
  arşiv işçisi, CLI (`python -m app.cli`), edges.csv / case-file / manifest `?verify`.
  `pytest`: **55 geçti**. Mutasyon denemesi: 10 bilinçli hatanın 10'u yakalandı.
- **Eklenti** (`extension/`, TypeScript strict + esbuild): x-dom çıkarıcıları (ADR-026 merdiveni, öz-denetim),
  Shadow DOM kanıt paneli (Türkçe, `DESIGN.md`), servis çalışanında yakalama + kırpma + gönderim.
  `npm run check`: tip denetimi + **26 birim testi** + derleme.
- **Uçtan uca** (`extension/scripts/e2e.mjs`, Edge 156, gerçek backend, x.com fixture'dan sunulur, ağ yok):
  **15/15** — backend kapalıyken okunur hata ve "Yeniden dene", doğrulama, kayıt mührü, alıntı kenarı,
  elle rest_id, kenar paneli, manifest doğrulaması, kırpma boyutu = gönderi × dpr, kırpmada panel/düğme
  pikseli 0.
- **CI** (`.github/workflows/ci.yml`, 2026-11-03): her push ve PR'da iki iş — backend (Python 3.12,
  `pip install -r requirements-dev.txt`, `pytest -q`) ve eklenti (Node 22, `npm ci`, `npm run check`).
  Yerelde aynı komutlarla ölçüldü: Python 3.12.3'te **55 geçti**, Node 22'de 26 birim testi + derleme temiz.
  Uçtan uca (`e2e.mjs`) CI'da yok: gerçek bir Edge/Chrome ister.

- **2026-11-13 denetimi:** `pytest` 55 geçti; `npm run check` (tip + 26 birim + derleme) temiz; `npm audit` 0,
  `pip-audit` 0; CI son koşular yeşil, açık PR yok. Uçtan uca 15/15 (Edge, temiz veri klasörü). CLI çıktıları açılıp
  okundu: `export edges` CSV, `export case-file` JSON, `export manifest --verify` (9 dosya eşleşiyor), `archive pending`.
  Düzeltilen: `npm run check` artık `build-check/`e derler (önceden tarayıcıya yüklü, başka porta derlenmiş `dist/`i ezip 8765'e döndürüyordu); başarı ekranı mührün yanında kaydedilen kategori ve kodları gösterir.

- **2026-11-16:** arşiv işçisi hataları ve toplu bağlantı listesinin atlama gerekçeleri Türkçe (CLI `archive pending`
  ve API cevabında görünüyordu, İngilizceydi). `pytest` 55 geçti.

## Doğrulanmadı / bilinen sınırlar

- **Canlı x.com:** çıkarıcı fixture'ları sentetik (S1 çıktısındaki işaretlemeye göre kuruldu). İlk gerçek
  yakalama Scryne'ın oturum açık tarayıcısında yapılmalı; X işaretlemesi değiştiyse yalnız `x-dom.ts` değişir.
- **Arşiv:** X bağlantıları için iki servis de elle (SPN2 x.com'u engelliyor, archive.today CAPTCHA). Otomatik
  yol X dışı bağlantılar ve engelin kalktığı gün için hazır; archive.org'a istisna talebi gönderilmedi
  (dışarı giden mesaj, Scryne'ın işi).
- **Takipçi sayısı** yalnız yazarın profil sayfasında ve kısaltılmamış gösterimde okunur ("48,2 B" reddedilir).
- **Gün 7 saha turu** (~20 yakalama, ≥3 hesap, bir toplu arşiv + tamamlama) yapılmadı.

## Sonraki adım

1. `backend/` → `python -m app.main`, `extension/` → `npm run build`, `dist/` klasörünü yükle, kimliği `.env`'e yaz.
2. Bir hesabın profilinden canlı bir yakalama; `export manifest --verify`.
3. PLAN Gün 7.
