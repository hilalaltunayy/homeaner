<div align="center">

<img src="docs/readme/hero.svg" alt="Homeaner: uçan arı Vız, bal kavanozu ve petekler" width="100%">

**Türkçe** · [English](README.en.md)

Ailenin ev işlerini paylaştığı, yapılan işin fotoğrafla gösterildiği ve emeğin **bal** ile ödüllendirildiği aile uygulaması.<br>
iOS, Android ve web · Türkçe, İngilizce, Almanca

![Expo SDK 58](https://img.shields.io/badge/Expo_SDK_58-2A2430?style=for-the-badge&logo=expo&logoColor=white)
![React Native](https://img.shields.io/badge/React_Native-FFC531?style=for-the-badge&logo=react&logoColor=2A2430)
![TypeScript](https://img.shields.io/badge/TypeScript-2A2430?style=for-the-badge&logo=typescript&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-1F9E73?style=for-the-badge&logo=supabase&logoColor=white)
![Claude](https://img.shields.io/badge/Vız_·_Claude-E8603F?style=for-the-badge&logo=anthropic&logoColor=white)

<br>

<img src="docs/readme/flow.svg" alt="Nasıl çalışır: görev ver, fotoğrafla, onayla, bal kazan" width="92%">

</div>

<br>

## Uygulamadan görüntüler

<table>
<tr>
<td align="center" width="25%"><img src="docs/readme/onay.webp" alt="Kartı sağa kaydırarak görev onaylama" width="100%"><br><b>Kaydır, onayla</b><br><sub>Kanıt gelir, ebeveyn karar verir</sub></td>
<td align="center" width="25%"><img src="docs/readme/kavanoz.webp" alt="Bal kavanozları, ödül mağazası ve hareketler" width="100%"><br><b>Bal kavanozu</b><br><sub>Hedefler, ödüller, rozetler</sub></td>
<td align="center" width="25%"><img src="docs/readme/hayal.webp" alt="Ortak hayale kavanozdan bal katma" width="100%"><br><b>Aile Hayali</b><br><sub>Herkes kavanozundan katar</sub></td>
<td align="center" width="25%"><img src="docs/readme/yilbasi.webp" alt="Yılbaşı teması: kar, süsler ve dokununca sallanan ağaç" width="100%"><br><b>Mevsim teması</b><br><sub>Kar yağar, ağaca dokununca sallanır</sub></td>
</tr>
</table>

## Kovanda neler var

| | |
|---|---|
| 🍯 **Bal kavanozu** | Onaylanan görev bal kazandırır; bal ödüle, hedefe ya da ortak aile hayaline gider. Bal bir puandır, para değildir. |
| 🐝 **Vız** | Fotoğrafı inceleyip ebeveyne not yazan, "20 Kasım'da kim ne yaptı?" sorusunu kayıtlara bakarak yanıtlayan yapay zekâ asistanı. Son söz hep ebeveynde. |
| ⚖️ **Adil Paylaşım Karnesi** | Randevu, alışveriş planı gibi görünmeyen işler de sayılır; yük kimin omzunda, birlikte görülür. |
| 🏡 **Evin Sağlığı** | Kombi, filtre, duman dedektörü pili: bakım zamanı gelmeden hatırlatır. |
| 🌱 **Beceri Yolu ve İyilik Kovanı** | Çocuğun öğrendiği beceriler ve ailenin iyilikleri kaybolmaz. |
| 🤝 **Dost kovanlar** | İsteğe bağlı: takma adla ortak hedefler ve haftalık lig. Çocuk adı ve fotoğrafı hiçbir aileye gösterilmez. |

## Çocuklar için tasarlandı

- Çocuk hesabını yalnızca ebeveyn açar; çocuk kendi cihazını 6 haneli kodla bağlar, e-posta gerekmez.
- Çocuk modundan ebeveyn PIN'i olmadan çıkılmaz.
- Çocuklar birbiriyle sıralanmaz, reklam yoktur.
- Kanıt fotoğrafları karardan 7 gün sonra kendiliğinden silinir.

## Nasıl çalışıyor

```mermaid
flowchart LR
  A["📱 Uygulama<br/>Expo · React Native"] -->|satır düzeyinde yetki| B[("🐘 Supabase<br/>Postgres · Frankfurt")]
  A -->|kanıt fotoğrafı, sohbet| C["🐝 Vız kapısı<br/>kota ve maliyet kontrolü"]
  C --> D["Claude Haiku"]
  C --> B
  E["💳 RevenueCat"] -->|abonelik olayı| B
  B -->|zamanlanmış işler| F["🔔 Bildirimler"]
```

Bal hareketleri değiştirilemeyen bir defterde tutulur. Aileler birbirinin verisini veritabanı kurallarıyla göremez. Yapay zekâ anahtarı yalnızca sunucudadır.

## Hemen dene

```bash
npm install
npm run web
```

`.env` olmadan uygulama **demo modunda** açılır: örnek bir aileyle bütün ekranları gezebilirsin.

**Testler:** 100'den fazla birim testi, gerçek bir Postgres motorunda 110 veritabanı testi ve telefon ile masaüstü boyutunda 100'den fazla uçtan uca test.

| Belge | İçinde ne var |
|---|---|
| [Geliştirici rehberi](docs/gelistirme.md) | Kurulum, Supabase, testler, klasör yapısı, kurallar |
| [Yol haritası](docs/yol-haritasi.md) | Aşamalar ve sıradaki işler |
| [Topluluk ilkeleri](docs/topluluk-ilkeleri.md) | Çocuk güvenliği ve Kovan Sözü |

<div align="center"><sub>Yayına hazırlanıyor 🐝 · © Hilal Yeşim Altunay</sub></div>
