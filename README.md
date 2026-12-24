# يلا گول TV | Yalla Goal TV

نسخة التلفاز (16:9 / Android TV style) من تطبيق **يلا گول**، أُعيد بناؤها كتطبيق ويب **React + Vite + TypeScript** مع نظام تنقّل متكامل بالريموت كنترول (D-Pad / OK / Back) وهوية يلا گول البصرية الأصلية.

## أبرز المميزات
- **واجهة تلفاز 16:9 مخصّصة**: قائمة جانبية RTL قابلة للتوسيع، بانر رئيسي متحرك، صفوف أفقية للقنوات والأفلام والمسلسلات، وإذاعات القرآن الكريم بالثيم الزمردي والذهبي.
- **نظام تحكم كامل بالريموت (Spatial Navigation Engine)**:
  - أزرار الاتجاهات (`ArrowUp`, `ArrowDown`, `ArrowLeft`, `ArrowRight`) بذكاء جغرافي متوافق مع العربية (RTL).
  - زر التأكيد (`Enter` / `Space`) وزر الرجوع (`Escape` / `Backspace` / `BrowserBack`) وفق أولوية الإغلاق الصحيحة مع استعادة التركيز على آخر عنصر.
  - حلقة تركيز بصرية واضحة (Focus Ring) بألوان يلا گول (`#FF7A1A` والذهبي `#F6D98A` للقرآن).
  - لوحة مفاتيح عربية / إنجليزية / رقمية على الشاشة في البحث وشاشة رمز الدخول.
- **مشغل فيديو وصوت مخصّص للتلفاز**:
  - دعم `hls.js` لبثوث `.m3u8` المباشرة وتجديد روابط التوكن (`ApiUrlRefresher`).
  - حفظ واستئناف موضع المشاهدة للأفلام والحلقات، نسبة العرض، السرعة، ملء الشاشة، ومازج الصوت الإضافي.
  - مشغل `iframe` معزول مع إعادة توجيه روابط YouTube عبر بروكسي `/yt-embed`.
- **مصادر البيانات الحقيقية**: يقرأ مباشرةً من نفس ملفات JSON على GitHub وواجهات Xtream (`player_api.php`) دون أي بيانات وهمية.

## التشغيل المحلي
```bash
npm install
npm run dev
```
يعمل على المنفذ `3000`.

## تحويل المشروع إلى APK عبر GitHub Actions (Android TV)
يحتوي المشروع الآن على كل من:
- `.github/workflows/main.yml`: يبني واجهة React TV (`npm run build`)، ينسخ المخرجات إلى `app/src/main/assets/www/`، ثم يبني ملف APK باستخدام **Gradle 8.7** و**JDK 17** ويرفعه كـ Artifact وGitHub Release تلقائياً.
- `app/build.gradle` و`build.gradle` و`settings.gradle` و`gradle.properties`: لإدارة الإصدار (`ygVersionCode` و`ygVersionName`) ونظام التحديث (`BuildConfig.UPDATE_REPO`) وتوقيع الـ Release (`KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS`, `KEY_PASSWORD`). في حال عدم إضافة الأسرار في GitHub Secrets، يبني الـ workflow نسخة **Debug APK** جاهزة للتثبيت مباشرةً.
- `app/src/main/AndroidManifest.xml` و`MainActivity.java`: مهيأتان لـ **Android TV / Google TV** (`LEANBACK_LAUNCHER`، بانر التلفاز، اتجاه أفقي، تمرير أزرار الريموت `BACK` و`DPAD_CENTER` وأزرار الوسائط، و`FileProvider` لدعم تثبيت التحديثات).

لإصدار تحديث جديد: عدّل `ygVersionCode` و`ygVersionName` في `app/build.gradle` ثم ادفع التغييرات إلى فرع `main` (أو شغّل الـ workflow يدوياً من تبويب **Actions** على GitHub).

> ملاحظة: بيئة المعاينة الحالية تتحقق من بناء واجهة الويب فقط (`npm run build` و`tsc --noEmit`) ولا تحتوي على Android SDK، لذلك يتم بناء ملف الـ APK فعلياً داخل GitHub Actions.
