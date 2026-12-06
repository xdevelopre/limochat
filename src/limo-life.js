/* Limo Life 2.20.0 — account-owned data, opt-in public moments, existing Limo AI/Rooms. */
(() => {
 'use strict';
 if (window.LimoLife) return;
 const core=window.LimoCore;
 if(!core?.supabase) throw new Error('LimoCore bridge is unavailable');
 const db=core.supabase,$=id=>document.getElementById(id);
 const user=()=>core.getUser?.(),uid=()=>user()?.uid||null,prefs=()=>core.getPrefs?.()||{};
 const toast=m=>core.showToast?.(m);
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const lang=()=>{const n=['fa','en','ar'].indexOf(prefs().locale);return n<0?0:n;};
 const T={
  dashboard:['خانه','Home','الرئيسية'],pulse:['نبض روزانه','Daily Pulse','نبض اليوم'],moments:['لحظه‌ها','Moments','اللحظات'],map:['نقشه علایق','Interest Map','خريطة الاهتمامات'],achievements:['دستاوردها','Achievements','الإنجازات'],identity:['کارت هویت','ID Card','بطاقة الهوية'],
  subtitle:['فضای شخصی تو برای ارتباط، علایق، لحظه‌ها و دستاوردها','Your personal space for connections, interests, moments and achievements','مساحتك الشخصية للتواصل والاهتمامات واللحظات والإنجازات'],
  loading:['در حال بارگذاری…','Loading…','جارٍ التحميل…'],today:['پیام‌های امروز','Messages today','رسائل اليوم'],week:['فعالیت ۷ روز اخیر','Activity in 7 days','النشاط خلال ٧ أيام'],all:['مجموع پیام‌ها','Total messages','إجمالي الرسائل'],mCount:['لحظه‌های من','My moments','لحظاتي'],iCount:['علایق ثبت‌شده','Saved interests','الاهتمامات المحفوظة'],
  note:['آمار از پیام‌های ثبت‌شده در حساب خودت محاسبه می‌شود؛ محتوای پیام‌ها نمایش داده نمی‌شود.','Stats are calculated from messages sent by your account. Message content is never displayed.','تُحسب الإحصاءات من رسائل حسابك ولا يتم عرض محتوى الرسائل.'],
  private:['فقط خودم','Only me','أنا فقط'],public:['عمومی برای اعضای لیمو','Public to Limo members','عام لأعضاء Limo'],publish:['ثبت لحظه','Save moment','حفظ اللحظة'],momentHint:['لحظه‌ها خصوصی هستند مگر اینکه خودت آن‌ها را عمومی کنی.','Moments are private unless you explicitly make them public.','اللحظات خاصة ما لم تجعلها عامة بنفسك.'],
  momentPlaceholder:['یک خاطره، هدف یا اتفاق کوتاه بنویس…','Write a short memory, goal or event…','اكتب ذكرى أو هدفاً أو حدثاً قصيراً…'],mood:['حال‌وهوا','Mood','المزاج'],interestTitle:['علایق و موضوعات موردعلاقه','Interests and topics','الاهتمامات والموضوعات'],interestPlaceholder:['مثلاً برنامه‌نویسی، موسیقی، طراحی…','e.g. programming, music, design…','مثل البرمجة والموسيقى والتصميم…'],add:['افزودن','Add','إضافة'],interestHint:['این نقشه جغرافیایی نیست؛ شبکه‌ای از علایق انتخابی توست و فقط برای حساب خودت ذخیره می‌شود.','This is not a geographic map. It is a private constellation of interests you choose.','هذه ليست خريطة جغرافية؛ بل شبكة خاصة من الاهتمامات التي تختارها.'],
  achievementsHint:['نشان‌ها از فعالیت واقعی محاسبه می‌شوند؛ قابل خرید یا ویرایش دستی نیستند.','Badges are calculated from recorded activity and cannot be purchased or manually edited.','تُحسب الشارات من النشاط الفعلي ولا يمكن شراؤها أو تعديلها يدوياً.'],
  aiTitle:['Limo AI Companion','Limo AI Companion','مساعد Limo AI'],aiDesc:['ابزار فعلی Limo AI تحلیل محلی گفتگو، استخراج کارها و لینک‌ها و قالب پاسخ دارد؛ هنوز به مدل زبانی مولد ابری متصل نیست.','The current Limo AI provides local chat analysis, task/link extraction and reply templates; it is not connected to a generative cloud model yet.','يوفر Limo AI تحليلاً محلياً للمحادثات واستخراج المهام والروابط وقوالب الرد؛ وهو غير متصل بعد بنموذج توليدي سحابي.'],
  rooms:['Limo Rooms','Limo Rooms','Limo Rooms'],roomsDesc:['اتاق‌های عمومی زنده و فضاهای همکاری از قابلیت‌های موجود Limo World و Limo Space استفاده می‌کنند.','Live public rooms and collaborative spaces use existing Limo World and Limo Space features.','تستخدم الغرف العامة المباشرة ومساحات التعاون ميزات Limo World وLimo Space الحالية.'],
  noData:['هنوز داده‌ای ثبت نشده است.','No data has been recorded yet.','لم يتم تسجيل بيانات بعد.'],error:['خطا: ','Error: ','خطأ: '],saved:['ذخیره شد.','Saved.','تم الحفظ.'],remove:['حذف','Delete','حذف'],me:['شما','You','أنت'],member:['عضو لیمو','Limo member','عضو Limo'],
  first:['اولین ارتباط','First connection','أول تواصل'],firstD:['حداقل یک پیام ارسال کن.','Send at least one message.','أرسل رسالة واحدة على الأقل.'],hundred:['گفتگوگر فعال','Active communicator','متواصل نشط'],hundredD:['۱۰۰ پیام ارسال کن.','Send 100 messages.','أرسل ١٠٠ رسالة.'],firstMoment:['اولین لحظه','First moment','أول لحظة'],firstMomentD:['اولین لحظه را ثبت کن.','Save your first moment.','احفظ لحظتك الأولى.'],storyteller:['راوی لحظه‌ها','Story keeper','حافظ اللحظات'],storytellerD:['۵ لحظه ثبت کن.','Save 5 moments.','احفظ ٥ لحظات.'],explorer:['کاوشگر علایق','Interest explorer','مستكشف الاهتمامات'],explorerD:['۳ علاقه ثبت کن.','Save 3 interests.','احفظ ٣ اهتمامات.'],weekly:['حضور مستمر','Consistent presence','حضور مستمر'],weeklyD:['در ۷ روز اخیر ۲۵ پیام ارسال کن.','Send 25 messages in the last 7 days.','أرسل ٢٥ رسالة خلال آخر ٧ أيام.'],
  id:['شناسه Limo','Limo ID','معرّف Limo'],copy:['کپی شناسه','Copy ID','نسخ المعرّف'],share:['اشتراک‌گذاری','Share','مشاركة'],qrLoading:['در حال ساخت QR…','Generating QR…','جارٍ إنشاء QR…'],qrFailed:['ساخت QR در دسترس نیست؛ شناسه را کپی کن.','QR generation is unavailable; copy your ID instead.','إنشاء QR غير متاح؛ انسخ المعرّف.'],profilePrivate:['پروفایل عمومی نیست؛ QR فقط شناسه Limo را رمزگذاری می‌کند.','Your profile is private; QR encodes only your Limo ID.','ملفك خاص؛ يشفّر QR معرّف Limo فقط.'],profilePublic:['اسکن QR پیوند پروفایل عمومی را باز می‌کند.','Scanning the QR opens your public profile link.','يفتح مسح QR رابط ملفك العام.'],
  aiOpen:['باز کردن دستیار هوشمند','Open AI assistant','فتح المساعد الذكي'],world:['اتاق‌های زنده و Limo World','Live rooms and Limo World','الغرف المباشرة وLimo World'],spaces:['فضاهای همکاری Limo Space','Collaborative Limo Space','مساحات التعاون Limo Space'],
  happy:['خوشحال','Happy','سعيد'],focused:['متمرکز','Focused','مركّز'],grateful:['قدردان','Grateful','ممتن'],calm:['آرام','Calm','هادئ'],excited:['هیجان‌زده','Excited','متحمس'],neutral:['معمولی','Neutral','عادي']
 };
 const t=k=>T[k]?.[lang()]||k;
 const num=n=>Number(n||0).toLocaleString(lang()===0?'fa-IR':lang()===2?'ar':'en');
 const baseRender=window.renderSubMenu;
 let lastProfile=null;
 function styles(){
  if($('limo-life-styles'))return;
  const s=document.createElement('style');s.id='limo-life-styles';
  s.textContent='.life-wrap{padding:12px 12px 30px;max-width:780px;margin:auto}.life-hero{padding:22px 18px;border-radius:24px;background:linear-gradient(125deg,#b7f45d,#62b92a);color:#18320e;box-shadow:0 12px 30px #50961e22}.life-hero h2{margin:0 0 6px;font-size:23px;font-weight:950}.life-hero p{margin:0;font-size:12px;line-height:1.9}.life-tabs{display:flex;gap:7px;overflow:auto;padding:13px 1px 5px;scrollbar-width:none}.life-tabs button{flex:none;border:1px solid var(--border);border-radius:999px;background:var(--panel);color:var(--muted);padding:9px 13px;font-size:11px;font-weight:800}.life-tabs button.active{background:var(--primary-soft);border-color:var(--primary);color:var(--primary-dark)}.life-card{margin:11px 0;padding:15px;border:1px solid var(--border);border-radius:19px;background:var(--panel);box-shadow:0 7px 22px #00000008}.life-card h3{margin:0 0 8px;font-size:14px}.life-muted{font-size:11px;color:var(--muted);line-height:1.9}.life-stats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px;margin-top:12px}.life-stat{padding:13px;border:1px solid var(--border);border-radius:16px;background:var(--panel-solid)}.life-stat strong{display:block;color:var(--primary-dark);font-size:23px;font-weight:950}.life-stat small{display:block;color:var(--muted);font-size:10px}.life-btn{border:0;border-radius:12px;background:var(--primary);color:#18320e;padding:10px 13px;font:inherit;font-size:12px;font-weight:900;cursor:pointer}.life-btn.secondary{background:var(--primary-soft);color:var(--text);border:1px solid var(--border)}.life-btn.danger{background:color-mix(in srgb,var(--danger) 12%,var(--panel));color:var(--danger)}.life-field{width:100%;border:1px solid var(--border);border-radius:13px;background:var(--bg);color:var(--text);padding:12px;font:inherit;font-size:13px;margin:6px 0}.life-textarea{min-height:100px;resize:vertical}.life-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.life-row>*{flex:1;min-width:110px}.life-moment{padding:13px;border:1px solid var(--border);border-radius:15px;margin-top:9px;background:var(--panel-solid)}.life-moment p{font-size:13px;line-height:1.9;white-space:pre-wrap;overflow-wrap:anywhere}.life-meta{display:flex;justify-content:space-between;color:var(--muted);font-size:10px}.life-chip-cloud{display:flex;flex-wrap:wrap;justify-content:center;gap:9px;min-height:120px;padding:13px;border-radius:18px;background:radial-gradient(circle,var(--primary-soft),transparent 70%)}.life-chip{border:1px solid color-mix(in srgb,var(--primary) 36%,var(--border));background:var(--panel-solid);color:var(--text);border-radius:999px;padding:9px 14px;font-size:12px;font-weight:800}.life-ach{display:flex;align-items:center;gap:10px;padding:11px 0;border-bottom:1px solid var(--border)}.life-ach:last-child{border:0}.life-ach.locked{opacity:.5}.life-ach-icon{width:42px;height:42px;display:grid;place-items:center;border-radius:14px;background:var(--primary-soft);color:var(--primary-dark)}.life-ach-copy{flex:1}.life-ach-copy b,.life-ach-copy small{display:block}.life-ach-copy b{font-size:12px}.life-ach-copy small{font-size:10px;color:var(--muted)}.life-id{padding:18px;border-radius:24px;background:linear-gradient(135deg,#d9f7ad,#82d33e 66%,#5fb52b);color:#18320e}.life-id-head,.life-id-person{display:flex;align-items:center;justify-content:space-between;gap:12px}.life-id-person{justify-content:flex-start;margin:22px 0}.life-avatar{width:58px;height:58px;object-fit:cover;border-radius:18px;background:#fff8}.life-qr{display:flex;align-items:center;gap:14px;flex-wrap:wrap}.life-qr canvas{width:150px;height:150px;max-width:42vw;border-radius:12px;background:#fff;padding:6px}.life-note{padding:11px;border-radius:13px;background:var(--primary-soft);font-size:11px;line-height:1.9;margin-top:10px}.life-error{color:var(--danger);font-size:11px;line-height:1.8}@media(min-width:560px){.life-stats{grid-template-columns:repeat(3,minmax(0,1fr))}}';
  document.head.append(s);
 }
 function page(title,html){
  const panel=$('submenu'),body=$('submenu-body'),head=$('submenu-title');
  if(!panel||!body)throw new Error('Limo Life screen is unavailable');
  styles();if(head)head.textContent=title;panel.classList.add('active');body.innerHTML='<div class="life-wrap">'+html+'</div>';
 }
 function tabs(active){
  return '<nav class="life-tabs" aria-label="Limo Life">'+[['dashboard','dashboard'],['pulse','pulse'],['moments','moments'],['map','map'],['achievements','achievements'],['identity','identity']].map(x=>'<button type="button" class="'+(x[0]===active?'active':'')+'" data-life-tab="'+x[0]+'">'+t(x[1])+'</button>').join('')+'</nav>';
 }
 function stat(v,label){return '<div class="life-stat"><strong>'+num(v)+'</strong><small>'+esc(label)+'</small></div>';}
 function requireUser(){if(uid())return true;toast(lang()===1?'Sign in to use Limo Life.':'برای استفاده از Limo Life ابتدا وارد حساب شو.');return false;}
 async function countRows(table,since){
  let q=db.from(table).select('id',{count:'exact',head:true}).eq('sender_id',uid());
  if(since)q=q.gte('created_at',since);
  const r=await q;if(r.error)throw r.error;return Number(r.count||0);
 }
 async function countOwned(table,column,field){
  const r=await db.from(table).select(field||'id',{count:'exact',head:true}).eq(column,uid());
  if(r.error)throw r.error;return Number(r.count||0);
 }
 async function metrics(){
  const today=new Date();today.setHours(0,0,0,0);
  const week=new Date(Date.now()-7*86400000).toISOString(),start=today.toISOString();
  const v=await Promise.all([countRows('messages'),countRows('global_messages'),countRows('messages',start),countRows('global_messages',start),countRows('messages',week),countRows('global_messages',week),countOwned('limo_life_moments','user_id','id'),countOwned('limo_life_interests','user_id','interest')]);
  return {all:v[0]+v[1],today:v[2]+v[3],week:v[4]+v[5],moments:v[6],interests:v[7]};
 }
 function dashboard(){
  if(!requireUser())return;
  page('Limo Life','<section class="life-hero"><h2>Limo Life</h2><p>'+t('subtitle')+'</p></section>'+tabs('dashboard')+
   '<section class="life-card"><h3>'+t('pulse')+'</h3><div id="life-stats" class="life-muted">'+t('loading')+'</div><div class="life-note">'+t('note')+'</div></section>'+
   '<section class="life-card"><h3>'+t('aiTitle')+'</h3><p class="life-muted">'+t('aiDesc')+'</p><button class="life-btn" data-life-action="ai">'+t('aiOpen')+'</button></section>'+
   '<section class="life-card"><h3>'+t('rooms')+'</h3><p class="life-muted">'+t('roomsDesc')+'</p><div class="life-row"><button class="life-btn secondary" data-life-action="world">'+t('world')+'</button><button class="life-btn secondary" data-life-action="spaces">'+t('spaces')+'</button></div></section>');
  void loadStats('life-stats');
 }
 async function loadStats(target){
  const root=$(target);if(!root)return;
  try{const m=await metrics();root.innerHTML='<div class="life-stats">'+stat(m.today,t('today'))+stat(m.week,t('week'))+stat(m.all,t('all'))+stat(m.moments,t('mCount'))+stat(m.interests,t('iCount'))+'</div>';}
  catch(e){root.innerHTML='<div class="life-error">'+esc(t('error')+e.message)+'</div><button class="life-btn secondary" data-life-action="reload">↻</button>';}
 }
 function pulse(){
  if(!requireUser())return;
  page(t('pulse'),'<section class="life-hero"><h2>'+t('pulse')+'</h2><p>'+t('note')+'</p></section>'+tabs('pulse')+'<section class="life-card"><div id="life-pulse-stats">'+t('loading')+'</div></section>');
  void loadStats('life-pulse-stats');
 }
 function momentsPage(){
  if(!requireUser())return;
  page(t('moments'),'<section class="life-hero"><h2>'+t('moments')+'</h2><p>'+t('momentHint')+'</p></section>'+tabs('moments')+
   '<section class="life-card"><h3>'+t('moments')+'</h3><textarea class="life-field life-textarea" id="life-moment-body" maxlength="500" placeholder="'+esc(t('momentPlaceholder'))+'"></textarea>'+
   '<div class="life-row"><select class="life-field" id="life-moment-mood" aria-label="'+t('mood')+'">'+['neutral','happy','focused','grateful','calm','excited'].map(x=>'<option value="'+x+'">'+t(x)+'</option>').join('')+'</select>'+
   '<select class="life-field" id="life-moment-audience" aria-label="Audience"><option value="private">'+t('private')+'</option><option value="public">'+t('public')+'</option></select></div><button class="life-btn" data-life-action="create-moment">'+t('publish')+'</button></section>'+
   '<section class="life-card"><h3>'+t('moments')+'</h3><div id="life-moments-list" class="life-muted">'+t('loading')+'</div></section>');
  void loadMoments();
 }
 async function loadMoments(){
  const root=$('life-moments-list');if(!root)return;
  const r=await db.from('limo_life_moments').select('id,user_id,body,mood,audience,created_at').order('created_at',{ascending:false}).limit(40);
  if(r.error){root.textContent=t('error')+r.error.message;return;}
  root.replaceChildren();if(!r.data?.length){root.textContent=t('noData');return;}
  r.data.forEach(row=>{
   const card=document.createElement('article');card.className='life-moment';
   const head=document.createElement('div');head.className='life-meta';
   const who=document.createElement('span');who.textContent=row.user_id===uid()?t('me'):t('member');
   const visibility=document.createElement('span');visibility.textContent=row.audience==='public'?t('public'):t('private');
   head.append(who,visibility);
   const p=document.createElement('p');p.textContent=row.body;
   const date=document.createElement('small');date.className='life-muted';date.textContent=new Date(row.created_at).toLocaleString(lang()===0?'fa-IR':lang()===2?'ar':'en-GB');
   card.append(head,p,date);
   if(row.user_id===uid()){const b=document.createElement('button');b.className='life-btn danger';b.textContent=t('remove');b.dataset.lifeAction='delete-moment';b.dataset.id=row.id;card.append(b);}
   root.append(card);
  });
 }
 async function createMoment(){
  const body=$('life-moment-body')?.value.trim(),mood=$('life-moment-mood')?.value||'neutral',audience=$('life-moment-audience')?.value==='public'?'public':'private';
  if(!body||body.length>500)return toast('متن لحظه باید بین ۱ تا ۵۰۰ نویسه باشد.');
  const r=await db.from('limo_life_moments').insert({user_id:uid(),body,mood,audience});
  if(r.error)return toast(t('error')+r.error.message);
  toast(t('saved'));$('life-moment-body').value='';void loadMoments();void loadStats('life-stats');
 }
 async function deleteMoment(id){
  if(!id||!confirm('این لحظه حذف شود؟'))return;
  const r=await db.from('limo_life_moments').delete().eq('id',id).eq('user_id',uid());
  if(r.error)return toast(t('error')+r.error.message);toast(t('saved'));void loadMoments();
 }
 function mapPage(){
  if(!requireUser())return;
  page(t('map'),'<section class="life-hero"><h2>'+t('map')+'</h2><p>'+t('interestHint')+'</p></section>'+tabs('map')+
   '<section class="life-card"><h3>'+t('interestTitle')+'</h3><div class="life-row"><input id="life-interest-input" class="life-field" maxlength="40" placeholder="'+esc(t('interestPlaceholder'))+'"><button class="life-btn" data-life-action="add-interest">'+t('add')+'</button></div><div id="life-interest-cloud" class="life-chip-cloud">'+t('loading')+'</div></section>');
  void loadInterests();
 }
 async function loadInterests(){
  const root=$('life-interest-cloud');if(!root)return;
  const r=await db.from('limo_life_interests').select('interest').eq('user_id',uid()).order('created_at',{ascending:true}).limit(20);
  if(r.error){root.textContent=t('error')+r.error.message;return;}root.replaceChildren();
  if(!r.data?.length){root.textContent=t('noData');return;}
  r.data.forEach(item=>{const b=document.createElement('button');b.className='life-chip';b.type='button';b.textContent=item.interest+' ×';b.dataset.lifeAction='delete-interest';b.dataset.interest=item.interest;root.append(b);});
 }
 async function addInterest(){
  const interest=$('life-interest-input')?.value.trim().replace(/\s+/g,' ').slice(0,40);if(!interest)return;
  const current=await db.from('limo_life_interests').select('interest',{count:'exact',head:true}).eq('user_id',uid());
  if(current.error)return toast(t('error')+current.error.message);
  if(Number(current.count||0)>=20)return toast(lang()===1?'Maximum 20 interests.':'حداکثر ۲۰ علاقه می‌توانی ثبت کنی.');
  const r=await db.from('limo_life_interests').upsert({user_id:uid(),interest},{onConflict:'user_id,interest',ignoreDuplicates:true});
  if(r.error)return toast(t('error')+r.error.message);
  $('life-interest-input').value='';toast(t('saved'));void loadInterests();void loadStats('life-stats');
 }
 async function deleteInterest(interest){
  const r=await db.from('limo_life_interests').delete().eq('user_id',uid()).eq('interest',interest);
  if(r.error)return toast(t('error')+r.error.message);void loadInterests();void loadStats('life-stats');
 }
 function achievementsPage(){
  if(!requireUser())return;
  page(t('achievements'),'<section class="life-hero"><h2>'+t('achievements')+'</h2><p>'+t('achievementsHint')+'</p></section>'+tabs('achievements')+'<section class="life-card"><div id="life-achievements">'+t('loading')+'</div></section>');
  void loadAchievements();
 }
 async function loadAchievements(){
  const root=$('life-achievements');if(!root)return;
  try{
   const m=await metrics();
   const list=[['fa-paper-plane','first','firstD',m.all>=1,m.all,1],['fa-comments','hundred','hundredD',m.all>=100,m.all,100],['fa-book-open','firstMoment','firstMomentD',m.moments>=1,m.moments,1],['fa-bookmark','storyteller','storytellerD',m.moments>=5,m.moments,5],['fa-compass','explorer','explorerD',m.interests>=3,m.interests,3],['fa-calendar-check','weekly','weeklyD',m.week>=25,m.week,25]];
   root.innerHTML=list.map(x=>'<div class="life-ach '+(x[3]?'':'locked')+'"><span class="life-ach-icon"><i class="fa-solid '+x[0]+'"></i></span><span class="life-ach-copy"><b>'+t(x[1])+'</b><small>'+t(x[2])+' · '+num(x[4])+'/'+num(x[5])+'</small></span><b>'+(x[3]?'✓':'…')+'</b></div>').join('');
  }catch(e){root.textContent=t('error')+e.message;}
 }
 async function identityPage(){
  if(!requireUser())return;
  page(t('identity'),'<section class="life-hero"><h2>'+t('identity')+'</h2><p>'+t('subtitle')+'</p></section>'+tabs('identity')+'<section class="life-card"><div id="life-identity-content">'+t('loading')+'</div></section>');
  try{
   const r=await db.from('profiles').select('id,username,display_name,bio,avatar_url,public_id,is_premium,premium_expires_at,public_profile').eq('id',uid()).single();
   if(r.error)throw r.error;lastProfile=r.data;
   const id=String(r.data.public_id||r.data.username||'');
   const url=new URL(core.getBaseUrl());url.searchParams.set('limoid',id);
   const premium=!!r.data.is_premium&&(!r.data.premium_expires_at||Date.parse(r.data.premium_expires_at)>Date.now());
   const avatar=r.data.avatar_url&&/^https:\/\//i.test(r.data.avatar_url)?'<img class="life-avatar" src="'+esc(r.data.avatar_url)+'" alt="">':'<div class="life-avatar" style="display:grid;place-items:center;font-size:25px">'+esc((r.data.display_name||r.data.username||'L').slice(0,1))+'</div>';
   const root=$('life-identity-content');if(!root)return;
   root.innerHTML='<article class="life-id"><div class="life-id-head"><b>🍋 LIMO CHAT</b><b>'+(premium?'PREMIUM':'FREE')+'</b></div><div class="life-id-person">'+avatar+'<div><b style="font-size:17px">'+esc(r.data.display_name||r.data.username||'Limo User')+'</b><div dir="ltr">@'+esc(r.data.username||'')+'</div></div></div><div>'+t('id')+': '+esc(id||'—')+'</div><div>'+esc(r.data.bio||'')+'</div></article><section class="life-card"><div class="life-qr"><canvas id="life-qr-canvas" width="180" height="180"></canvas><div><b>'+t('id')+'</b><p dir="ltr">'+esc(id||'—')+'</p><small id="life-qr-status">'+t('qrLoading')+'</small></div></div><div class="life-row"><button class="life-btn" data-life-action="copy-id">'+t('copy')+'</button><button class="life-btn secondary" data-life-action="share-id">'+t('share')+'</button></div><div class="life-note">'+(r.data.public_profile?t('profilePublic'):t('profilePrivate'))+'</div></section>';
   if(id)void paintQr(r.data.public_profile?url.href:'Limo ID: '+id);else $('life-qr-status').textContent='شناسه عمومی ثبت نشده است.';
  }catch(e){const root=$('life-identity-content');if(root)root.textContent=t('error')+e.message;}
 }
 async function paintQr(payload){
  const canvas=$('life-qr-canvas'),status=$('life-qr-status');if(!canvas)return;
  try{const mod=await import('https://esm.sh/qrcode@1.5.4?bundle');const QR=mod.default||mod;await QR.toCanvas(canvas,payload,{width:180,margin:1,errorCorrectionLevel:'M',color:{dark:'#18320e',light:'#fff'}});if(status)status.textContent=t('id');}
  catch(e){console.warn('Limo Life QR:',e);if(status)status.textContent=t('qrFailed');}
 }
 async function copyId(){
  const id=String(lastProfile?.public_id||lastProfile?.username||'');if(!id)return;
  try{await navigator.clipboard.writeText(id);toast(t('saved'));}catch{toast(id);}
 }
 async function shareId(){
  const id=String(lastProfile?.public_id||lastProfile?.username||'');if(!id)return;
  const url=new URL(core.getBaseUrl());url.searchParams.set('limoid',id);
  try{if(navigator.share)await navigator.share({title:'Limo ID',text:'Limo ID: '+id,url:url.href});else{await navigator.clipboard.writeText('Limo ID: '+id+'\n'+url.href);toast(t('saved'));}}catch(e){if(e.name!=='AbortError')toast(id);}
 }
 async function openScannedProfile(){
  const key=new URLSearchParams(location.search).get('limoid');if(!key||!uid())return;
  const clean=key.trim().slice(0,80);let r=await db.from('profiles').select('id,public_profile').eq('public_id',clean).maybeSingle();
  if(!r.data&&!r.error)r=await db.from('profiles').select('id,public_profile').eq('username',clean.replace(/^@/,'')).maybeSingle();
  if(r.error||!r.data?.id||!r.data.public_profile){toast('این پروفایل خصوصی است یا در دسترس نیست.');return;}
  history.replaceState(history.state,'',location.pathname);await window.LimoV2?.openUser?.(r.data.id);
 }
 function render(){if(!requireUser())return;dashboard();}
 function routeTab(key){({dashboard,pulse,moments:momentsPage,map:mapPage,achievements:achievementsPage,identity:identityPage})[key]?.();}
 const body=$('submenu-body');
 if(body&&!body.dataset.lifeBound){
  body.dataset.lifeBound='1';
  body.addEventListener('click',event=>{
   const tab=event.target.closest('[data-life-tab]');if(tab){routeTab(tab.dataset.lifeTab);return;}
   const b=event.target.closest('[data-life-action]');if(!b)return;
   const a=b.dataset.lifeAction;
   if(a==='create-moment')void createMoment();
   else if(a==='delete-moment')void deleteMoment(b.dataset.id);
   else if(a==='add-interest')void addInterest();
   else if(a==='delete-interest')void deleteInterest(b.dataset.interest);
   else if(a==='ai')window.LimoV2?.renderAI?.();
   else if(a==='world')window.LimoV2?.renderWorld?.();
   else if(a==='spaces')window.LimoV2?.renderSpace?.();
   else if(a==='copy-id')void copyId();
   else if(a==='share-id')void shareId();
   else if(a==='reload')void loadStats('life-stats');
  });
  body.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.id==='life-interest-input'){e.preventDefault();void addInterest();}});
 }
 window.renderSubMenu=key=>{if(key==='life'){render();return;}if(baseRender)return baseRender(key);};
 window.LimoLife={render,renderPulse:pulse,renderMoments:momentsPage,renderMap:mapPage,renderAchievements:achievementsPage,renderIdentity:identityPage,metrics};
 if(uid())void openScannedProfile();
 console.info('Limo Life 2.20.0 ready');
})();