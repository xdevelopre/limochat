/* Limo Chat 2.15 — organized mobile UI layer */
(() => {
  'use strict';
  if (window.LimoV215) return;

  const $ = id => document.getElementById(id);
  const toast = message => (window.showToast || window.LimoCore?.showToast || console.log)(message);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const styles = `
    .limo-theme-preview{display:flex;align-items:center;gap:8px;width:100%;margin-top:10px;padding:8px;border-radius:13px;background:var(--bg);border:1px solid var(--border)}
    .limo-theme-phone{width:100%;max-width:210px;height:76px;margin-inline-start:auto;border-radius:12px;padding:6px;display:flex;flex-direction:column;gap:5px;border:1px solid #0002;overflow:hidden}
    .limo-theme-phone-top{height:13px;border-radius:6px;opacity:.9}
    .limo-theme-bubble{height:13px;width:68%;border-radius:8px;opacity:.95}
    .limo-theme-bubble.out{align-self:flex-end;width:55%}
    .limo-theme-caption{font-size:10px;color:var(--muted);white-space:nowrap}
    .l14-theme{display:flex!important;flex-wrap:wrap;align-items:center;min-height:110px}
    .l14-theme .limo-theme-preview{order:3;flex-basis:100%}
    .limo-theme-preview[data-theme="aero"] .limo-theme-phone{background:#e9f2df}
    .limo-theme-preview[data-theme="aero"] .limo-theme-phone-top{background:#91d832}
    .limo-theme-preview[data-theme="aero"] .limo-theme-bubble{background:#fff}
    .limo-theme-preview[data-theme="aero"] .limo-theme-bubble.out{background:#d9f3bd}
    .limo-theme-preview[data-theme="light"] .limo-theme-phone{background:#f4f6f3}
    .limo-theme-preview[data-theme="light"] .limo-theme-phone-top{background:#58ae24}
    .limo-theme-preview[data-theme="light"] .limo-theme-bubble{background:#fff}
    .limo-theme-preview[data-theme="light"] .limo-theme-bubble.out{background:#def4d1}
    .limo-theme-preview[data-theme="dark"] .limo-theme-phone{background:#101710}
    .limo-theme-preview[data-theme="dark"] .limo-theme-phone-top{background:#a5e65c}
    .limo-theme-preview[data-theme="dark"] .limo-theme-bubble{background:#253126}
    .limo-theme-preview[data-theme="dark"] .limo-theme-bubble.out{background:#34552b}
    .limo-theme-preview[data-theme="carbon"] .limo-theme-phone{background:#090c10}
    .limo-theme-preview[data-theme="carbon"] .limo-theme-phone-top{background:#c6f36a}
    .limo-theme-preview[data-theme="carbon"] .limo-theme-bubble{background:#1b222a}
    .limo-theme-preview[data-theme="carbon"] .limo-theme-bubble.out{background:#293b22}
    .limo-theme-preview[data-theme="neon"] .limo-theme-phone{background:#10120a}
    .limo-theme-preview[data-theme="neon"] .limo-theme-phone-top{background:#c6ff00}
    .limo-theme-preview[data-theme="neon"] .limo-theme-bubble{background:#262b17}
    .limo-theme-preview[data-theme="neon"] .limo-theme-bubble.out{background:#3a4d0b}
    .limo-apps-grouped{display:block!important}.limo-app-group{margin:0 0 18px}
    .limo-app-group-title{font-size:13px;font-weight:900;margin:15px 3px 9px;display:flex;align-items:center;gap:8px}
    .limo-app-group-title small{font-size:10px;color:var(--muted);font-weight:500}
    .limo-app-group .apps-catalog,.limo-app-group .l14-grid{display:grid;gap:9px}
    .limo-contact-import-note{font-size:11px;line-height:1.9;color:var(--muted);margin:8px 0}
    .limo-contact-import-list{max-height:42vh;overflow:auto;display:grid;gap:7px;margin:12px 0}
    .limo-contact-import-item{padding:10px;border:1px solid var(--border);border-radius:12px;background:var(--bg);display:flex;justify-content:space-between;gap:10px;font-size:12px}
    .limo-contact-import-item small{display:block;color:var(--muted);direction:ltr}
    .limo-nav-contact{position:relative}
    @media(max-width:390px){.nav-item{min-width:0!important;padding:5px 8px!important;font-size:10px!important}.nav-item i{font-size:18px!important}}
  `;
  const style = document.createElement('style'); style.id='limo-v215-ui-style'; style.textContent=styles+"\n    /* Reference-style settings page */\n    #screen-settings{min-height:0}\n    #screen-settings>.topbar{min-height:52px;padding-inline:16px;background:transparent;border:0}\n    #screen-settings .topbar .top-title{font-size:18px;font-weight:800}\n    #screen-settings .settings-scroll{padding:8px 12px calc(118px + env(safe-area-inset-bottom));overflow-y:auto;overscroll-behavior:contain}\n    #screen-settings .settings-profile-hero{display:flex;flex-direction:column;align-items:center;text-align:center;padding:8px 12px 24px;gap:6px}\n    #screen-settings .settings-profile-photo{width:142px;height:142px;position:relative;margin:0 auto 2px}\n    #screen-settings .settings-profile-photo .avatar{width:100%;height:100%;border-radius:50%;font-size:42px;overflow:hidden}\n    #screen-settings .settings-profile-photo .avatar img{width:100%;height:100%;object-fit:cover;border-radius:50%}\n    #screen-settings .settings-camera{position:absolute;right:-2px;bottom:-2px;width:48px;height:48px;border-radius:50%;border:4px solid var(--bg);background:#168bd5;color:#fff;display:grid;place-items:center;font-size:20px}\n    #screen-settings .settings-profile-hero strong{font-size:28px;line-height:1.3}\n    #screen-settings .settings-profile-hero small{font-size:16px;color:var(--muted);direction:ltr}\n    #screen-settings .settings-list-card{background:var(--panel);border:1px solid var(--border);border-radius:27px;padding:4px 10px 12px;box-shadow:var(--shadow);overflow:hidden}\n    #screen-settings .settings-list-card .settings-group{display:contents}\n    #screen-settings .settings-list-card .section-label{display:none}\n    #screen-settings .settings-list-card .setting-row{display:flex;flex-direction:row;align-items:center;gap:13px;min-height:91px;margin:0;padding:13px 8px;border:0;border-bottom:1px solid color-mix(in srgb,var(--border) 60%,transparent);border-radius:0;background:transparent;text-align:right}\n    #screen-settings .settings-list-card .setting-row:last-child{border-bottom:0}\n    #screen-settings .settings-list-card .setting-row>i:first-child{order:0;flex:0 0 48px;width:48px;height:48px;border-radius:15px;display:grid;place-items:center;background:var(--row-tone,#258acb);color:white!important;font-size:21px;box-shadow:0 3px 8px #0002}\n    #screen-settings .settings-list-card .setting-row>span{order:1;flex:1;min-width:0;font-size:16px;font-weight:600;line-height:1.6}\n    #screen-settings .settings-list-card .setting-row>span b{display:block;color:var(--text);font-size:17px;font-weight:700}\n    #screen-settings .settings-list-card .setting-row>span small{display:block;color:var(--muted);font-size:13px;font-weight:400;line-height:1.8;margin-top:2px}\n    #screen-settings .settings-list-card .setting-row>.fa-chevron-left{display:none}\n    #screen-settings .settings-list-card .setting-row:active{background:var(--primary-soft);transform:none}\n    #screen-settings .settings-logout{margin:14px 0 0;min-height:70px;width:100%;border-radius:16px;background:var(--panel)}\n    #screen-settings .settings-top-actions{display:flex;gap:8px;align-items:center}\n    #screen-settings .settings-top-actions button{width:38px;height:38px;border:0;border-radius:12px;background:transparent;color:var(--text);font-size:18px}\n    #screen-settings .settings-search{display:none;margin:0 0 10px}\n    #screen-settings .settings-search.open{display:block}\n    #screen-settings .settings-search input{width:100%;padding:12px 14px;border:1px solid var(--border);border-radius:14px;background:var(--panel);color:var(--text);font:inherit}\n    #screen-settings .settings-list-card .setting-row[hidden]{display:none!important}\n    #screen-settings .tiny-note{text-align:center;padding-bottom:8px}\n    .bottom-nav{min-height:82px;padding:8px 10px calc(9px + env(safe-area-inset-bottom));border-radius:28px 28px 0 0;box-shadow:0 -8px 28px #0002}\n    .bottom-nav .nav-item{min-width:0;flex:1;padding:7px 2px;gap:4px;font-size:11px}\n    .bottom-nav .nav-item i{font-size:21px}\n    @media(min-width:600px){#screen-settings .settings-scroll{max-width:560px;width:100%;align-self:center}}\n"; document.head.append(style);

  function decorateThemePreviews() {
    document.querySelectorAll('#submenu-body .l14-theme').forEach(button => {
      if (button.querySelector('.limo-theme-preview')) return;
      const match = (button.getAttribute('onclick') || '').match(/setTheme\('([^']+)'\)/);
      const theme = match ? match[1] : 'aero';
      const preview = document.createElement('div');
      preview.className='limo-theme-preview'; preview.dataset.theme=theme;
      preview.innerHTML='<div class="limo-theme-phone"><div class="limo-theme-phone-top"></div><div class="limo-theme-bubble"></div><div class="limo-theme-bubble out"></div><div class="limo-theme-bubble" style="width:42%"></div></div><span class="limo-theme-caption">پیش‌نمایش گفتگو</span>';
      button.append(preview);
    });
  }

  const appGroups = [
    {id:'comms',label:'ارتباطات و جامعه',hint:'گفتگو، مخاطبین و اجتماع',test:/مخاطب|contact|world|امن|secure|اتاق|public|گروه|space/i},
    {id:'fun',label:'سرگرمی',hint:'بازی و موسیقی',test:/بازی|game|موسیقی|music/i},
    {id:'market',label:'بازار و رویدادها',hint:'فروشگاه، خبر و پوستر',test:/بازار|market|خبر|news|پوستر|poster|فروشگاه/i},
    {id:'tools',label:'ابزارها و جستجو',hint:'جستجو و ابزارهای کاربردی',test:/جستجو|search|مرکز برنامه|app center|diagnostic|عیب|mini|هوشمند|ai/i},
    {id:'personal',label:'شخصی‌سازی و حساب',hint:'ظاهر و تنظیمات حساب',test:/پوسته|shell|ظاهر|حساب|profile|تنظیمات/i}
  ];
  function groupApps(root, selector) {
    if (!root || root.dataset.limoGrouped==='1') return;
    const cards=[...root.querySelectorAll(selector)];
    if (!cards.length) return;
    const groups=new Map(appGroups.map(g=>[g.id,[]]));
    cards.forEach(card=>{
      const label=(card.innerText||'')+' '+(card.getAttribute('data-search')||'');
      const group=appGroups.find(g=>g.test.test(label))||appGroups[3];
      card.dataset.limoCategory=group.id;
      groups.get(group.id).push(card);
    });
    const frag=document.createDocumentFragment();
    appGroups.forEach(group=>{
      const items=groups.get(group.id); if(!items.length)return;
      const section=document.createElement('section');section.className='limo-app-group';section.dataset.group=group.id;
      const heading=document.createElement('div');heading.className='limo-app-group-title';
      heading.innerHTML='<span>'+esc(group.label)+'</span><small>'+esc(group.hint)+'</small>';section.append(heading);
      const grid=document.createElement('div');grid.className=root.id==='apps-catalog'?'apps-catalog':'l14-grid';
      items.forEach(item=>grid.append(item));section.append(grid);frag.append(section);
    });
    root.replaceChildren(frag);root.classList.add('limo-apps-grouped');root.dataset.limoGrouped='1';
  }
  function applyAppFilters() {
    const query=($('apps-search')?.value||'').trim().toLocaleLowerCase();
    const active=document.querySelector('[data-app-filter].active')?.dataset.appFilter||'all';
    document.querySelectorAll('#apps-catalog [data-limo-category]').forEach(card=>{
      const group=card.dataset.limoCategory;
      const matchCategory=active==='all'||active===group;
      const matchText=!query||((card.innerText||'')+' '+(card.dataset.search||'')).toLocaleLowerCase().includes(query);
      card.hidden=!(matchCategory&&matchText);
    });
    document.querySelectorAll('#apps-catalog .limo-app-group').forEach(section=>{
      section.hidden=!section.querySelector('[data-limo-category]:not([hidden])');
    });
    if($('apps-empty')) $('apps-empty').hidden=!!document.querySelector('#apps-catalog [data-limo-category]:not([hidden])');
  }
  function setupAppCatalog() {
    const tabs=document.querySelector('#screen-apps .apps-categories');
    if(tabs){
      const labels=[['all','همه'],['comms','ارتباطات'],['fun','سرگرمی'],['market','بازار و خبر'],['tools','ابزارها'],['personal','شخصی‌سازی']];
      tabs.innerHTML=labels.map(([id,label],i)=>'<button type="button" data-app-filter="'+id+'" class="'+(i===0?'active':'')+'" onclick="setLimoAppCategory(\''+id+'\',this)">'+label+'</button>').join('');
    }
    const root=$('apps-catalog');
    if(root && root.dataset.limoGrouped!=='1') groupApps(root,'.app-store-card');
    applyAppFilters();
  }
  window.setLimoAppCategory=(category,button)=>{
    document.querySelectorAll('[data-app-filter]').forEach(x=>x.classList.toggle('active',x===button||(!button&&x.dataset.appFilter===category)));
    applyAppFilters();
  };
  window.filterLimoApps=()=>applyAppFilters();

  function phoneContactModal(records) {
    const overlay=document.createElement('div');overlay.className='modal-overlay';overlay.id='limo-phone-contacts-modal';
    const card=document.createElement('div');card.className='modal-card';card.setAttribute('role','dialog');card.setAttribute('aria-modal','true');
    const heading=document.createElement('div');heading.className='modal-head';heading.innerHTML='<div><b>مخاطبین انتخاب‌شده</b><small>فقط موارد انتخاب‌شده ذخیره می‌شوند</small></div><button class="icon-btn" type="button" aria-label="بستن">×</button>';
    const note=document.createElement('p');note.className='limo-contact-import-note';note.textContent='مخاطبین پس از تأیید شما در دفترچه خصوصی لیمو ذخیره می‌شوند. برای شروع گفتگو، مخاطب باید آیدی لیمو داشته باشد یا بعداً از طریق شماره/آیدی پیدا شود.';
    const list=document.createElement('div');list.className='limo-contact-import-list';
    records.forEach((item,index)=>{
      const row=document.createElement('label');row.className='limo-contact-import-item';
      const left=document.createElement('span');const name=document.createElement('b');name.textContent=item.name||'بدون نام';const phone=document.createElement('small');phone.textContent=(item.tel||[]).join('، ');
      left.append(name,phone);const check=document.createElement('input');check.type='checkbox';check.checked=true;check.dataset.index=String(index);row.append(left,check);list.append(row);
    });
    const actions=document.createElement('div');actions.className='l14-row';
    const save=document.createElement('button');save.className='l14-btn';save.textContent='ذخیره انتخاب‌شده‌ها';
    const cancel=document.createElement('button');cancel.className='l14-btn secondary';cancel.textContent='انصراف';
    actions.append(save,cancel);card.append(heading,note,list,actions);overlay.append(card);document.body.append(overlay);
    const close=()=>overlay.remove();heading.querySelector('button').onclick=close;cancel.onclick=close;
    overlay.addEventListener('click',event=>{if(event.target===overlay)close();});
    save.onclick=async()=>{
      const user=window.LimoCore?.getUser?.();const owner=user?.uid||user?.id;
      const db=window.LimoCore?.supabase;
      if(!owner||!db)return toast('ابتدا وارد حساب لیمو شوید.');
      const selected=[...list.querySelectorAll('input:checked')].map(input=>records[Number(input.dataset.index)]).filter(Boolean);
      if(!selected.length)return toast('حداقل یک مخاطب را انتخاب کنید.');
      save.disabled=true;save.textContent='در حال ذخیره…';
      try{
        const phones=[...new Set(selected.flatMap(c=>c.tel||[]).map(x=>String(x).trim()).filter(Boolean))];
        let existing=[];
        if(phones.length){const found=await db.from('limo_contacts').select('phone').eq('owner_id',owner).in('phone',phones);if(found.error)throw found.error;existing=(found.data||[]).map(x=>x.phone);}
        const rows=selected.filter(c=>!(c.tel||[]).some(p=>existing.includes(String(p).trim()))).map(c=>({owner_id:owner,display_name:String(c.name||'مخاطب بدون نام').slice(0,100),phone:String((c.tel||[])[0]||'').slice(0,40)||null,notes:'واردشده از مخاطبین دستگاه'}));
        if(rows.length){const result=await db.from('limo_contacts').insert(rows);if(result.error)throw result.error;}
        close();toast(rows.length+' مخاطب ذخیره شد'+(selected.length-rows.length?'؛ موارد تکراری رد شدند.':''));
        if(window.LimoV214?.renderContacts && $('submenu')?.classList.contains('active')) window.LimoV214.renderContacts();
      }catch(error){save.disabled=false;save.textContent='ذخیره انتخاب‌شده‌ها';toast('ذخیره مخاطبین ناموفق بود: '+(error.message||error));}
    };
  }
  function parseVCard(text) {
    const unfolded=String(text).replace(/\r?\n[ \t]/g,'');
    return unfolded.split(/BEGIN:VCARD/i).slice(1).map(block=>{
      const lines=block.split(/\r?\n/);let name='',tel=[];
      lines.forEach(line=>{
        if(/^FN(?:;[^:]*)?:(.*)$/i.test(line))name=line.replace(/^FN(?:;[^:]*)?:/i,'').replace(/\\,/g,',').trim();
        if(/^TEL(?:;[^:]*)?:(.*)$/i.test(line))tel.push(line.replace(/^TEL(?:;[^:]*)?:/i,'').trim());
      });
      return {name,tel};
    }).filter(x=>x.name||x.tel.length);
  }
  async function importPhoneContacts() {
    if(!window.LimoCore?.getUser?.())return toast('برای واردکردن مخاطبین ابتدا وارد شوید.');
    if(navigator.contacts?.select){
      try{
        const selected=await navigator.contacts.select(['name','tel'],{multiple:true});
        const records=selected.map(c=>({name:Array.isArray(c.name)?c.name[0]:'',tel:Array.isArray(c.tel)?c.tel:[]})).filter(c=>c.name||c.tel.length);
        if(!records.length)return toast('مخاطبی انتخاب نشد.');
        phoneContactModal(records);
      }catch(error){if(error.name!=='AbortError')toast('دسترسی به مخاطبین انجام نشد: '+(error.message||error));}
      return;
    }
    let input=$('limo-vcf-import');
    if(!input){input=document.createElement('input');input.type='file';input.id='limo-vcf-import';input.accept='.vcf,text/vcard';input.hidden=true;document.body.append(input);input.addEventListener('change',async()=>{const file=input.files?.[0];if(!file)return;try{const records=parseVCard(await file.text());if(!records.length)return toast('مخاطبی در فایل VCF پیدا نشد.');phoneContactModal(records);}catch(error){toast('خواندن فایل مخاطبین ناموفق بود: '+error.message);}finally{input.value='';}});}
    input.click();
    toast('در این مرورگر اسکن مستقیم پشتیبانی نمی‌شود؛ فایل VCF مخاطبین را انتخاب کنید.');
  }

  function addContactImportToCreateMenu() {
    const menu=$('create-menu-overlay')?.querySelector('.create-launcher');
    if(!menu||menu.querySelector('#create-menu-phone-import'))return;
    const option=document.createElement('button');option.type='button';option.className='create-option';option.id='create-menu-phone-import';
    option.innerHTML='<span class="create-option-icon tone-blue"><i class="fa-solid fa-address-book"></i></span><span><b>واردکردن مخاطبین گوشی</b><small>انتخاب مخاطبین دستگاه و ذخیره در دفترچه لیمو</small></span><i class="fa-solid fa-chevron-left"></i>';
    option.addEventListener('click',()=>{$('create-menu-overlay')?.remove();importPhoneContacts();});
    menu.insertBefore(option,menu.querySelector('#create-menu-contacts'));
  }
  const baseCreate=window.openCreateMenu;
  if(typeof baseCreate==='function')window.openCreateMenu=()=>{baseCreate();addContactImportToCreateMenu();};
  window.LimoV215={importPhoneContacts};

  const baseActions=window.openChatActions;
  if(typeof baseActions==='function')window.openChatActions=()=>{
    baseActions();
    const items=$('action-items');if(!items||items.querySelector('[data-limo-secure-action]'))return;
    const add=(icon,label,callback,marker)=>{
      const row=document.createElement('button');row.type='button';row.className='action-row';row.innerHTML='<i class="fa-solid '+icon+'"></i><span>'+label+'</span>';if(marker)row.dataset[marker]='1';
      row.addEventListener('click',()=>{window.closeActionMenu?.();callback();});items.append(row);
    };
    add('fa-lock','شروع چت ایمن (تجریبی)',async()=>{
      const chat=window.LimoCore?.getChat?.(),me=window.LimoCore?.getUser?.();
      const peer=(chat?.participants||[]).find(id=>id!==(me?.uid||me?.id));
      await window.openSubMenu?.('secure');
      if(peer){const field=$('l14-sec-peer');if(field)field.value=peer;}
    },'limoSecureAction');
    add('fa-magnifying-glass','جستجو در پیام‌ها',()=>window.openSubMenu?.('search'));
  };

  function buildMainNavigation() {
    const nav=$('bottom-nav');if(!nav||nav.dataset.limo215==='1')return;
    nav.dataset.limo215='1';
    nav.innerHTML=`
      <button class="nav-item active" type="button" onclick="switchTab('main',this)"><i class="fa-solid fa-comments"></i><span>چت‌ها</span></button>
      <button class="nav-item" type="button" onclick="switchTab('calls',this)"><i class="fa-solid fa-phone"></i><span>تماس‌ها</span></button>
      <button class="nav-item" type="button" onclick="switchTab('apps',this)"><i class="fa-solid fa-table-cells-large"></i><span>برنامه‌ها</span></button>
      <button class="nav-item" type="button" onclick="switchTab('settings',this)"><i class="fa-solid fa-gear"></i><span>تنظیمات</span></button>
      <button class="nav-item" type="button" onclick="switchTab('profile',this)"><i class="fa-solid fa-user"></i><span>پروفایل</span></button>`;
  }


  function rebuildSettingsLikeReference() {
    const screen=$('screen-settings'), scroll=screen?.querySelector('.settings-scroll');
    if(!scroll||scroll.dataset.referenceLayout==='1')return;
    const profile=scroll.querySelector('.profile-card');
    const groups=[...scroll.querySelectorAll('.settings-group')];
    const rows=groups.flatMap(group=>[...group.querySelectorAll('.setting-row')]);
    const loose=[...scroll.querySelectorAll(':scope > .setting-row')];
    const allRows=[...rows,...loose].filter((row,index,list)=>list.indexOf(row)===index);
    if(!profile||!allRows.length)return;
    const hero=document.createElement('div');hero.className='settings-profile-hero';
    const photo=document.createElement('button');photo.type='button';photo.className='settings-profile-photo';photo.setAttribute('aria-label','تغییر تصویر پروفایل');
    const avatar=profile.querySelector('#settings-avatar');
    if(avatar){avatar.classList.add('settings-avatar-large');photo.append(avatar);}
    const camera=document.createElement('span');camera.className='settings-camera';camera.innerHTML='<i class="fa-solid fa-camera"></i>';photo.append(camera);
    photo.addEventListener('click',()=>window.openProfileAvatarPicker?.());
    const name=profile.querySelector('#settings-name'),username=profile.querySelector('#settings-username');
    const nameNode=document.createElement('strong');nameNode.id='settings-hero-name';nameNode.textContent=name?.textContent||'Limo Chat';
    const userNode=document.createElement('small');userNode.id='settings-hero-username';userNode.textContent=username?.textContent||'';
    hero.append(photo,nameNode,userNode);
    const searchWrap=document.createElement('div');searchWrap.className='settings-search';searchWrap.innerHTML='<input type="search" placeholder="جستجو در تنظیمات…" aria-label="جستجو در تنظیمات">';
    const card=document.createElement('div');card.className='settings-list-card';
    allRows.forEach(row=>card.append(row));
    const logout=scroll.querySelector('.settings-logout');
    const note=scroll.querySelector('.tiny-note');
    scroll.replaceChildren(hero,searchWrap,card,...(logout?[logout]:[]),...(note?[note]:[]));
    const search=searchWrap.querySelector('input');
    search.addEventListener('input',()=>{
      const q=search.value.trim().toLocaleLowerCase();
      card.querySelectorAll('.setting-row').forEach(row=>row.hidden=!!q&&!row.innerText.toLocaleLowerCase().includes(q));
    });
    scroll.dataset.referenceLayout='1';
    const topbar=screen.querySelector('.topbar');
    if(topbar&&!topbar.querySelector('.settings-top-actions')){
      const actions=document.createElement('div');actions.className='settings-top-actions';
      const qr=document.createElement('button');qr.type='button';qr.title='شناسه و نمایه';qr.innerHTML='<i class="fa-solid fa-qrcode"></i>';qr.onclick=()=>window.openSubMenu?.('limoid');
      const find=document.createElement('button');find.type='button';find.title='جستجو در تنظیمات';find.innerHTML='<i class="fa-solid fa-magnifying-glass"></i>';find.onclick=()=>{searchWrap.classList.toggle('open');if(searchWrap.classList.contains('open'))search.focus();};
      const more=document.createElement('button');more.type='button';more.title='گزینه‌های بیشتر';more.innerHTML='<i class="fa-solid fa-ellipsis-vertical"></i>';more.onclick=()=>window.openSubMenu?.('about');
      actions.append(qr,find,more);topbar.append(actions);
    }
    const originalName=name?.textContent,originalUser=username?.textContent;
    const observer=new MutationObserver(()=>{
      if(nameNode.textContent!==name?.textContent)nameNode.textContent=name?.textContent||originalName||'Limo Chat';
      if(userNode.textContent!==username?.textContent)userNode.textContent=username?.textContent||originalUser||'';
    });
    if(name)observer.observe(name,{childList:true,subtree:true,characterData:true});
    if(username)observer.observe(username,{childList:true,subtree:true,characterData:true});
  }
  function addHeaderContactPlus() {
    const actions=document.querySelector('#screen-main .top-actions');
    if(!actions||actions.querySelector('#limo-phone-plus'))return;
    const plus=document.createElement('button');plus.type='button';plus.id='limo-phone-plus';plus.className='icon-btn';plus.title='واردکردن مخاطبین گوشی';plus.setAttribute('aria-label','واردکردن مخاطبین گوشی');plus.innerHTML='<i class="fa-solid fa-plus"></i>';
    plus.addEventListener('click',importPhoneContacts);
    actions.insertBefore(plus,actions.firstChild);
  }

  function decorateAppCenter() {
    const grid=document.querySelector('#submenu-body .l14-grid');
    if(grid)groupApps(grid,'.l14-tile');
  }
  const baseRenderShell=window.LimoV214?.renderShell;
  if(typeof baseRenderShell==='function')window.LimoV214.renderShell=(...args)=>{baseRenderShell(...args);decorateThemePreviews();};
  const baseSetTheme=window.LimoV214?.setTheme;
  if(typeof baseSetTheme==='function')window.LimoV214.setTheme=async(...args)=>{await baseSetTheme(...args);decorateThemePreviews();};
  const baseRenderAppCenter=window.LimoV214?.renderAppCenter;
  if(typeof baseRenderAppCenter==='function')window.LimoV214.renderAppCenter=(...args)=>{baseRenderAppCenter(...args);decorateAppCenter();};

  function init() {
    buildMainNavigation();addHeaderContactPlus();setupAppCatalog();rebuildSettingsLikeReference();
    const shell=$('submenu-body');
    if(shell&&$('submenu')?.classList.contains('active'))decorateThemePreviews();
    const oldRender=window.renderSubMenu;
    if(typeof oldRender==='function'&&!oldRender.__limo215){
      const wrapped=function(key){const result=oldRender.apply(this,arguments);if(key==='shell')setTimeout(decorateThemePreviews,0);if(key==='appcenter')setTimeout(decorateAppCenter,0);return result;};
      wrapped.__limo215=true;window.renderSubMenu=wrapped;
    }
    if(typeof MutationObserver!=='undefined'){
      const observer=new MutationObserver(()=>{
        if($('submenu')?.classList.contains('active')){if($('submenu-title')?.textContent.includes('Shell'))decorateThemePreviews();if($('submenu-title')?.textContent.includes('App Center'))decorateAppCenter();}
      });
      if($('submenu-body'))observer.observe($('submenu-body'),{childList:true,subtree:true});
      const settings=$('screen-settings');if(settings)observer.observe(settings,{childList:true,subtree:true});
    }
  }

  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
  window.addEventListener('load',()=>{buildMainNavigation();addHeaderContactPlus();setupAppCatalog();rebuildSettingsLikeReference();});
})();