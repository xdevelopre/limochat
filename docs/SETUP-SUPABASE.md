# راه‌اندازی Supabase — Limo Chat 2.05

## پیش‌نیاز و ترتیب مهاجرت

این مهاجرت برای یک پروژه موجود است، نه نصب صفر. ابتدا پشتیبان کامل بگیرید و مطمئن شوید اسکیمای پایه 2.0 و migrationهای 2.01 تا 2.04 اجرا شده‌اند. ابتدا `database/migrations/limochat-v2.05-migration.sql` را اجرا کنید. سپس برای قابلیت تصویر پروفایل دلخواه Premium، فایل `database/archive/limochat-v2.05-profile-avatar-migration.sql` را نیز اجرا کنید. هر دو مهاجرت افزایشی هستند و جدول پیام‌ها یا کاربران را حذف/خالی نمی‌کنند.

در نسخه 2.05 این جداول/ستون‌ها اضافه می‌شوند:

- `chat_states.archived`: وضعیت بایگانی برای هر گفتگو.
- `chat_read_states`: آخرین زمان خواندن هر گفتگو برای هر کاربر؛ RLS مالک‌محور فعال است.
- `push_subscriptions`: endpoint و کلیدهای رمزنگاری Web Push؛ RLS اجازه مدیریت فقط اشتراک‌های متعلق به همان کاربر را می‌دهد.
- تابع `react_to_message` با allowlist ری‌اکشن‌های جدید؛ دسترسی عضویت/مجوز قبلی حفظ می‌شود.

## انتشار Frontend

1. تمام فایل‌های ZIP را در ریشه مخزن GitHub Pages کپی کنید؛ در ZIP Fix Pack فایل‌ها مستقیماً در ریشه آرشیو هستند و پوشه اضافه `V2.05/` ندارند.
2. نام و مسیر `index.html`, `assets/js/limo-v2.js`, `sw.js`, `manifest.json`, `logo.svg`, `favicon.svg` و آیکون‌ها را حفظ کنید. `index.html` و `assets/js/limo-v2.js` باید در یک پوشه باشند.
3. مطمئن شوید GitHub Pages یا Cloudflare Pages با HTTPS ارائه می‌شود؛ اجرای مستقیم از `file://` برای ماژول‌ها و PWA پشتیبانی نمی‌شود.
4. پس از Deploy، سایت را سخت‌رفرش کنید تا Service Worker با کش `limo-chat-v2.05-fix1-shell` نصب شود. بارگذار، پاسخ HTTP/MIME فایل `assets/js/limo-v2.js` را بررسی می‌کند و در صورت دریافت صفحه 404 یا HTML، خطای تشخیصی نشان می‌دهد.

## فعال‌سازی تصویر پروفایل دلخواه برای Premium

1. پس از اجرای `database/archive/limochat-v2.05-profile-avatar-migration.sql`، bucket با نام `profile-avatars` ساخته می‌شود.
2. ورود به صفحه پروفایل با تب «پروفایل» یا لمس کارت پروفایل در تنظیمات ممکن است. لمس عکس، انتخاب فایل را باز می‌کند.
3. فقط حساب Premium فعال می‌تواند از دستگاه تصویر انتخاب کند؛ حساب Free به صفحه معرفی Premium هدایت می‌شود.
4. فقط JPG/PNG/WebP پذیرفته می‌شود؛ فایل ورودی حداکثر ۸ مگابایت است و کلاینت آن را به WebP، ضلع ۵۱۲ پیکسل و حداکثر ۲ مگابایت تبدیل می‌کند.
5. کنترل اصلی مجوز در RLS سمت Supabase انجام می‌شود؛ مخفی‌کردن دکمه در رابط به‌تنهایی مبنای امنیت نیست.

Bucket برای خواندن عمومی تنظیم شده چون URL آواتار در پروفایل عمومی و پیام‌ها استفاده می‌شود. فایل‌های قبلیِ دارای مسیر bucket `profile-avatars` پس از تغییر عکس، در صورت امکان پاک می‌شوند.

## Deploy کردن Edge Function اعلان Push

کد تابع در `supabase/functions/limo-push/index.ts` قرار دارد. یک جفت VAPID بسازید و Secretها را فقط در Supabase ذخیره کنید:

```bash
npx web-push generate-vapid-keys
supabase link --project-ref YOUR_SUPABASE_PROJECT_REF
supabase secrets set VAPID_PUBLIC_KEY="YOUR_VAPID_PUBLIC_KEY" VAPID_PRIVATE_KEY="YOUR_VAPID_PRIVATE_KEY" VAPID_SUBJECT="mailto:YOUR_ADMIN_EMAIL" LIMO_APP_URL="https://xdevelopre.github.io/limochat/"
supabase functions deploy limo-push
```

Supabase باید توابع زیر را در محیط Edge فراهم کند: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`. اگر محیط شما آن‌ها را به‌طور خودکار ارائه نمی‌کند، مقدارها را در Secrets تنظیم کنید. هرگز کلید service-role یا VAPID private را در `index.html`, `assets/js/limo-v2.js`, فایل پیکربندی عمومی یا GitHub قرار ندهید.

در صورت تغییر دامنه GitHub Pages، مقدار `ALLOWED_ORIGIN` در `supabase/functions/limo-push/index.ts` و `supabase/functions/limo-session-manager/index.ts` را به Origin دقیق سایت خود تغییر داده و سپس Deploy کنید. از CORS با wildcard استفاده نکنید.

## Deploy کردن مدیریت نشست دستگاه

اگر از قابلیت نشست دستگاه و IP استفاده می‌کنید، منبع اصلاح‌شده تابع `supabase/functions/limo-session-manager/index.ts` است:

```bash
supabase functions deploy limo-session-manager
```

این تابع JWT را اعتبارسنجی می‌کند و IP را از headerهای سمت پلتفرم می‌خواند؛ IP ارسالی دلخواه از بدنه درخواست پذیرفته نمی‌شود. این جدول و منطق همچنان یک registry مدیریتی داخل برنامه‌اند و معادل لغو کامل Refresh Token در Supabase Auth نیستند.

## فعال‌سازی کاربر و دستگاه

1. کاربر وارد Limo Chat شود و در تنظیمات، اعلان مرورگر را فعال کند.
2. مجوز اعلان را در مرورگر/سیستم‌عامل قبول کند.
3. گزینه «فعال‌سازی اعلان Push» را برای هر دستگاه فعال کند؛ اشتراک آن دستگاه در `push_subscriptions` ذخیره می‌شود.
4. از یک حساب دیگر پیام آزمایشی بفرستید و بررسی کنید اعلان شامل نام، تصویر و متن/نوع فایل باشد.

تنظیم «نمایش پیش‌نمایش» می‌تواند متن را پنهان کند؛ در این حالت اعلان فقط «پیام جدید دریافت شد» را نمایش می‌دهد. در اعلان فایل، عنوان یا نوع رسانه نمایش داده می‌شود.

## محدودیت مهم اعلان

این بسته شامل کد سمت کلاینت، Service Worker و منبع Edge Function است؛ اما تابع روی پروژه واقعی کاربر Deploy نشده و VAPID secrets نیز تولید/پیکربندی نشده‌اند. بنابراین دریافت اعلان پس از بسته‌شدن کامل تب/برنامه تا اجرای مراحل فوق تضمین‌شده نیست. پشتیبانی واقعی نیز به مرورگر، سیستم‌عامل، مجوز اعلان و سرویس Push دستگاه وابسته است. داخل مرورگر باز، اعلان به مجوز و اتصال زنده Realtime وابسته است.

## بررسی پس از مهاجرت

```sql
select version, applied_at from public.limo_schema_migrations order by applied_at;
select user_id, chat_key, last_read_at, updated_at from public.chat_read_states;
select user_id, created_at, updated_at from public.push_subscriptions;
```

دسترسی داده‌ها با RLS محدود شده است؛ برای تست حریم خصوصی با حساب‌های عادی مجزا وارد شوید. اجرای Query به‌عنوان نقش privileged در SQL Editor لزوماً رفتار `auth.uid()` یک کاربر عادی را شبیه‌سازی نمی‌کند.

## تست پیشنهادی

- دو حساب و دو دستگاه جداگانه بسازید.
- در چت خصوصی و چت عمومی پیام و فایل بفرستید.
- پیام‌های خوانده‌نشده، سنجاق و بایگانی را بررسی کنید.
- پاسخ، ری‌اکشن، کپی لینک و گزارش را آزمایش کنید.
- Push را فعال کنید، اپ را در پس‌زمینه بفرستید و سپس تب/برنامه را ببندید؛ این دو حالت را جداگانه بسنجید.
- در تنظیمات زبان، فارسی و انگلیسی و سپس بازگشت به فارسی را بررسی کنید.

---

## Limo Chat 2.11 — موارد تکمیلی

در پروژهٔ زندهٔ متصل، مهاجرت‌های 2.05 تا 2.10 قبلاً اجرا شده‌اند. اگر این نسخه را روی پروژهٔ دیگری نصب می‌کنید، پس از مهاجرت‌های قبلی، `database/migrations/limochat-v2.05-migration.sql`، `database/migrations/limochat-v2.05-security-hardening.sql`، `database/migrations/limochat-v2.06-migration.sql`، `database/migrations/limochat-v2.07-migration.sql`، `database/migrations/limochat-v2.08-migration.sql`، `database/migrations/limochat-v2.09-migration.sql` و `database/migrations/limochat-v2.10-migration.sql` را به‌ترتیب اجرا کنید. روی پروژهٔ اصلی متصل، آن‌ها را دوباره اجرا نکنید.

### Google OAuth

در Supabase Dashboard → Authentication → Providers → Google، Provider را فعال و Client ID/Secret متعلق به پروژه را ثبت کنید. Redirect URI زیر را در Google Cloud Console مجاز کنید:

`https://zvgpqakgaudtrxjgsrfk.supabase.co/auth/v1/callback`

سپس در Authentication → URL Configuration، این آدرس دقیق را به فهرست Redirect URLs اضافه کنید: `https://xdevelopre.github.io/limochat/`. اگر روی دامنهٔ Cloudflare اجرا می‌کنید، آدرس HTTPS همان دامنه را نیز جداگانه اضافه کنید. نسخهٔ 2.11 در اجرای فایل محلی/localhost مقصد را به GitHub Pages برمی‌گرداند؛ در دامنهٔ HTTPS منتشرشده از همان origin استفاده می‌کند. کلید محرمانه Google و Service Role Key نباید در فایل‌های عمومی سایت قرار بگیرند.

### Storage و ویس

مهاجرت 2.07 مخزن `profile-avatars` را ایجاد می‌کند و آپلود را به پوشه UUID کاربر محدود می‌کند. همچنین سیاست مجزایی برای آپلود فایل صوتی در `chat-media` می‌سازد؛ فقط فایل صوتی با مالکیت و عضویت معتبر پذیرفته می‌شود. پاک‌سازی زمان‌دار پیام‌ها دیگر مستقیماً از `storage.objects` حذف نمی‌کند، چون تغییر metadata مخزن باید از Storage API عبور کند.

### تماس صوتی

تماس از WebRTC و Supabase Realtime برای signaling استفاده می‌کند. STUN برای کشف مسیر شبکه است و جای TURN را نمی‌گیرد. برای پوشش قابل‌اعتماد شبکه‌های موبایل و CGNAT، یک TURN Relay امن با اعتبارنامهٔ کوتاه‌عمر باید جداگانه فراهم شود.

### بایگانی، نشانگر خواندن و Push

مهاجرت 2.10 ستون `chat_states.archived` و جدول‌های `chat_read_states` و `push_subscriptions` را با RLS مبتنی بر `auth.uid()` می‌سازد. تابع/Edge Function ارسال Push هنوز باید در پروژه deploy و Secrets مربوط به VAPID برای آن تنظیم شوند.

### چند حساب روی یک گوشی (نسخه 2.11)

در تنظیمات → حساب کاربری، «افزودن حساب دیگر» را بزنید. نشست حساب فعلی روی همان مرورگر ذخیره می‌شود؛ سپس با آیدی/رمز یا Google وارد حساب دوم شوید. از آن پس هر دو حساب در فهرست ظاهر می‌شوند و با یک لمس قابل تعویض‌اند. حداکثر ۵ حساب پشتیبانی می‌شود. رمز عبور ذخیره نمی‌شود؛ توکن نشست/Refresh Token در فضای ذخیره‌سازی محلی همان مرورگر نگهداری می‌شود، بنابراین روی گوشی مشترک از قفل صفحه استفاده کنید و در صورت واگذاری دستگاه، از همه حساب‌ها خارج شوید و داده‌های سایت را پاک کنید. پاک‌کردن داده‌های مرورگر یا نصب مجدد ممکن است حساب‌های ذخیره‌شده را حذف کند.


## v2.13 — اجرای آفلاین و ساختار جدید

در نسخه 2.13 مهاجرت دیتابیس تازه‌ای لازم نیست. فایل‌های قبلی در `database/migrations/` و کد Edge Functionها در `supabase/functions/` قرار دارند. فایل‌های وب در ریشه و کدهای مرورگر در `assets/` نگهداری می‌شوند. فضای آفلاین یادداشت و پیش‌نویس محلی را نگه می‌دارد؛ پیام‌رسانی زنده همچنان به شبکه نیاز دارد.
