# إعداد Google OAuth لحيز

يتطلب تشغيل زر Google إعدادًا مرة واحدة في Google Cloud وSupabase. لا تضع Client Secret أو أي مفتاح سري في المستودع أو ملفات الواجهة.

## 1. Google Cloud

1. افتح Google Auth Platform وأنشئ OAuth Client ID من نوع Web application.
2. أضف أصل الموقع المصرح به: `https://hayyze.pages.dev`.
3. أضف عنوان إعادة التوجيه المصرح به التالي (هذا عنوان Supabase، وليس عنوان حيز):

   `https://dzfdbjnqtgltuguqqdkz.supabase.co/auth/v1/callback`

4. استخدم النطاقات الأساسية فقط: `openid` و`email` و`profile`.
5. أكمل إعداد شاشة الموافقة وبيانات العلامة التجارية وروابط شروط الاستخدام والخصوصية.

## 2. Supabase

1. افتح Authentication → Sign In / Providers → Google.
2. فعّل Google وأدخل Client ID وClient Secret من Google Cloud.
3. في Authentication → URL Configuration، اجعل Site URL هو `https://hayyze.pages.dev`.
4. أضف إلى Redirect URLs: `https://hayyze.pages.dev/**`.
5. عند اختبار معاينات Cloudflare، أضف نمط معاينات موثوقًا ومحددًا فقط، مثل `https://<branch>.<project>.pages.dev/**`، ولا تستخدم wildcard واسعًا غير ضروري.
6. طبّق ترحيل قاعدة البيانات `20261227090000_hayyiz_auth_consents.sql` قبل تفعيل الزر للمستخدمين.

## 3. التحقق قبل الإطلاق

- اختبر مستخدمًا جديدًا عبر Google ومستخدمًا لديه حساب سابق.
- تأكد من حفظ سجل الموافقة في `public.hayyiz_auth_consents` مع وقت خادمي.
- تأكد من أن رفض أي مربع يمنع الانتقال إلى Google.
- اختبر إلغاء تدفق Google وفشل حفظ الموافقة؛ يجب ألا تبدأ المزامنة في الحالتين.
- لا تُفعّل Apple ضمن هذا التغيير.

## ملاحظة عن الحسابات الحالية

يحوّل الترحيل إقرارات البريد الإلكتروني القديمة الموجودة في بيانات Auth إلى سجلات موافقة مرتبطة بالحساب. إذا لم يكن لحساب قديم إقرار محفوظ، فسيطلب منه إكمال صفحة الموافقة عند أول محاولة مزامنة أو استخدام ميزة حساب محمية. يستطيع المستخدم تسجيل الخروج ومواصلة استخدام الأدوات المحلية دون حساب.
