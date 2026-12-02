# نکات امنیتی — Limo Chat 2.05

- هیچ Supabase service-role key یا کلید خصوصی VAPID در Frontend قرار نگرفته است؛ آن‌ها فقط باید در Edge Function Secrets باشند.
- `limo-push` توکن Bearer را با Supabase Auth اعتبارسنجی می‌کند، مالکیت پیام و مجاز بودن جدول را بررسی می‌کند، و گیرندگان پیام خصوصی را از اعضای همان گفتگو استخراج می‌کند. پیام عمومی فقط برای اشتراک‌های Push ثبت‌شده ارسال می‌شود.
- `push_subscriptions` دارای RLS است و کاربر فقط اشتراک‌های خودش را مدیریت می‌کند. Endpointهای منقضی/نامعتبر در پاسخ‌های 404/410 پاک می‌شوند.
- `chat_read_states` با سیاست‌های RLS مالک‌محور محافظت می‌شود. وضعیت بایگانی نیز در جدول وضعیت گفتگو نگه‌داری می‌شود.
- CORS در Edge Functions به Origin رسمی GitHub Pages محدود شده است؛ در صورت تغییر دامنه فقط Origin دقیق خودتان را مجاز کنید.
- تابع Push متن پیام/نام/تصویر فرستنده را در payload اعلان قرار می‌دهد. گزینه پیش‌نمایش می‌تواند متن را پنهان کند. محتوای اعلان در سیستم‌عامل ممکن است روی صفحه قفل دیده شود؛ کاربران باید از این رفتار آگاه باشند.
- IP دستگاه داده حساس شخصی است؛ جمع‌آوری آن را در اطلاعیه حریم خصوصی افشا کنید، دسترسی را محدود کنید و مدت نگهداری تعریف کنید.
- قابلیت Device Sessions یک فهرست نشست در سطح اپ است و تضمین نمی‌کند که Refresh Token در Auth server باطل شده باشد.
- Web Push تنها پس از Deploy کردن Edge Function، تنظیم VAPID Secrets، مجوز دستگاه و subscription قابل استفاده است. کد موجود در ZIP به‌تنهایی به معنی فعال شدن Push روی پروژه زنده نیست.
- آزمون‌های ایستا جایگزین تست نفوذ، بازبینی مستقل RLS یا ممیزی امنیتی حرفه‌ای نیستند.
- پیش از اجرای SQL روی دیتابیس موجود نسخه پشتیبان بگیرید.


## Multi-account local session storage (2.11)

The account switcher stores each account's Supabase access/refresh session in browser local storage so that `auth.setSession` can switch without asking for the password again. It does not store passwords or service-role credentials. Anyone with access to an unlocked shared device/browser profile may be able to use its saved accounts. Use device screen lock, do not use this feature on public/shared devices, and clear site data when transferring the device. Normal logout is local-only to preserve other account slots; use Supabase account security/session controls to revoke sessions when a device is lost.
