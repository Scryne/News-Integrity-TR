---
version: alpha
name: News Integrity TR — Etiket makinesi
description: X'in üstünde açılan kodlama klavyesi. Her kod bir tuş, her kayıt makinenin bastığı bir etiket.
colors:
  body: "#C3D0DB"
  body-low: "#AEBECB"
  rim: "#DCE5EC"
  groove: "#6E8394"
  well: "#D0DBE4"
  key: "#FBFDFE"
  key-low: "#E6EDF2"
  key-edge: "#8195A5"
  ink: "#16232E"
  soft: "#33475A"
  tape: "#FFFEF8"
  tape-ink: "#171B1F"
  tape-soft: "#4A5156"
  tape-line: "#C9C7BA"
  axis-0: "#3B45B5"
  axis-1: "#94480A"
  axis-2: "#0B635C"
  axis-3: "#86327F"
  axis-k: "#2C3E4E"
  on-axis: "#FFFFFF"
  enter: "#1D3244"
  enter-low: "#14242F"
  enter-edge: "#071019"
  enter-ink: "#FFFFFF"
  note: "#FFE9CC"
  note-ink: "#5C2E00"
  focus: "#16232E"
  mark: "#16232E"
  mark-halo: "#FFFFFF"
typography:
  body:
    fontFamily: Atkinson Hyperlegible Next
    fontSize: 13px
    lineHeight: 1.35
    fontWeight: 450
  key-name:
    fontFamily: Atkinson Hyperlegible Next
    fontSize: 12.5px
    lineHeight: 1.16
    fontWeight: 530
  key-letter:
    fontFamily: Atkinson Hyperlegible Mono
    fontSize: 15px
    lineHeight: 1
    fontWeight: 700
  code:
    fontFamily: Atkinson Hyperlegible Mono
    fontSize: 12px
    lineHeight: 1
    fontWeight: 700
  tape-code:
    fontFamily: Atkinson Hyperlegible Mono
    fontSize: 15px
    fontWeight: 750
  canonical:
    fontFamily: Atkinson Hyperlegible Mono
    fontSize: 24px
    lineHeight: 1.2
    fontWeight: 700
    letterSpacing: -0.03em
  action:
    fontFamily: Atkinson Hyperlegible Next
    fontSize: 15px
    lineHeight: 1.2
    fontWeight: 700
rounded:
  tape: 3px
  field: 7px
  key: 8px
  notice: 10px
  panel: 20px
spacing:
  key-gap: 6px
  key-lip: 3px
  stagger: 14px
  panel-inset: 16px
  viewport-gap: 12px
---

# Etiket makinesi

## Overview

Araştırmacı X'te bir gönderiye bakar, gördüğünü kodlar ve kanıt olarak saklar. Panel bu iş için yapılmış bir
etiket makinesidir: alttan gelen bir klavye, üstünde yazdığını basan bir şerit. Kod kitabı klavyenin sıralarıdır;
H rakamlarda, E, I ve Y harf sıralarında, hesap kategorileri alt sıranın kalanındadır. Kayıt, makineden çıkan etikettir.

Ton tarafsızdır. Kodlar gönderide gözleneni adlandırır, hesap hakkında hüküm vermez. Şeridin başında her zaman
"Bu gönderide gözlenen" yazar; hesap adı ve kategorisi şeritte değil, kaydın kimlik satırında durur.

## Colors

- Gövde soğuk mavi gridir ve X'in üç temasından da ayrılır. Kâğıt beyazı (`tape`) yalnız basılan ve yazılan şeylerde
  kullanılır: şerit, etiket, yazı alanı, seçili seçenek.
- Dört eksenin ve kategorinin birer rengi vardır. Renk ekseni tanıtır, önem ya da suç anlatmaz; kırmızı yoktur.
- Seçim yalnız renkle anlatılmaz: seçili tuş aşağı iner, dolar ve köşesine onay işareti gelir.
- `note` eksik bilgi ve hata içindir. Her zaman simge ve metinle birlikte kullanılır.

## Themes

Tema sayfanın arka planından okunur (`theme.ts`) ve panel açıkken de izlenir. Okunamayan sayfa açık sayılır.
Yukarıdaki değerler açık temadır; loş ve siyah temada şunlar değişir:

| Token | Loş ve siyah |
|---|---|
| body / body-low / rim | `#2E3B46` / `#222D36` / `#4C5E6C` |
| groove / well | `#10181E` / `#1F2932` |
| key / key-low / key-edge | `#44545F` / `#3A4954` / `#141D24` |
| ink / soft | `#F2F7FA` / `#C3D1DB` |
| tape | `#F6F4E8` |
| axis-0 / axis-1 / axis-2 / axis-3 / axis-k (tuşlarda) | `#C0C5FF` / `#FFC88A` / `#86E6D8` / `#F5BBEE` / `#DBE6EE` |
| on-axis | `#14202A` |
| enter / enter-low / enter-edge / enter-ink | `#FBF8EA` / `#E4E0CB` / `#0D151B` / `#16232E` |
| note / note-ink | `#4D3A24` / `#FFDDB0` |
| focus / mark / mark-halo | `#FFFFFF` / `#FFFFFF` / `#0B1319` |

Şerit ve etiket her temada kâğıttır; üstlerindeki eksen renkleri açık temanınkidir.

## Typography

Atkinson Hyperlegible, birbirine benzeyen harf ve rakamları (I, l, 1; O, 0) ayırmak için çizilmiştir; burada okunan
şey çoğunlukla kimlik, kod ve özettir. Mono yalnız tuş harfi, kod, sayısal kimlik, kullanıcı adı çifti ve özet içindir.
12 pikselin altına inilmez.

Yazı tipleri pakete gömülüdür ve `FontFace` ile yüklenir (`fonts.ts`). X'in güvenlik politikası gölge kökteki
`@font-face`'i engeller, dışarıya istek de yapılmaz. Lisans: `extension/src/assets/fonts/OFL.txt`.

## Layout

- Panel altta ve ortadadır; gönderi üstte açık kalır. Gönderiyi örterse sayfa kayar, örtmezse yerinden oynamaz.
- Panel pencerenin altına oturur; altında sayfadan artık görünmez.
- Sıralar gerçek klavyedeki gibi `stagger` kadar kayar. Not, boş kalan üç tuşun yerindedir; Vazgeç ile Kaydet, Esc ile
  Enter'ın yerindedir.
- Yer yetmeyince (899 pikselden dar ya da kısa ve dar pencere) eksenler tek tek gösterilir. Sekme adları sözcüktür,
  Kaydet altta sabittir.
- Tuşa sığmayan kod klavyenin altında, harfsiz ama aynı biçimde durur.
- Gönderideki düğmeler avatarın altındaki boş sütundadır. Orada yer yoksa başlık satırının boşluğuna, o da yoksa
  gönderinin altında kendi satırına geçer. Ad, saat, metin ve görselin üstüne hiçbir zaman gelmez (`placement.ts`).

## Elevation & Depth

Derinlik tek kaynaktan gelir: tuşun altındaki `key-lip` kalınlığındaki kenar. Basınca tuş o kadar iner. Gövdenin
gölgesi onu X'ten ayırır. Parlama, cam ve bulanıklık yoktur.

## Shapes

Tuşlar ve alanlar yuvarlak köşeli, şerit ve etiket kesik kenarlıdır. Etiketin iki yanı tırtıklıdır. Gönderinin dört
köşesindeki kırpma işaretleri ana görüntünün sınırını gösterir; çekimde panelle birlikte kaybolur.

## Components

- **Tuş:** yerel `checkbox` ya da `radio`nun etiketidir. Üstte klavyedeki harf, altında kod, yanında adı. Harf
  `event.code`'dan eşlenir, tuşta kişinin kendi klavye düzenindeki harf yazar.
- **Şerit:** kodları basıldıkları sırayla gösterir. Sığmayınca önce adlar düşer, sonra iki satıra
  geçer (o zaman bölme çizgisi yoktur), en son kayar ve baştaki kodlar solar.
- **Onay işareti:** tuşun sağ üst köşesi her tuşta ona ayrılmıştır; seçmek hiçbir adı kaydırmaz.
- **Tanım:** son basılan kodun tanımı kaydırmadan okunur. Çok kısa pencerede kayar; son satırı solar, Tab'la ulaşılır,
  çubuğu panelin renklerindedir.
- **Kimlik:** "Kimlik okundu" der ve kaynağını yazar. Doğrulama iddiası yoktur.
- **Hata:** ne oldu, neden, ne yapmalı ve tek düğme. Form yerinde durur.
- **Hareket:** basma 70 ms, şeride yeni kod 110 ms, panelin gelişi 180 ms. Hepsi `transition`'dır ve kesilebilir;
  hiçbiri girdiyi bekletmez. Hareket azaltma açıkken hepsi kapanır, kaydırma anında olur.

## Do's and Don'ts

- Yeni kodu `taxonomy.json`'a ekle; tuşu ve sırası oradan türer.
- Şeride gözlem dışında bir şey basma; hesap adını kodların yanına koyma.
- "Doğrulandı" sözcüğünü yalnız dosya özetinin diskle karşılaştırıldığı yerde kullan.
- Kırmızı damga, "yakalandı", suç dosyası dili ya da güven puanı kullanma.
- Gönderinin üstüne, çekimde gizlenmeyen hiçbir şey çizme; yeni katman `nit-panel` içinde yaşar.
