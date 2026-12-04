/* LimoChat 2.17.8 — Arabic UI localization layer.
 * Translates known interface strings only; user-authored message content is not rewritten.
 */
(()=>{'use strict';
if(window.LimoLocale)return;
const dictionaries={
 ar:{
  'تنظیمات':'الإعدادات','تنظیمات گفتگو':'إعدادات المحادثة','حساب کاربری':'الحساب','حریم خصوصی و امنیت':'الخصوصية والأمان','اعلان‌ها':'الإشعارات','داده و حافظه':'البيانات والتخزين','پوشه‌های گفتگو':'مجلدات المحادثات','دستگاه‌ها':'الأجهزة','صرفه‌جویی انرژی':'توفير الطاقة','زبان':'اللغة','راهنما':'المساعدة','پوسته و ظاهر':'المظهر والتخصيص','زبان و جهت نمایش':'اللغة واتجاه العرض','پوسته برنامه':'سمة التطبيق','رنگ تاکیدی برنامه':'اللون الأساسي للتطبيق','اندازه متن':'حجم النص','پیش‌نمایش متن':'معاينة النص','کوچک‌تر':'أصغر','بزرگ‌تر':'أكبر','سفید Aero · روشن':'أبيض Aero · فاتح','Carbon Black · تاریک':'Carbon Black · داكن','فارسی':'الفارسية','English':'الإنجليزية','العربية':'العربية','راست‌چین (RTL)':'من اليمين إلى اليسار (RTL)','چپ‌چین (LTR)':'من اليسار إلى اليمين (LTR)','ذخیره تنظیمات':'حفظ الإعدادات','بازگشت':'رجوع','جستجو':'بحث','ارسال':'إرسال','ذخیره':'حفظ','لغو':'إلغاء','بستن':'إغلاق','تماس صوتی':'مكالمة صوتية','تماس تصویری':'مكالمة فيديو','در حال بارگذاری…':'جارٍ التحميل…','در حال بارگذاری':'جارٍ التحميل','پیام‌رسانی':'المراسلة','گفتگو':'محادثة','پروفایل':'الملف الشخصي','چت‌ها':'المحادثات','تماس‌ها':'المكالمات','برنامه‌ها':'التطبيقات','تنظیمات':'الإعدادات'
 },
 en:{
  'تنظیمات':'Settings','تنظیمات گفتگو':'Chat settings','حساب کاربری':'Account','حریم خصوصی و امنیت':'Privacy & Security','اعلان‌ها':'Notifications','داده و حافظه':'Data & Storage','پوشه‌های گفتگو':'Chat folders','دستگاه‌ها':'Devices','صرفه‌جویی انرژی':'Power saving','زبان':'Language','راهنما':'Help','زبان و جهت نمایش':'Language & layout','پوسته برنامه':'App theme','رنگ تاکیدی برنامه':'Accent color','اندازه متن':'Text size','پیش‌نمایش متن':'Text preview','کوچک‌تر':'Smaller','بزرگ‌تر':'Larger','سفید Aero · روشن':'Aero White · Light','Carbon Black · تاریک':'Carbon Black · Dark','فارسی':'Persian','English':'English','العربية':'Arabic','راست‌چین (RTL)':'Right-to-left (RTL)','چپ‌چین (LTR)':'Left-to-right (LTR)','ذخیره تنظیمات':'Save settings','بازگشت':'Back','جستجو':'Search','ارسال':'Send','ذخیره':'Save','لغو':'Cancel','بستن':'Close','تماس صوتی':'Voice call','تماس تصویری':'Video call','در حال بارگذاری…':'Loading…','در حال بارگذاری':'Loading','پیام‌رسانی':'Messaging','گفتگو':'Chat','پروفایل':'Profile','چت‌ها':'Chats','تماس‌ها':'Calls','برنامه‌ها':'Apps','تنظیمات':'Settings'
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
  if(value!==undefined)node.nodeValue=original.replace(key,value);
  else if(locale==='fa')node.nodeValue=original;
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
  if(value!==undefined)node.setAttribute(attr,original.replace(key,value));
  else if(locale==='fa')node.setAttribute(attr,original);
 }
 for(const child of node.childNodes)translateNode(child);
}
function set(next){
 locale=['fa','en','ar'].includes(next)?next:'fa';
 document.documentElement.lang=locale;
 document.documentElement.dir=locale==='en'?'ltr':'rtl';
 translateNode(document.body);
}
function start(){
 if(observer)return;
 observer=new MutationObserver(records=>records.forEach(record=>{
  if(record.type==='childList')record.addedNodes.forEach(translateNode);
  else if(record.type==='characterData')translateNode(record.target);
 }));
 observer.observe(document.body,{subtree:true,childList:true,characterData:true});
 set(locale);
}
window.LimoLocale={set,start,get:()=>locale};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();