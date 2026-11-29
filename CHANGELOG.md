# Changelog — Limo Chat 2.05

## 2.05 Stability & Profile Fix Pack
- Module loader now resolves `limo-v2.js` relative to the inline module URL, checks HTTP status/MIME/HTML fallbacks before importing, and gives a clear `file://` deployment warning.
- Service worker cache generation bumped to `limo-chat-v2.05-fix1-shell`.
- Added a dedicated profile tab/page with a larger circular avatar, display name, username, bio, stable Limo ID and subscription status.
- Settings profile card now opens the profile page.
- Added Premium-only custom avatar uploads from the device; images are validated and converted to WebP (512px max dimension).
- Added a dedicated public-read `profile-avatars` storage bucket with RLS-enforced Premium-only writes to each user's UUID folder.
- Added `limochat-v2.05-profile-avatar-migration.sql`; execute it after the base 2.05 migration.
- ZIP layout is flat at the archive root to reduce accidental deployment of nested folders and missing `limo-v2.js`.

# تاریخچه تغییرات — Limo Chat 2.05

## 2.05
- بازطراحی تنظیمات به گروه‌ها و کارت‌های سفید با آیکون‌های رنگی و توضیحات.
- ساخت کاتالوگ داخلی برنامه‌ها با کارت ویژه، جست‌وجو و دسته‌بندی.
- طراحی منوی + برای شروع گفتگوی خصوصی، ایجاد گروه/کانال و بازکردن چت عمومی.
- افزودن بایگانی پایدار، شمارنده پیام خوانده‌نشده و ذخیره آخرین زمان خواندن.
- ارتقای حباب پیام چت عمومی و نمایش هویت/آواتار فرستنده.
- افزودن منوی واکنش و عملیات پیام شامل پاسخ، کپی، رشته، کپی لینک، فوروارد متن، گزارش و سنجاق.
- اعلان مرورگر با هویت فرستنده و پیش‌نمایش متن/نوع فایل؛ افزودن Web Push با Edge Function، جدول اشتراک و Service Worker.
- گسترش نگاشت ترجمه انگلیسی برای عناصر اصلی رابط و بازگشت‌پذیری آن به فارسی.
- اصلاح خطاهای اسکریپت Edge Function نشست دستگاه؛ اضافه شدن cache version 2.05.
- مهاجرت افزایشی `limochat-v2.05-migration.sql` و آزمون ایستای 49 موردی.

## 2.04.2
- Replace unsupported bottom navigation Apps icon with Font Awesome Free `fa-table-cells-large`.
- Improve database schema error reporting with the original PostgREST/PostgreSQL code and message.

## 2.04
- Reworked feature-module loader and added app-managed device sessions.
- Added an optional Edge Function for trusted IP capture.
- Updated logo, favicon and PWA icons.
