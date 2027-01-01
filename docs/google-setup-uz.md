# Google orqali kiriş va öqituvçi jurnali

Sayt statik (GitHub Pages). Bizning serverimiz yöq va repoda maxfiy kalit yöq. Talaba öz Google tokeni bilan boşqa odamning Drive iga yozolmaydi. Şuning uçun har bir öqituvçining jurnali **uning öz Google jadvalida** turadi. Jadvalga biriktirilgan Apps Script öqituvçi nomidan yozadi va talabaning Google ID tokenini tekşiradi.

Qisqa integratsiya kodi (6 belgi) egasining reestriga yoziladi. Talaba kodni kiritsa, sayt reestrdan öqituvçining veb-ilova manzilini oladi va natijani şu manzilga yuboradi.

Mehmon Google siz işlaydi. Uning natijasi jurnalga yozilmaydi. Lokal jurnal, PDF/CSV/JSON eksport va internetsiz maslahatçi avvalgidek qoladi.

Öqituvçi qadamlari saytda ham bor: laboratoriya paroli, **Öqituvçi** paneli, **Yöriqnoma** bölimi. Bölim Drive ulanmasdan oldin ham oçiladi.

## Nima uçun şu yöl

| Yöl | Nima uçun tanlanmadi yoki tanlandi |
| --- | --- |
| Talaba töğridan-töğri öqituvçi Drive iga yozadi | Google bunga ruxsat bermaydi: talaba tokeni faqat özining Drive iga tegişli |
| Bitta umumiy jadval egasining hisobida | Jurnal öqituvçining öz Drive ida bölişi kerak |
| Faqat uzun Apps Script manzilini doskaga yoziş | Işlaydi, lekin guruhga beriş noqulay |
| **Jadval nusxasi + veb-ilova + 6 belgili kod** | Öqituvçi bir marta nusxa oladi va joylaydi. Keyin doskaga faqat kod yoziladi |

Google Cloud Console özbekça emas. Quyidagi ega qadamlaridagi tugma nomlari inglizça, konsolda qanday yozilgan bölsa şunday. Jadval va Apps Script tugmalari hisob tiliga qarab özgaradi: özbekça va inglizça juftlab yozilgan. Ikkalasidan qaysi biri çiqsa, öşani bosing.

## Sayt egasi — bir marta

Öqituvçilar bu bölimni qilmaydi. Siz bir marta client ID, reestr va namuna jadvalni qöyasiz.

### 1. Loyiha

1. [console.cloud.google.com](https://console.cloud.google.com) ni oçing va şu saytning egasi bölgan Google hisobiga kiring.
2. Yuqori çapdagi loyiha tanlagiç: **Select a project**.
3. **New project**. Nom: `elektronika-tdpi`. **Create**.
4. Bildirişnoma tugagaç, şu loyiha tanlanganini tekşiring. Notöğri loyihada client ID boşqa joyda qoladi.

### 2. Google Auth platform — ilova ma’lumoti

Yangi konsolda çap menyu **Google Auth platform**. Eski menyuda bu **APIs & Services**. Ikkalasi bir sozlamaga olib boradi.

Agar sahifa **Google Auth platform not configured yet** desa, **Get started** ni bosing va şu oynani töldiring:

1. **App name**: `Elektronika va signallarni qayta ishlash`.
2. **User support email**: öz Gmail ingiz.
3. **Audience**: **External**. **Internal** faqat bitta Workspace taşkiloti içida işlaydi. Talabalarning oddiy Gmail i kira olmaydi.
4. **Contact information**: xat keladigan email.
5. **I agree to the Google API Services: User Data Policy** ni belgilang.
6. **Continue**, söng **Create**.

Allaqaçon sozlangan bölsa, **Branding** bölimida ilova nomi va support email ni tekşiring. Boş sahifa sifatida `https://elektronika-tdpi.uz` qöyiş mumkin. **Save**.

### 3. Auditoriya va scope

1. **Audience** (eski nom: **OAuth consent screen**).
2. User type **External** qolsin.
3. Holat **Testing** bölsa, faqat **Test users** röyxatidagi poçtalar kiradi va ular 100 tadan oşmaydi. **Add users** bilan özingizni qöşişingiz sinov uçun yetadi, guruh uçun emas.
4. Dars uçun **Publish app** ni bosing va tasdiqlang. Holat **In production** böladi.
5. **Data Access** (eski nom: **Scopes**). Qöşimça scope qöşmang. **Add or remove scopes** ni oçib, Drive, Gmail yoki Sheets scope qöyilgan bölsa, olib taşlang va **Save**.
6. Google bilan kiriş özi `openid`, `email`, `profile` söraydi. Bu uççalik tekşiruvsiz işlaydi. Drive scope şu yerga qöşilsa, talaba «tasdiqlanmagan ilova» oynasiga tuşadi va yangi foydalanuvçilar 100 tadan keyin töxtaydi.

Jadvalga yoziş ruxsati boşqa oyna: öqituvçi öz Apps Script ini joylaganda öz hisobiga beradi. Uni şu consent screen ga yozmang.

### 4. OAuth client ID

1. **Clients** → **Create client**. Eski yöl: **APIs & Services → Credentials → Create credentials → OAuth client ID**.
2. **Application type**: **Web application**.
3. **Name**: `elektronika-tdpi-web`. Bu nom faqat konsolda körinadi.
4. **Authorized JavaScript origins** → **Add URI**. Aynan şu qator, oxirida yöl va sleş yöq:

   `https://elektronika-tdpi.uz`

   `https://elektronika-tdpi.uz/laboratoriya` yozilsa, tugma `origin_mismatch` beradi.
5. Öz kompyuteringizda sinaş kerak bölsa, ikkinçi qator: `http://localhost:8765`. `http://127.0.0.1` ni Google köpinça rad etadi.
6. **Authorized redirect URIs** böş qoladi. Sayt Google Identity Services tugmasidan ID token oladi, serverga qaytiş yöq.
7. **Create**.
8. **Client ID** ni nusxalang. U `.apps.googleusercontent.com` bilan tugaydi. Bu maxfiy emas.
9. **Client secret** çiqsa ham, saytga yozmang. Veb-tugma uni işlatmaydi.

### 5. `google-config.js`

`laboratoriya/google-config.js`:

```javascript
window.ELAB_GOOGLE = {
  clientId: "948557132699-fk85kr5ul3enbissb8tk0o4pevdg3b8o.apps.googleusercontent.com",
  registryUrl: "https://script.google.com/macros/s/AKfycbz3oz5VEBtDu0xLgcplJ9vKeYh2qpzGzCn3yP8z8t_3AZmJKQElRNyS4gJLUrWDISY6/exec",
  templateUrl: "https://docs.google.com/spreadsheets/d/17bOfLzbscuHJI3PJGnzbySlnToR6R7gfF2LDbEgXuac/copy"
};
```

Bu uç qiymat hozir saytda yozilgan. Kalit, client secret yoki Drive tokenini yozmang.

Saytni oçib, laboratoriya parolidan keyin **Sign in with Google** çiqişini tekşiring. Çiqmasa, origins qatorini va loyiha holati **In production** ekanini qayta öqing.

### 6. Reestr (kod → manzil)

Reestrda talaba bahosi yöq. Unda faqat 6 belgili kod va öqituvçining `/exec` manzili turadi.

1. [sheets.google.com](https://sheets.google.com) da yangi jadval. Nom: `Elektronika reestri`.
2. **Kengaytmalar → Apps Script** (inglizça: **Extensions → Apps Script**).
3. `docs/registry-apps-script.gs` dagi butun kodni joylang. `CONFIG.CLIENT_ID` örniga 4-qadamdagi Client ID ni yozing. `PASTE_OAUTH_CLIENT_ID` qolsa, kod röyxatdan ötmaydi.
4. **Saqlaş** / **Save** (disk belgisi yoki Ctrl+S).
5. Öng yuqori: **Joylaştiriş** / **Deploy** → **Yangi joylaştiriş** / **New deployment**.
6. **Select type** yonidagi tişli ğildirak → **Veb-ilova** / **Web app**.
7. **Execute as**: **Me**. **Who has access**: **Anyone** (ba’zi ekranda **Anyone, even anonymous**). **Only myself** va **Anyone with a Google account** sayt sörovini qabul qilmaydi.
8. **Deploy**.
9. Ruxsat oynasi çiqsa, quyidagi «Tasdiqlanmagan ilova» qadamini bajaring. Söraladigan ruxsat — jadvalni öqiş/yoziş va taşqi manzilga murojaat (token tekşiruvi).
10. Çiqqan manzil `https://script.google.com/macros/s/....../exec` körinişida. Oxiri `/exec` bölsin, `/dev` emas. Uni `registryUrl` ga yozing va saytni yana yangilang.

### 7. Öqituvçi nusxa oladigan jadval

1. Yana bir jadval: `Elektronika jurnali (namuna)`.
2. **Kengaytmalar → Apps Script**, `docs/journal-apps-script.gs` kodini joylang, saqlang.
3. Bu namunani **Deploy** qilmang. Joylaştirişni har bir öqituvçi öz nusxasida qiladi.
4. Jadvalda **Ulaşiş** / **Share**.
5. Umumiy kiriş: **Havolaga ega har kim** / **Anyone with the link**.
6. Rol: **Köruvçi** / **Viewer**. Muharrir qilmang — talaba namunaning özini tahrirlamasin.
7. **Tayyor** / **Done**.
8. Brauzer manzilidagi `/edit?...` qismini `/copy` qiling. Hozirgi namuna:

   `https://docs.google.com/spreadsheets/d/17bOfLzbscuHJI3PJGnzbySlnToR6R7gfF2LDbEgXuac/copy`

9. Şu havola `templateUrl` da turadi. Öqituvçi panelidagi **Jadval nusxasini oliş** şu manzilni oçadi.

Şu bilan jurnal sozlamasi tugaydi. AI maslahatçi alohida, faqat sizda.

### 8. AI maslahatçi (faqat ega)

Talaba va öqituvçi kalit kiritmaydi. Kalit sayt faylida ham yöq. Maslahatçi şu reestr skripti orqali javob oladi. Işlamasa, saytdagi içki maslahatçi javob beradi.

1. Bepul kalit oling: [aistudio.google.com/apikey](https://aistudio.google.com/apikey).
2. Reestr jadvalida **Kengaytmalar → Apps Script**. Sozlama tişli ğildiragi: **Настройки проекта** → **Свойства скрипта**. Yangi xossa: nomi `GEMINI_API_KEY`, qiymati — olingan kalit. Kalitni boşqa joyga nusxalamang.
3. Skript oynasidagi kodni `docs/registry-apps-script.gs` dagi yangi matn bilan almaştiring va saqlang.
4. `/exec` manzili özgarmasligi uçun yangi joylaştiriş emas, mavjudini yangilang: **Начать развертывание** → **Управление развертываниями** → qalamça (tahrirlaş) → Version **Новая версия** → **Начать развертывание**.
5. Birinçi AI çaqiruvida Google **UrlFetchApp** (taşqi manzilga çiqiş) uçun yangi ruxsat söraydi. Buni tasdiqlang. Şu ruxsatsiz modelga murojaat ketmaydi va sayt içki maslahatçiga qaytadi.

`registryUrl` öşa `/exec` bölib qoladi. Saytni qayta yoziş şart emas.

Skript yana yangilandi: öqituvçi qidiruvi Gmail nuqtalarini va `googlemail.com` ni bir xil hisoblaydi, eskirgan belgini `exp` deb qaytaradi. `docs/registry-apps-script.gs` ni qayta joylab, **Новая версия** bilan deploy qiling. `/exec` özgarmaydi. Sayt yangilansa ham, eskirgan belgi yangilanib, jurnal kod söralmasdan oçiladi.

Skript yana yangilandi: öqituvçi hisobi Google `sub` va email bilan saqlanadi. Yangi amallar: `teacher` (şu hisobning kodi va manzili) va `link` (eski qatorni kod orqali boğlaş; jurnal `whoami` egasini tasdiqlaydi). `docs/registry-apps-script.gs` ni qayta joylab, **Новая версия** bilan deploy qiling. `/exec` özgarmaydi.

Jurnal namunasi ham yangilandi: `whoami`, baho (`mark`), izoh (`note`), öçiriş (`drop`). Namuna jadvaldagi skriptni yangilang. Allaqaçon nusxa olgan öqituvçi öz nusxasida ham şuni qiladi va **Yangi versiya** qilib joylaydi. Eski nusxa `list` ni qaytarar ekan, kod va talabalar röyxati baribir tiklanadi. `whoami` bölmasa, eski kodni boğlaşda sayt aniq özbekça yöl körsatadi. Baho va izoh barça qurilmalarda bir xil bölişi uçun jurnal skripti yangilangan bölişi kerak.

Skript yana yangilandi: model tayyor sonni aytmaydi, faqat yönaliş beradi. Mijoz yuborgan `system` xabari taşlanadi. Şu yangi `docs/registry-apps-script.gs` ni qayta joylab, **Новая версия** qilib yana deploy qiling. Aks holda eski joylaştiriş işlayveradi.

## Tasdiqlanmagan ilova — ega va öqituvçi uçun bir xil

Apps Script birinçi marta joylansa, Google «bu ilovani tekşirmaganmiz» deydi. Bu siz yozgan skript. Kök tugma bekor qiladi.

1. **Ruxsatlarni körib çiqiş** / **Review permissions**.
2. Skript turgan Gmail ni tanlang.
3. Sarlavha: **Google bu ilovani tasdiqlamagan** yoki **Google hasn’t verified this app**. Kök tugma **Xavfsizlikka qaytiş** / **Back to safety** — bosilmaydi.
4. Pastki çapdagi mayda yozuv: **Kengaytirilgan** yoki **Qöşimça** / **Advanced**.
5. Yangi havola: **… ga ötiş (xavfli)** / **Go to … (unsafe)**. Nuqtalar örnida loyiha nomi turadi.
6. Yangiroq ekranda **Advanced** örniga **Davom etiş** / **Continue** çiqişi mumkin. U oldinga ötkazadi. **Back to safety** bekor qiladi.
7. Röyxatda jadvallarni köriş va tahrirlaş, hamda taşqi xizmatga ulaniş söraladi. Inglizça: **See, edit, create, and delete all your Google Sheets spreadsheets** va **Connect to an external service**.
8. **Ruxsat beriş** / **Allow**.

Ruxsat şu Google hisobiga beriladi. Talaba bu oynani körmaydi.

## Har bir öqituvçi

Şu matn panelda **Yöriqnoma** bölimida ham turadi. Drive ulanmasdan oçiladi.

### 1. Saytga va panelga kiriş

1. `https://elektronika-tdpi.uz` da virtual laboratoriyani oçing.
2. Laboratoriya paroli **1234**. Tugma: **OK**.
3. **Google bilan kiriş** (inglizça: **Sign in with Google**). Öz Gmail ingiz.
4. Tugma örniga «Google hali sozlanmagan» çiqsa, ega hali client ID qöymagan. Lokal jurnal va **Mehmon** işlaydi. Mehmon natijasi jurnalga yozilmaydi.
5. **Men öqituvçiman**. **Men talabaman** talaba formasi.
6. Yuqoridagi **Öqituvçi** paneli Google hisobi bilan oçiladi. Parol söralmaydi. Eski parol **123456** faqat Google ulanmagan brauzer uçun.
7. Telefon yoki boşqa kompyuter: şu Gmail bilan kiring va **Men öqituvçiman** ni tanlang. Kod söralmaydi — jurnal özi oçiladi. Xato çiqsa **Qayta uriniş**. Kulrang `reestr:` satri sababni körsatadi.
8. **Yöriqnoma** bölimi şu paytdan bor. Jurnal kartasidagi **Yöriqnoma** tugmasi ham şu yerni oçadi.

### 2. Jurnal namunasidan nusxa

1. **Jurnal** kartasidagi **Jadval nusxasini oliş** şu sahifani oçadi:

   `https://docs.google.com/spreadsheets/d/17bOfLzbscuHJI3PJGnzbySlnToR6R7gfF2LDbEgXuac/copy`

2. Google sahifasidagi tugma: **Nusxa oliş** yoki **Make a copy**. Ba’zi hisobda **Nusxa yaratiş**.
3. Jadvalning özi oçiq bölsa: **Fayl → Nusxa oliş** / **File → Make a copy**.
4. Nom bering, masalan «Elektronika jurnali — 2-kurs». Nusxa sizning Drive ingizda.
5. Namunaning özida **Deploy** bosilmaydi. Joylaştiriş faqat sizning nusxangizda.

### 3. Apps Script

1. Nusxada: **Kengaytmalar → Apps Script** / **Extensions → Apps Script**.
2. Kod turgan bölsa, öçirmang.
3. Oyna böş bölsa, töxtang va egaga ayting.
4. **Saqlaş** / **Save**.

### 4. Veb-ilova

1. **Joylaştiriş** / **Deploy** → **Yangi joylaştiriş** / **New deployment**.
2. **Select type** yonidagi tişli ğildirak → **Veb-ilova** / **Web app**. Ğildiraksiz tur çiqmaydi.
3. Tavsif ixtiyoriy.
4. **Bajariş** / **Execute as**: **Men** / **Me**. «Foydalanuvçi» / **User accessing the web app** emas.
5. **Kimlar kira oladi** / **Who has access**: **Hamma** / **Anyone** (ba’zan **Anyone, even anonymous**). **Faqat men** / **Only myself** va faqat **Anyone with a Google account** talaba yozuvini qabul qilmaydi.
6. **Deploy**.
7. Ruxsat söralsa, yuqoridagi «Tasdiqlanmagan ilova» qadamlarini yuring.

### 5. Manzil va kod

1. Oynadagi manzil `https://script.google.com/macros/s/…/exec` bilan tugaydi. **Nusxalaş** / **Copy**. `/dev` sinf uçun yaramaydi.
2. **Tayyor** / **Done**.
3. Saytda **Jurnal** maydoniga qöying va **Kodni oliş**.
4. 6 belgili kod çiqadi. **Kodni nusxalaş**. Doskaga kodni yozing, `/exec` manzilini yubormang.
5. Kodni joylagandan keyin darhol oling. Birinçi Google hisobi şu jadvalning egasi bölib yoziladi.
6. Manzilni keyin topiş: **Deploy → Manage deployments**.

### 6. Talaba

1. **Google bilan kiriş**, **Men talabaman**.
2. Ism, familiya, kurs (1–4), guruh raqami (1–30), öqituvçi kodi.
3. **Jurnalga ulaniş**.
4. Test, ölçov, hisob va baho jadvalning **Jurnal** varağiga tuşadi. Panel oçilganda röyxat jadvaldan özi keladi.
5. **Mehmon sifatida davom etiş** jurnalga yozmaydi.

Internet uzilsa, iş şu brauzerda davom etadi. Ulaniş qaytganida natija qayta yuboriladi.

### 7. Yangilaş, eksport, parol

1. Panel oçilganda talabalar jadvaldan keladi. **Jadvaldan yangilaş** röyxatni qayta oladi. Telefon va kompyuter bir xil jadvalni köradi.
2. **Jurnalni PDF**, **CSV (anonim)**, **JSON: töliq (ism bilan)**, **JSON: xAPI jurnali (anonim)**. Töliq JSON ni boşqa kompyuterda **JSON import** qiliş mumkin.
3. Grafikli hisobotni talaba özi «PDF hisobot» bilan oladi.
4. Panel kaliti — Google hisobi. **Sozlama** dagi parol faqat Google siz ulanmagan eski brauzer uçun. Laboratoriya paroli 1234 özgarmaydi.
5. **Çiqiş** Google öqituvçisida panelni yopadi. Keyingi safar parol söralmaydi.
6. **Yangi kod** eski kodni bekor qiladi. Jadvaldagi yozuvlar qoladi. Talabaga yangi kodni bering.
7. **Yangi semestr** (Smartboard ilovasi 1.9 va jurnal skripti 5-versiya): ilovada **Jurnal kodi va reyting → Yangi semestr**. Eski jurnal Excel faylga yuklab olinadi, varaqlari nomiga semestr qöşilib jadvalda qoladi (öçirmang), yangi guruh uçun boş jurnal va yangi kod oçiladi. Saytdagi sertifikat tekşiruvi yopilgan semestrlarni ham qaraydi.

8. **Bitta laboratoriya saytda ham, ilovada ham bajarilsa** (jurnal skripti 6-versiya): jadvalda eng yuqori ball qoladi, tugatilmagan qayta uriniş bahoni öçirmaydi. Barça urinişlar va sertifikat raqamlari şu qatorning özida saqlanadi, öqituvçi ularni Talabalar bölimida köradi.

## Baholaş mezoni (5–2)

Baho 100 balllik natijaning foizidan çiqadi. Talaba hisobotda baho va foizni yonma-yon köradi. Öqituvçi **Talabalar** bölimida bahoni özgartira oladi. Mehmon ham bahoni köradi, lekin u jurnalga yozilmaydi. Sertifikat 3, 4 va 5 da beriladi. 2 da berilmaydi — avtomatik ball 60 % dan past bölsa ham, öqituvçi 2 qöysa ham.

**5 — a‘lo (90 % va undan yuqori).** Talaba fanning mohiyatini töliq tuşunadi, biladi, ifodalay oladi, aytib beradi, tasavvurga ega, mustaqil muşohada yuritadi, olgan bilimini amalda qöllay oladi, ijodiy fikrlaydi hamda mustaqil xulosa va qaror qabul qiladi.

**4 — yaxşi (70 % dan 90 % gaça).** Talaba mustaqil muşohada yuritadi, olgan bilimini amalda qöllay oladi, fanning mohiyatini tuşunadi, biladi, ifodalay oladi, aytib beradi va tasavvurga ega.

**3 — qoniqarli (60 % dan 70 % gaça).** Talaba olgan bilimini amalda qöllay oladi, fanning mohiyatini tuşunadi, biladi, ifodalay oladi, aytib beradi va tasavvurga ega.

**2 — qoniqarsiz (60 % dan past).** Talaba fan dasturini özlaştirmagan, fanning mohiyatini tuşunmaydi hamda tasavvurga ega emas. Sertifikat berilmaydi.

| Baho | Ball foizi |
| --- | --- |
| 5 — a‘lo | 90 % va undan yuqori |
| 4 — yaxşi | 70 % dan 90 % gaça |
| 3 — qoniqarli | 60 % dan 70 % gaça |
| 2 — qoniqarsiz, sertifikat yöq | 60 % dan past |

Baho şu çegaralar bilan çiqadi: 90 % va yuqori — 5, 70 % dan 90 % gaça — 4, 60 % dan 70 % gaça — 3, 60 % dan past — 2. 90, 70 va 60 öz bahosiga kiradi.

Jadvaldagi `grade` ustuni endi 5, 4, 3 yoki 2. Qöşimça ustunlar (oxiriga qöşiladi, eski ustunlar siljmaydi): `gradeWord`, `criteria`, `gradeOverride`, `gradeAuto`. Töliq yozuv avvalgidek `labJson` içida. Namuna jadvaldagi skriptni yangilab, **yangi versiya** qilib qayta joylang. Allaqaçon nusxa olgan öqituvçi ham öz nusxasidagi skriptni yangilaşi kerak.

## Xatolar

**Google tugmasi yöq.** Ega client ID qöymagan yoki sayt yangilanmagan.

**origin_mismatch.** Origins qatorida yöl bor yoki `http` yozilgan. Töğrisi: `https://elektronika-tdpi.uz`.

**Namuna havolasi yöq.** `templateUrl` böş.

**Kod topilmadi.** Kod xato, böşliq bor, yoki **Yangi kod** bosilgan.

**Manzil …/exec bölişi kerak.** Jadval havolasi yoki `/dev` qöyilgan.

**Talaba işladi, panel böş.** Panel jadvaldan öqiydi. Talaba Google bilan şu kodga ulangan bölişi kerak. Mehmon yozuvi jadvalga tuşmaydi.

**Telefonda jurnal oçilmadi.** Şu Gmail bilan kiring va **Qayta uriniş** ni bosing. Google belgisi taxminan bir soatda eskiradi; sayt yangisini özi söraydi. Kod söralmaydi. `reestr: token` eskirgan belgi degani.

**Jurnal tasdiqlanmadi.** Execute as **Me** emas yoki kiriş **Anyone** emas. **Manage deployments** → qalamça → şu ikki sozlama → **Deploy**, söng saytda kodni qayta oling.

**Xavfsizlikka qaytiş bosilgan.** Ruxsat bekor. Joylaştirişni qaytaring va Advanced → Go to … (unsafe) → Allow.

**Sahifa topilmadi (404).** Kiriş «Only myself» qolgan yoki joylaştiriş öçirilgan.

**Kod özgardi, talaba eskisini köradi.** **Manage deployments** → qalamça → **New version** → **Deploy**.

**Avval kod oling.** Yangilaşdan oldin kod kerak. Yöriqnoma baribir oçiladi.

**Panel paroli esimda yöq.** Google bilan kirilganda parol kerak emas. Eski parol faqat şu brauzerda edi. Google jadvalidagi qatorlar qoladi.

**Token muddati.** Talaba taxminan bir soatdan keyin qayta **Google bilan kiriş** qiladi.

## Lokal sinov

Haqiqiy Google hisobisiz oqimni köriş uçun manzil oxiriga `?googleMock=1` qöşiladi. Bu faqat şu brauzerning xotirasida soxta jadval oçadi va Google Drive ga tegmaydi. Darsda işlatilmaydi. Sayt egasi client ID ni qöymagunça oddiy sahifada Google tugmasi örniga sozlaş eslatmasi çiqadi, mehmon rejimi esa işlaydi.
