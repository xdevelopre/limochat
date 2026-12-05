/* LimoChat 2.17.8 — Arabic UI localization layer.
 * Translates known interface strings only; user-authored message content is not rewritten.
 */
(()=>{'use strict';
if(window.LimoLocale)return;
const dictionaries={
 ar:{
  'تنظیمات':'الإعدادات','تنظیمات گفتگو':'إعدادات المحادثة','حساب کاربری':'الحساب','حریم خصوصی و امنیت':'الخصوصية والأمان','اعلان‌ها':'الإشعارات','داده و حافظه':'البيانات والتخزين','پوشه‌های گفتگو':'مجلدات المحادثات','دستگاه‌ها':'الأجهزة','صرفه‌جویی انرژی':'توفير الطاقة','زبان':'اللغة','راهنما':'المساعدة','پوسته و ظاهر':'المظهر والتخصيص','زبان و جهت نمایش':'اللغة واتجاه العرض','پوسته برنامه':'سمة التطبيق','رنگ تاکیدی برنامه':'اللون الأساسي للتطبيق','اندازه متن':'حجم النص','پیش‌نمایش متن':'معاينة النص','کوچک‌تر':'أصغر','بزرگ‌تر':'أكبر','سفید Aero · روشن':'أبيض Aero · فاتح','Carbon Black · تاریک':'Carbon Black · داكن','فارسی':'الفارسية','English':'الإنجليزية','العربية':'العربية','راست‌چین (RTL)':'من اليمين إلى اليسار (RTL)','چپ‌چین (LTR)':'من اليسار إلى اليمين (LTR)','ذخیره تنظیمات':'حفظ الإعدادات','بازگشت':'رجوع','جستجو':'بحث','ارسال':'إرسال','ذخیره':'حفظ','لغو':'إلغاء','بستن':'إغلاق','تماس صوتی':'مكالمة صوتية','تماس تصویری':'مكالمة فيديو','در حال بارگذاری…':'جارٍ التحميل…','در حال بارگذاری':'جارٍ التحميل','پیام‌رسانی':'المراسلة','گفتگو':'محادثة','پروفایل':'الملف الشخصي','چت‌ها':'المحادثات','تماس‌ها':'المكالمات','برنامه‌ها':'التطبيقات','تنظیمات':'الإعدادات','ارسال پرسش و گزارش':'إرسال سؤال أو بلاغ','راهنمای لیمو چت':'دليل LimoChat','قابلیت‌های لیمو':'ميزات LimoChat','حریم خصوصی':'الخصوصية','مدیریت کاربران مسدودشده':'إدارة المستخدمين المحظورين','نمایش و حریم خصوصی':'العرض والخصوصية','نمایش نام من به‌صورت ناشناس در پیام‌های جدید':'إظهار اسمي كمجهول في الرسائل الجديدة','ارسال رسید خوانده‌شدن پیام‌ها':'إرسال إشعارات القراءة','نمایش عمومی پروفایل من':'إظهار ملفي الشخصي للعامة','نمایش آخرین بازدید من':'إظهار آخر ظهور لي','وضعیت حضور آنلاین':'حالة الاتصال','آخرین بازدید':'آخر ظهور','آنلاین':'متصل الآن','در حال تماس':'جارٍ الاتصال','تماس برقرار است':'المكالمة متصلة','تماس پایان یافت':'انتهت المكالمة','تماس رد شد':'تم رفض المكالمة','ترجمه پیام':'ترجمة الرسالة','کپی ترجمه':'نسخ الترجمة','متن اصلی':'النص الأصلي','پیام بنویسید...':'اكتب رسالة...','پیام‌های ذخیره‌شده':'الرسائل المحفوظة','بازی‌ها':'الألعاب','موسیقی':'الموسيقى','بازارچه':'السوق','خبرهای جامعه':'أخبار المجتمع','پوستر رویداد':'ملصق فعالية','نوع قلم برنامه':'خط التطبيق','خروج از همه نشست‌ها به‌جز این دستگاه':'تسجيل الخروج من جميع الجلسات باستثناء هذا الجهاز','تماس فقط در گفتگوی خصوصی دونفره فعال است':'المكالمات متاحة فقط في المحادثات الخاصة بين شخصين'
 },
 en:{
  'تنظیمات':'Settings','تنظیمات گفتگو':'Chat settings','حساب کاربری':'Account','حریم خصوصی و امنیت':'Privacy & Security','اعلان‌ها':'Notifications','داده و حافظه':'Data & Storage','پوشه‌های گفتگو':'Chat folders','دستگاه‌ها':'Devices','صرفه‌جویی انرژی':'Power saving','زبان':'Language','راهنما':'Help','زبان و جهت نمایش':'Language & layout','پوسته برنامه':'App theme','رنگ تاکیدی برنامه':'Accent color','اندازه متن':'Text size','پیش‌نمایش متن':'Text preview','کوچک‌تر':'Smaller','بزرگ‌تر':'Larger','سفید Aero · روشن':'Aero White · Light','Carbon Black · تاریک':'Carbon Black · Dark','فارسی':'Persian','English':'English','العربية':'Arabic','راست‌چین (RTL)':'Right-to-left (RTL)','چپ‌چین (LTR)':'Left-to-right (LTR)','ذخیره تنظیمات':'Save settings','بازگشت':'Back','جستجو':'Search','ارسال':'Send','ذخیره':'Save','لغو':'Cancel','بستن':'Close','تماس صوتی':'Voice call','تماس تصویری':'Video call','در حال بارگذاری…':'Loading…','در حال بارگذاری':'Loading','پیام‌رسانی':'Messaging','گفتگو':'Chat','پروفایل':'Profile','چت‌ها':'Chats','تماس‌ها':'Calls','برنامه‌ها':'Apps','تنظیمات':'Settings','ارسال پرسش و گزارش':'Send a question or report','راهنمای لیمو چت':'LimoChat guide','قابلیت‌های لیمو':'LimoChat features','حریم خصوصی':'Privacy','مدیریت کاربران مسدودشده':'Manage blocked users','نمایش و حریم خصوصی':'Display and privacy','نمایش نام من به‌صورت ناشناس در پیام‌های جدید':'Show my name as anonymous in new messages','ارسال رسید خوانده‌شدن پیام‌ها':'Send read receipts','نمایش عمومی پروفایل من':'Make my profile public','نمایش آخرین بازدید من':'Show my last seen','وضعیت حضور آنلاین':'Online presence','آخرین بازدید':'Last seen','آنلاین':'Online','در حال تماس':'Calling','تماس برقرار است':'Call connected','تماس پایان یافت':'Call ended','تماس رد شد':'Call declined','ترجمه پیام':'Translate message','کپی ترجمه':'Copy translation','متن اصلی':'Original text','پیام بنویسید...':'Write a message...','پیام‌های ذخیره‌شده':'Saved messages','بازی‌ها':'Games','موسیقی':'Music','بازارچه':'Marketplace','خبرهای جامعه':'Community news','پوستر رویداد':'Event poster','نوع قلم برنامه':'App font','خروج از همه نشست‌ها به‌جز این دستگاه':'Sign out all sessions except this device','تماس فقط در گفتگوی خصوصی دونفره فعال است':'Calls are available only in one-to-one private chats'
 }
};
const originals=new WeakMap(),attrOriginals=new WeakMap();
let locale='fa',observer=null;
const normalize=s=>String(s||'').replace(/\s+/g,' ').trim();
function translateNode(node){
 if(node.nodeType===Node.TEXT_NODE){
  if(node.parentElement?.closest('script,style,textarea,input,[contenteditable="true"],.msg-text,.message-bubble,.l14-secure-msg,.chat-preview,.user-content,[data-no-translate]'))return;
  const original=originals.has(node)?originals.get(node):node.nodeValue;
  if(!originals.has(node))originals.set(node,original);
  const key=normalize(original);
  const value=dictionaries[locale]?.[key];
  if(value!==undefined){const translated=original.replace(key,value);if(node.nodeValue!==translated)node.nodeValue=translated;}
  else if(locale==='fa'&&node.nodeValue!==original)node.nodeValue=original;
  return;
 }
 if(node.nodeType!==Node.ELEMENT_NODE)return;
 const skip=node.closest('script,style,textarea,input,[contenteditable="true"],.msg-text,.message-bubble,.l14-secure-msg,.chat-preview,.user-content,[data-no-translate]');
 if(skip)return;
 for(const attr of ['placeholder','title','aria-label']){
  if(!node.hasAttribute(attr))continue;
  let map=attrOriginals.get(node);if(!map){map={};attrOriginals.set(node,map);}
  if(!(attr in map))map[attr]=node.getAttribute(attr);
  const original=map[attr],key=normalize(original),value=dictionaries[locale]?.[key];
  if(value!==undefined){const translated=original.replace(key,value);if(node.getAttribute(attr)!==translated)node.setAttribute(attr,translated);}
  else if(locale==='fa'&&node.getAttribute(attr)!==original)node.setAttribute(attr,original);
 }
 for(const child of node.childNodes)translateNode(child);
}
function set(next){
 locale=['fa','en','ar'].includes(next)?next:'fa';
 document.documentElement.lang=locale;
 document.documentElement.dir=locale==='en'?'ltr':'rtl';
 // Keep localization work inside the active settings panel and app navigation.
 // A full document walk includes large chat histories and can freeze low-memory devices.
 const roots=[document.querySelector('#submenu.active'),document.querySelector('.bottom-nav')].filter(Boolean);
 for(const root of roots)translateNode(root);
}
function start(){
 if(observer||!document.body)return;
 observer=new MutationObserver(records=>records.forEach(record=>{
  const scope=record.target.nodeType===Node.ELEMENT_NODE?record.target.closest('#submenu,.bottom-nav'):record.target.parentElement?.closest('#submenu,.bottom-nav');
  if(!scope)return;
  record.addedNodes.forEach(translateNode);
 }));
 // Only added UI nodes are translated. Do not observe characterData: our own
 // translations mutate text nodes and should never re-enter the observer.
 observer.observe(document.body,{subtree:true,childList:true});
}
window.LimoLocale={set,start,get:()=>locale};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();