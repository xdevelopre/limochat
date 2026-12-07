/* Limo Life 2.22.0 — redesigned dashboard layer over the existing account-backed features. */
import './limo-life.js?build=22004-fast-start';
(() => {
  'use strict';
  if (window.LimoLifeDashboard) return;
  const core=window.LimoCore, original=window.LimoLife;
  if(!core?.supabase||!original)throw new Error('Limo Life base module is unavailable');
  const db=core.supabase,$=id=>document.getElementById(id);
  const uid=()=>core.getUser?.()?.uid||null,prefs=()=>core.getPrefs?.()||{};
  const locale=()=>prefs().locale==='en'?'en':prefs().locale==='ar'?'ar':'fa';
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const n=v=>Number(v||0).toLocaleString(locale()==='fa'?'fa-IR':locale()==='ar'?'ar':'en');
  const words={
    home:['خانه','Home','الرئيسية'],achievements:['دستاوردها','Achievements','الإنجازات'],rooms:['اتاق‌ها','Rooms','الغرف'],profile:['پروفایل','Profile','الملف الشخصي'],
    daily:['نبض روزانه','Daily pulse','نبض اليوم'],activity:['نمودار فعالیت','Activity chart','مخطط النشاط'],today:['امروز','Today','اليوم'],week:['۷ روز اخیر','Last 7 days','آخر ٧ أيام'],messages:['مجموع پیام‌ها','Total messages','إجمالي الرسائل'],
    interests:['نقشه علایق','Interest map','خريطة الاهتمامات'],moments:['لحظه‌ها','Moments','اللحظات'],recent:['لحظه‌های اخیر','Recent moments','اللحظات الأخيرة'],addMoment:['ثبت لحظه جدید','Add a moment','أضف لحظة'],
    identity:['کارت هویت لیمو','Limo identity card','بطاقة هوية Limo'],personalProfile:['پروفایل من','My profile','ملفي الشخصي'],editProfile:['ویرایش اطلاعات','Edit profile','تعديل الملف الشخصي'],editAvatar:['تغییر تصویر','Change photo','تغيير الصورة'],privacyStatus:['نمایش پروفایل','Profile visibility','ظهور الملف الشخصي'],publicProfile:['عمومی','Public','عام'],privateProfile:['خصوصی','Private','خاص'],accountStatus:['وضعیت حساب','Account status','حالة الحساب'],registeredAt:['تاریخ عضویت','Joined','تاريخ الانضمام'],profileHint:['اطلاعات حساب و شناسه‌ی اختصاصی لیمو','Account details and your Limo identity','تفاصيل الحساب ومعرّف Limo'],qrHint:['این کد، شناسه‌ی لیمو شما را در خود دارد.','This QR contains your Limo ID.','يحتوي رمز QR هذا على معرّف Limo الخاص بك.'],viewAll:['مشاهده همه','View all','عرض الكل'],settings:['تنظیمات لیمو لایف','Limo Life settings','إعدادات Limo Life'],
    note:['آمار فقط از زمان و تعداد پیام‌ها محاسبه می‌شود؛ محتوای پیام‌ها نمایش داده نمی‌شود.','Statistics use message timestamps and counts only. Message content is never displayed.','تعتمد الإحصاءات على عدد الرسائل وتوقيتها فقط، ولا يتم عرض محتوى الرسائل.'],
    emptyMoments:['هنوز لحظه‌ای ثبت نکرده‌ای','No moments saved yet','لم تحفظ أي لحظات بعد'],emptyInterests:['اولین علاقه‌ات را اضافه کن','Add your first interest','أضف اهتمامك الأول'],
    settingsText:['مدیریت حریم خصوصی لحظه‌ها و پروفایل از تنظیمات امنیت و حریم خصوصی لیمو چت انجام می‌شود.','Manage moment and profile visibility in Limo Chat privacy settings.','تتم إدارة خصوصية اللحظات والملف الشخصي من إعدادات الخصوصية في Limo Chat.'],
    roomsText:['به فضاهای زنده و همکاری لیمو وصل شو.','Connect to Limo live rooms and collaboration spaces.','اتصل بغرف Limo المباشرة ومساحات التعاون.'],
    world:['ورود به Limo World','Open Limo World','افتح Limo World'],spaces:['ورود به Limo Space','Open Limo Space','افتح Limo Space'],back:['بازگشت','Back','رجوع'],loading:['در حال بارگذاری…','Loading…','جارٍ التحميل…'],error:['خطا در دریافت داده‌ها','Could not load data','تعذر تحميل البيانات'],id:['شناسه Limo','Limo ID','معرّف Limo'],copy:['کپی شناسه','Copy ID','نسخ المعرّف'],saved:['ذخیره شد','Saved','تم الحفظ']
  };
  const t=k=>words[k]?.[locale()==='fa'?0:locale()==='en'?1:2]||k;
  const baseRender=window.renderSubMenu;
  const link=document.createElement('link');link.rel='stylesheet';link.href=new URL('./limo-life-dashboard.css?build=22202-profile-polish',import.meta.url).href;document.head.append(link);
  function closeLife(){$('submenu')?.classList.remove('limo-life-active');window.closeSubMenu?.();}
  function header(){return '<header class="life-topbar"><button type="button" class="life-top-action" data-life-dash="close" aria-label="'+esc(t('back'))+'"><i class="fa-solid fa-arrow-right"></i></button><div class="life-brand"><span class="life-brand-icon"><i class="fa-solid fa-leaf"></i></span><b>Limo Life</b></div><button type="button" class="life-top-action" data-life-dash="settings" aria-label="'+esc(t('settings'))+'"><i class="fa-solid fa-gear"></i></button></header>';}
  function dock(active){
    const body=$('submenu-body');if(!body)return;
    const wrap=body.querySelector('.life-wrap');
    if(wrap&&!wrap.querySelector('.life-topbar'))wrap.insertAdjacentHTML('afterbegin',header());
    body.querySelector('.life-dock')?.remove();
    const nav=document.createElement('nav');nav.className='life-dock';nav.setAttribute('aria-label','Limo Life');
    const items=[['home','fa-house'],['achievements','fa-trophy'],['rooms','fa-users'],['profile','fa-user']];
    nav.innerHTML=items.map(x=>'<button type="button" class="'+(x[0]===active?'active':'')+'" data-life-route="'+x[0]+'"><i class="fa-solid '+x[1]+'"></i><span>'+t(x[0])+'</span></button>').join('');
    body.append(nav);
  }
  function shell(html,active='home'){
    const panel=$('submenu'),body=$('submenu-body');if(!panel||!body)throw new Error('Limo Life screen is unavailable');
    panel.classList.add('active','limo-life-active');
    body.innerHTML='<div class="life-dashboard-wrap">'+header()+html+'</div>';
    dock(active);
  }
  async function profileData(){
    const r=await db.from('profiles').select('username,display_name,bio,avatar_url,public_id,is_premium,premium_expires_at,public_profile,created_at').eq('id',uid()).maybeSingle();
    if(r.error)throw r.error;return r.data||{};
  }
  function dateKey(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
  async function activityData(){
    const from=new Date();from.setHours(0,0,0,0);from.setDate(from.getDate()-6);
    const [a,b]=await Promise.all([
      db.from('messages').select('created_at').eq('sender_id',uid()).gte('created_at',from.toISOString()).order('created_at',{ascending:true}).limit(2500),
      db.from('global_messages').select('created_at').eq('sender_id',uid()).gte('created_at',from.toISOString()).order('created_at',{ascending:true}).limit(2500)
    ]);
    if(a.error)throw a.error;if(b.error)throw b.error;
    const counts=new Map();
    for(const row of [...(a.data||[]),...(b.data||[])]){const k=dateKey(new Date(row.created_at));counts.set(k,(counts.get(k)||0)+1);}
    return Array.from({length:7},(_,i)=>{const d=new Date(from);d.setDate(from.getDate()+i);return {label:d.toLocaleDateString(locale()==='fa'?'fa-IR':locale()==='ar'?'ar':'en-GB',{weekday:'short'}),count:counts.get(dateKey(d))||0};});
  }
  function chartHTML(series){
    const max=Math.max(1,...series.map(x=>x.count));
    return '<div class="life-chart-bars">'+series.map(x=>'<div class="life-chart-day" title="'+n(x.count)+'"><div class="life-chart-track"><span style="height:'+Math.max(5,Math.round(x.count/max*100))+'%"></span></div><small>'+esc(x.label)+'</small></div>').join('')+'</div>';
  }
  function interestHTML(rows){
    const coords=[[18,40],[36,12],[64,12],[82,40],[69,82],[31,82]],icons=['fa-gamepad','fa-music','fa-palette','fa-plane','fa-code','fa-camera'];
    const values=(rows||[]).slice(0,6);
    return '<div class="life-network"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">'+coords.slice(0,Math.max(1,values.length)).map(p=>'<line x1="50" y1="50" x2="'+p[0]+'" y2="'+p[1]+'"></line>').join('')+'</svg><div class="life-network-center"><i class="fa-solid fa-leaf"></i></div>'+
      (values.length?values.map((v,i)=>'<button type="button" class="life-interest-node" style="left:'+coords[i][0]+'%;top:'+coords[i][1]+'%" data-life-dash="map"><i class="fa-solid '+icons[i]+'"></i><span>'+esc(v.interest)+'</span></button>').join(''):'<span class="life-network-empty">'+t('emptyInterests')+'</span>')+'</div>';
  }
  function momentsHTML(rows){
    const icons={happy:'fa-sun',focused:'fa-bullseye',grateful:'fa-heart',calm:'fa-cloud-sun',excited:'fa-bolt',neutral:'fa-book-open'};
    const values=(rows||[]).slice(0,3);
    return values.map(v=>'<button type="button" class="life-moment-preview" data-life-dash="moments"><i class="fa-solid '+(icons[v.mood]||icons.neutral)+'"></i><b>'+esc(v.body)+'</b><small>'+new Date(v.created_at).toLocaleDateString(locale()==='fa'?'fa-IR':locale()==='ar'?'ar':'en-GB')+'</small></button>').join('')+
      '<button type="button" class="life-moment-preview life-moment-add" data-life-dash="moments"><i class="fa-solid fa-plus"></i><b>'+t('addMoment')+'</b></button>';
  }
  function renderProfile(root,p){
    if(!root)return;
    const name=p.display_name||p.username||'Limo User',id=p.public_id||p.username||'';
    const avatar=p.avatar_url&&/^https:\/\//i.test(p.avatar_url)?'<img class="life-profile-avatar" src="'+esc(p.avatar_url)+'" alt="">':'<div class="life-profile-avatar life-avatar-fallback">'+esc(String(name).slice(0,1))+'</div>';
    const premium=!!p.is_premium&&(!p.premium_expires_at||Date.parse(p.premium_expires_at)>Date.now());
    root.innerHTML='<div class="life-profile-row">'+avatar+'<div class="life-profile-copy"><b>'+esc(name)+'</b><small dir="ltr">@'+esc(p.username||id||'limo-user')+'</small>'+(p.bio?'<p>'+esc(p.bio)+'</p>':'')+'</div>'+(premium?'<span class="life-premium-tag"><i class="fa-solid fa-crown"></i> Premium</span>':'')+'</div>';
  }
  async function renderMiniQr(profile,canvasId='life-mini-qr',statusId=''){
    const canvas=$(canvasId),id=profile.public_id||profile.username;if(!canvas||!id)return;
    const status=statusId?$(statusId):null;
    try{const mod=await import('https://esm.sh/qrcode@1.5.4?bundle');const QR=mod.default||mod;await QR.toCanvas(canvas,'Limo ID: '+id,{width:canvas.width||96,margin:1,errorCorrectionLevel:'M',color:{dark:'#18320e',light:'#fff'}});if(status)status.textContent=t('id');}
    catch(e){console.warn('Limo Life QR unavailable:',e?.message||e);if(status)status.textContent=t('copy')+' · '+t('id');}
  }
  async function loadDashboard(){
    const jobs=await Promise.allSettled([
      original.metrics(),profileData(),activityData(),
      db.from('limo_life_interests').select('interest').eq('user_id',uid()).order('created_at',{ascending:true}).limit(20),
      db.from('limo_life_moments').select('body,mood,created_at').eq('user_id',uid()).order('created_at',{ascending:false}).limit(3)
    ]);
    const m=jobs[0],p=jobs[1],a=jobs[2],i=jobs[3],mom=jobs[4];
    if(m.status==='fulfilled'&&$('life-dash-stats')){
      const x=m.value;$('life-dash-stats').innerHTML='<div><b>'+n(x.today)+'</b><small>'+t('today')+'</small></div><div><b>'+n(x.week)+'</b><small>'+t('week')+'</small></div><div><b>'+n(x.all)+'</b><small>'+t('messages')+'</small></div>';
    }else if($('life-dash-stats'))$('life-dash-stats').textContent=t('error');
    if(p.status==='fulfilled'){
      window.__limoLifeDashProfile=p.value;renderProfile($('life-dash-profile'),p.value);
      const name=p.value.display_name||p.value.username||'Limo User',id=p.value.public_id||p.value.username||'',card=$('life-dash-id');
      if(card){card.innerHTML='<div class="life-id-card"><div class="life-id-main"><span class="life-id-logo"><i class="fa-solid fa-leaf"></i></span><span><b>'+t('identity')+'</b><small>'+esc(name)+' · '+esc(id||'—')+'</small></span></div><canvas id="life-mini-qr" width="96" height="96"></canvas></div>';void renderMiniQr(p.value);}
    }else{if($('life-dash-profile'))$('life-dash-profile').textContent=t('error');if($('life-dash-id'))$('life-dash-id').textContent=t('error');}
    if(a.status==='fulfilled'&&$('life-dash-chart'))$('life-dash-chart').innerHTML=chartHTML(a.value);else if($('life-dash-chart'))$('life-dash-chart').textContent=t('error');
    if(i.status==='fulfilled'&&!i.value.error&&$('life-dash-interests'))$('life-dash-interests').innerHTML=interestHTML(i.value.data||[]);else if($('life-dash-interests'))$('life-dash-interests').textContent=t('error');
    if(mom.status==='fulfilled'&&!mom.value.error&&$('life-dash-moments'))$('life-dash-moments').innerHTML=momentsHTML(mom.value.data||[]);else if($('life-dash-moments'))$('life-dash-moments').textContent=t('error');
  }
  function render(){
    if(!uid()){core.showToast?.('برای استفاده از Limo Life ابتدا وارد حساب شو.');return;}
    shell('<section class="life-profile-panel" id="life-dash-profile"><span class="life-loading">'+t('loading')+'</span></section>'+
      '<section class="life-dash-card life-pulse-card"><div class="life-section-head"><h3>'+t('daily')+'</h3><span><i class="fa-solid fa-wave-square"></i> '+t('activity')+'</span></div><div id="life-dash-chart" class="life-chart">'+t('loading')+'</div><div id="life-dash-stats" class="life-dash-stats"></div><p class="life-privacy-note">'+t('note')+'</p></section>'+
      '<section class="life-dash-card"><div class="life-section-head"><h3>'+t('interests')+'</h3><button data-life-dash="map">'+t('viewAll')+' <i class="fa-solid fa-arrow-left"></i></button></div><div id="life-dash-interests" class="life-network">'+t('loading')+'</div></section>'+
      '<section class="life-dash-card"><div class="life-section-head"><h3>'+t('recent')+'</h3><button data-life-dash="moments">'+t('viewAll')+' <i class="fa-solid fa-arrow-left"></i></button></div><div id="life-dash-moments" class="life-moments-grid">'+t('loading')+'</div></section>'+
      '<section class="life-dash-card"><div class="life-section-head"><h3>'+t('identity')+'</h3><button data-life-dash="profile">'+t('viewAll')+' <i class="fa-solid fa-arrow-left"></i></button></div><div id="life-dash-id">'+t('loading')+'</div></section>');
    void loadDashboard();
  }
  function rooms(){
    shell('<section class="life-rooms-hero"><h2>'+t('rooms')+'</h2><p>'+t('roomsText')+'</p></section>'+
      '<button class="life-room-link" data-life-dash="world"><span><i class="fa-solid fa-earth-americas"></i></span><b>Limo World</b><small>'+t('world')+'</small><i class="fa-solid fa-chevron-left"></i></button>'+
      '<button class="life-room-link" data-life-dash="space"><span><i class="fa-solid fa-users"></i></span><b>Limo Space</b><small>'+t('spaces')+'</small><i class="fa-solid fa-chevron-left"></i></button>','rooms');
  }
  function settings(){
    shell('<section class="life-rooms-hero"><h2>'+t('settings')+'</h2><p>'+t('settingsText')+'</p></section>'+
      '<button class="life-room-link" data-life-dash="privacy"><span><i class="fa-solid fa-shield-halved"></i></span><b>Privacy & Security</b><small>'+t('settingsText')+'</small><i class="fa-solid fa-chevron-left"></i></button>'+
      '<button class="life-room-link" data-life-dash="profile"><span><i class="fa-solid fa-id-card"></i></span><b>'+t('identity')+'</b><small>'+t('id')+'</small><i class="fa-solid fa-chevron-left"></i></button>');
  }
  function profilePage(){
    if(!uid()){core.showToast?.('برای استفاده از Limo Life ابتدا وارد حساب شو.');return;}
    shell('<section class="life-profile-page"><div class="life-profile-detail-card" id="life-profile-detail"><div class="life-profile-loading">'+t('loading')+'</div></div></section>','profile');
    void loadLifeProfile();
  }
  async function loadLifeProfile(){
    const root=$('life-profile-detail');if(!root)return;
    try{
      const p=await profileData();if(!root.isConnected)return;
      const name=p.display_name||p.username||'Limo User',username=p.username||'',id=String(p.public_id||p.username||'');
      const premium=!!p.is_premium&&(!p.premium_expires_at||Date.parse(p.premium_expires_at)>Date.now());
      const avatar=p.avatar_url&&/^https:\/\//i.test(p.avatar_url)?'<img class="life-profile-large-avatar" src="'+esc(p.avatar_url)+'" alt="">':'<div class="life-profile-large-avatar life-profile-avatar-fallback">'+esc(String(name).slice(0,1))+'</div>';
      const joined=p.created_at?new Date(p.created_at).toLocaleDateString(locale()==='fa'?'fa-IR':locale()==='ar'?'ar':'en-GB'):'—';
      const visibility=p.public_profile===true?t('publicProfile'):t('privateProfile');
      root.innerHTML='<section class="life-profile-hero">'+avatar+'<div class="life-profile-name-row"><h2>'+esc(name)+'</h2>'+(premium?'<span class="life-premium-tag"><i class="fa-solid fa-crown"></i> Premium</span>':'')+'</div><p class="life-profile-handle" dir="ltr">@'+esc(username||'limo-user')+'</p><p class="life-profile-bio-text">'+esc(p.bio||t('profileHint'))+'</p><div class="life-profile-actions"><button type="button" class="life-profile-action primary" data-life-profile-action="edit"><i class="fa-solid fa-pen"></i>'+t('editProfile')+'</button><button type="button" class="life-profile-action" data-life-profile-action="avatar"><i class="fa-solid fa-camera"></i>'+t('editAvatar')+'</button></div></section>'+
       '<section class="life-profile-info"><div class="life-profile-info-row"><span>'+t('id')+'</span><b dir="ltr">'+esc(id||'—')+'</b></div><div class="life-profile-info-row"><span>'+t('privacyStatus')+'</span><b>'+visibility+'</b></div><div class="life-profile-info-row"><span>'+t('accountStatus')+'</span><b>'+(premium?'Premium':'Free')+'</b></div><div class="life-profile-info-row"><span>'+t('registeredAt')+'</span><b>'+esc(joined)+'</b></div></section>'+
       '<section class="life-profile-qr-card"><div class="life-profile-qr-copy"><b>'+t('identity')+'</b><p>'+t('qrHint')+'</p><small id="life-profile-qr-status">'+t('loading')+'</small></div><div class="life-profile-qr-frame"><canvas id="life-profile-qr" width="128" height="128"></canvas></div><button type="button" class="life-profile-copy-id" data-life-profile-action="copy-id"><i class="fa-regular fa-copy"></i>'+t('copy')+'</button></section>';
      window.__limoLifeDashProfile=p;
      void renderMiniQr(p,'life-profile-qr','life-profile-qr-status');
    }catch(error){if(root.isConnected)root.innerHTML='<p class="life-profile-error">'+esc(t('error'))+' · '+esc(error?.message||String(error))+'</p>';}
  }
  function route(key){
    if(key==='home')render();
    else if(key==='rooms')rooms();
    else if(key==='achievements'){original.renderAchievements();dock('achievements');}
    else if(key==='profile')profilePage();
  }
  function openOriginal(key){
    if(key==='moments')original.renderMoments();
    else if(key==='map')original.renderMap();
    else if(key==='profile')profilePage();
    else if(key==='achievements')original.renderAchievements();
    dock(key==='profile'?'profile':key==='achievements'?'achievements':'home');
  }
  const body=$('submenu-body');
  if(body&&!body.dataset.lifeDashboardBound){
    body.dataset.lifeDashboardBound='1';
    body.addEventListener('click',e=>{
      const routeButton=e.target.closest('[data-life-route]');
      if(routeButton){route(routeButton.dataset.lifeRoute);return;}
      const profileAction=e.target.closest('[data-life-profile-action]');
      if(profileAction){
        const action=profileAction.dataset.lifeProfileAction;
        if(action==='edit')window.openSubMenu?.('account');
        else if(action==='avatar')window.openProfileAvatarPicker?.();
        else if(action==='copy-id'){
          const id=window.__limoLifeDashProfile?.public_id||window.__limoLifeDashProfile?.username||'';
          if(!id){core.showToast?.(t('error'));return;}
          if(navigator.clipboard?.writeText){navigator.clipboard.writeText(String(id)).then(()=>core.showToast?.(t('saved'))).catch(()=>core.showToast?.(String(id)));}
          else core.showToast?.(String(id));
        }
        return;
      }
      const action=e.target.closest('[data-life-dash]');if(!action)return;
      const key=action.dataset.lifeDash;
      if(key==='close')closeLife();
      else if(key==='settings')settings();
      else if(['map','moments','profile','achievements'].includes(key))openOriginal(key);
      else if(key==='world')window.LimoV2?.renderWorld?.();
      else if(key==='space')window.LimoV2?.renderSpace?.();
      else if(key==='privacy')window.openSubMenu?.('privacy');
    });
  }
  window.renderSubMenu=key=>{
    if(key==='life'){render();return;}
    $('submenu')?.classList.remove('limo-life-active');
    if(baseRender)return baseRender(key);
  };
  window.LimoLife=Object.assign(original,{render,renderPulse:original.renderPulse,renderMoments:original.renderMoments,renderMap:original.renderMap,renderAchievements:original.renderAchievements,renderIdentity:profilePage,metrics:original.metrics});
  window.LimoLifeDashboard={render,rooms,settings,activityData};
  console.info('Limo Life 2.22.2 dashboard ready');
})();