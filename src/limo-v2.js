/* Limo Chat 2.02 feature module.
 * This file runs in the browser and uses only the authenticated Supabase client.
 * No service-role keys, private server secrets, eval(), or external AI API calls.
 */
(() => {
  'use strict';
  const core = window.LimoCore;
  if (!core?.supabase) throw new Error('LimoCore bridge is unavailable');
  const db = core.supabase;
  const $ = (id) => document.getElementById(id);
  const esc = (value='') => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const toast = (message) => core.showToast?.(message);
  const user = () => core.getUser?.();
  const chat = () => core.getChat?.() || {};
  const prefs = () => core.getPrefs?.() || {};
  const baseRender = window.renderSubMenu;
  let activeRoom = null;
  let roomChannel = null;
  let spaceChannel = null;
  let activeSpace = null;
  let spaceListEpoch = 0;
  let activeRoomRole = 'member';
  let roomRecorder = null;
  let roomRecordingStream = null;
  let mainRecorder = null;
  let mainVoiceStarting = false;
  let mainRecordingStream = null;
  let mainRecordingStartedAt = 0;
  let roomMessageCache = [];
  let roomMessageCursor = null;
  let roomMessageHasMore = false;
  let roomLoadingOlder = false;
  let roomPollRefreshTimer = null;
  let roomExpiryHoldTimer = null;
  let roomExpiryHoldOpened = false;
  let skipRoomExpiryClick = false;
  let premiumStatusCache = null;
  const roomExpiryOptions = [{value:0,label:'ماندگار',icon:'fa-infinity'},{value:5,label:'۵ ثانیه',icon:'fa-hourglass-start'},{value:10,label:'۱۰ ثانیه',icon:'fa-hourglass-start'},{value:30,label:'۳۰ ثانیه',icon:'fa-clock'},{value:60,label:'۱ دقیقه',icon:'fa-clock'},{value:300,label:'۵ دقیقه',icon:'fa-clock'},{value:3600,label:'۱ ساعت',icon:'fa-clock'},{value:86400,label:'۱ روز',icon:'fa-calendar-day'},{value:604800,label:'۷ روز',icon:'fa-calendar-week'},{value:2592000,label:'۳۰ روز',icon:'fa-calendar-check'}];
  const publicProfileCache = new Map();
  const offlineKey = () => `limo_v2_outbox_${user()?.uid || 'guest'}`;

  function signedMediaLifetimeSeconds(expiresAt) {
    if (!expiresAt) return 60;
    const remaining = Date.parse(expiresAt) - Date.now();
    if (!Number.isFinite(remaining) || remaining <= 2500) return 0;
    return Math.max(1, Math.min(60, Math.floor(remaining / 1000) - 2));
  }
  async function setSignedMediaSource(element, path, expiresAt) {
    const lifetime = signedMediaLifetimeSeconds(expiresAt);
    if (!lifetime) return;
    const {data,error} = await db.storage.from('chat-media').createSignedUrl(path,lifetime);
    if (!error && data?.signedUrl && (!expiresAt || Date.parse(expiresAt) > Date.now())) element.src=data.signedUrl;
  }

  function setBody(html) {
    const body = $('submenu-body');
    if (body) body.innerHTML = html;
  }
  function featureHeader(title) {
    $('submenu-title').textContent = title;
    $('submenu').classList.add('active');
  }
  function needAuth() {
    if (user()) return false;
    toast('برای استفاده از این بخش ابتدا وارد حساب شوید.');
    window.closeSubMenu?.();
    window.navigateTo?.('auth');
    return true;
  }
  async function isPremium(force = false) {
    if (!force && premiumStatusCache !== null) return premiumStatusCache;
    if (!user()?.uid) return false;
    const { data, error } = await db.from('profiles').select('is_premium,premium_expires_at').eq('id', user().uid).single();
    if (error) throw error;
    premiumStatusCache = !!data?.is_premium && (!data?.premium_expires_at || Date.parse(data.premium_expires_at) > Date.now());
    return premiumStatusCache;
  }
  async function requirePremium(featureName = 'این قابلیت') {
    try {
      if (await isPremium(true)) return true;
      toast(`${featureName} مخصوص کاربران Limo Premium است. از تنظیمات، اشتراک Premium را درخواست کن.`);
      return false;
    } catch (error) {
      console.error('Premium check:', error);
      toast('وضعیت اشتراک از سرور دریافت نشد؛ دوباره تلاش کن.');
      return false;
    }
  }
  async function openUser(uid) {
    if (!uid) return;
    if (uid === user()?.uid) { core.openSubMenu?.('account'); return; }
    // Always re-check with RLS. A cached profile must not survive a privacy change.
    const { data: profile, error } = await db.from('profiles')
      .select('id,username,display_name,avatar_url,bio,public_profile,public_id,is_premium,premium_expires_at')
      .eq('id', uid).maybeSingle();
    if (error || !profile) return toast('این پروفایل خصوصی است یا در دسترس نیست.');
    featureHeader('پروفایل عمومی');
    const body = $('submenu-body');
    if (!body) return;
    body.replaceChildren();
    const card = document.createElement('div'); card.className = 'limo-v2-card'; card.style.textAlign = 'center';
    const avatarWrap = document.createElement('div'); avatarWrap.style.cssText = 'display:flex;justify-content:center;margin:8px';
    const avatar = document.createElement('div'); avatar.className = 'avatar'; avatar.style.cssText = 'width:72px;height:72px;margin:auto;font-size:24px';
    if (profile.avatar_url && /^https:\/\//i.test(profile.avatar_url)) {
      const image = document.createElement('img'); image.src = profile.avatar_url; image.alt = ''; image.referrerPolicy = 'no-referrer'; avatar.append(image);
    } else {
      avatar.textContent = (profile.display_name || profile.username || 'ل').slice(0,1);
    }
    avatarWrap.append(avatar);
    const name = document.createElement('h2'); name.textContent = profile.display_name || profile.username || 'کاربر لیمو';
    const {data:official}=await db.from('limo_official_accounts').select('badge_label').eq('user_id',uid).maybeSingle();
    if(official?.badge_label){const tick=document.createElement('span');tick.className='official-check';tick.title=official.badge_label;tick.innerHTML='<i class="fa-solid fa-circle-check"></i>';name.append(tick);}
    const handle = document.createElement('p'); handle.className = 'limo-v2-muted'; handle.dir = 'ltr'; handle.textContent = '@' + (profile.username || 'user');
    const bio = document.createElement('p'); bio.textContent = profile.bio || 'بدون بیوگرافی';
    const details = document.createElement('div'); details.className='limo-v2-note'; details.style.textAlign='right';
    const publicId=document.createElement('div');publicId.textContent='شناسه لیمو: '+(profile.public_id||('limo_'+String(profile.id).replace(/-/g,'').slice(0,12)));
    const premium=document.createElement('div');const premiumActive=!!profile.is_premium&&(!profile.premium_expires_at||Date.parse(profile.premium_expires_at)>Date.now());premium.textContent=premiumActive?'اشتراک ویژه فعال':'حساب رایگان';details.append(publicId,premium);
    const action = document.createElement('button'); action.type = 'button'; action.className = 'limo-v2-btn'; action.style.width = '100%';
    const icon = document.createElement('i'); icon.className = 'fa-solid fa-message'; action.append(icon, document.createTextNode(' شروع گفتگوی خصوصی'));
    action.addEventListener('click', () => startPrivateChat(profile.id, profile.display_name || profile.username || 'کاربر', profile.avatar_url || ''));
    card.append(avatarWrap, name, handle, bio, details, action);
    const note = document.createElement('div'); note.className = 'limo-v2-note';
    note.textContent = 'فقط اطلاعات عمومی این کاربر نمایش داده می‌شود؛ اطلاعات خصوصی حساب در دسترس نیست.';
    body.append(card, note);const publicContent=document.createElement('div');publicContent.className='profile-public-content';body.append(publicContent);void renderPublicProfileContent(uid,publicContent);
  }
  async function startPrivateChat(uid,name,avatar){
    if (!uid) return;
    if (!navigator.onLine) return toast('برای ساخت گفتگوی خصوصی باید آنلاین باشی.');
    if (typeof window.startPrivateChat === 'function') return window.startPrivateChat(uid,name,avatar||null);
    return toast('امکان ساخت گفتگوی خصوصی در دسترس نیست.');
  }

  function timeLocal(value) {
    try { return new Date(value).toLocaleString(prefs().locale === 'en' ? 'en-US' : 'fa-IR', { dateStyle:'short', timeStyle:'short' }); }
    catch { return ''; }
  }
  function empty(text) { return `<div class="limo-v2-note">${esc(text)}</div>`; }
  function btn(label, action, cls='') { return `<button class="limo-v2-btn ${cls}" onclick="${action}">${label}</button>`; }

  // ------------------------- LIMO WORLD -------------------------
  function renderWorld() {
    featureHeader('جهان لیمو');
    setBody(`
      <section class="world-explorer">
        <div class="world-explorer-heading">
          <span class="world-explorer-mark"><i class="fa-solid fa-earth-americas"></i></span>
          <div><h3>گروه‌ها و کانال‌های عمومی</h3><p>فضای موردنظرت را پیدا کن یا بساز.</p></div>
        </div>
        <label class="world-search"><i class="fa-solid fa-magnifying-glass"></i><input id="world-query" type="search" placeholder="جستجوی نام یا موضوع..." oninput="LimoV2.filterWorld()"></label>
        <div class="world-explorer-actions">
          <button class="limo-v2-btn" onclick="LimoV2.openCreateRoom()"><i class="fa-solid fa-plus"></i> ساخت گروه یا کانال</button>
          <button class="world-refresh" type="button" aria-label="تازه‌سازی" title="تازه‌سازی" onclick="LimoV2.loadWorld()"><i class="fa-solid fa-rotate"></i></button>
        </div>
      </section>
      <section id="world-create" class="limo-v2-card world-create-card" hidden>
        <div class="world-create-heading"><h3>ساخت گروه یا کانال</h3><button type="button" class="world-close-create" aria-label="بستن" onclick="LimoV2.closeCreateRoom()"><i class="fa-solid fa-xmark"></i></button></div>
        <label class="world-field-label" for="world-name">نام</label>
        <input id="world-name" class="limo-v2-input" maxlength="60" placeholder="نام گروه یا کانال">
        <label class="world-field-label" for="world-kind">نوع</label>
        <select id="world-kind" class="limo-v2-select"><option value="chat">گروه گفتگو</option><option value="channel">کانال یک‌طرفه</option><option value="voice">اتاق صوتی (لابی متنی)</option></select>
        <details class="world-create-advanced">
          <summary>توضیحات و دسته‌بندی (اختیاری)</summary>
          <input id="world-topic" class="limo-v2-input" maxlength="240" placeholder="توضیح کوتاه">
          <select id="world-category" class="limo-v2-select"><option value="general">عمومی</option><option value="technology">فناوری</option><option value="education">آموزش</option><option value="games">بازی</option><option value="culture">فرهنگ و هنر</option><option value="science">علم</option><option value="support">پشتیبانی</option></select>
        </details>
        <div class="world-create-actions"><button class="limo-v2-btn" onclick="LimoV2.createRoom()">ایجاد</button><button class="limo-v2-btn secondary" onclick="LimoV2.closeCreateRoom()">انصراف</button></div>
      </section>
      <div id="world-list" class="world-room-list">${empty('در حال دریافت گروه‌ها و کانال‌ها...')}</div>
    `);
    loadWorld();
  }
  async function loadWorld() {
    const root = $('world-list');
    if (!root) return;
    root.innerHTML = empty('در حال بارگذاری...');
    try {
      const [{ data: rooms, error }, { data: memberships }] = await Promise.all([
        db.from('limo_public_rooms').select('id,name,topic,category,language,room_kind,is_verified,owner_id,created_at').eq('is_public', true).eq('is_archived', false).order('created_at',{ascending:false}).limit(100),
        db.from('limo_room_members').select('room_id').eq('user_id', user().uid)
      ]);
      if (error) throw error;
      const joined = new Set((memberships || []).map(x => x.room_id));
      root.innerHTML = '';
      if (!rooms?.length) { root.innerHTML = empty('هنوز اتاق عمومی ساخته نشده است. اولین اتاق را بساز.'); return; }
      rooms.forEach(room => {
        const el = document.createElement('article'); el.className = 'limo-v2-room world-room-row';
        const icon = document.createElement('span'); icon.className='world-room-icon '+(room.room_kind==='channel'?'is-channel':''); icon.innerHTML=room.room_kind==='channel'?'<i class="fa-solid fa-bullhorn"></i>':'<i class="fa-solid fa-users"></i>';
        const info = document.createElement('div'); info.className='info';
        const title = document.createElement('b'); title.textContent = room.name + (room.is_verified ? ' ✓' : '');
        const sub = document.createElement('small'); sub.textContent = room.topic || 'بدون توضیح';
        const type = document.createElement('span'); type.className='world-room-type'; type.textContent=room.room_kind==='channel'?'کانال':room.room_kind==='voice'?'اتاق صوتی':'گروه';
        info.append(title,sub,type);
        const action = document.createElement('button'); action.className='limo-v2-btn world-room-join'; action.textContent = joined.has(room.id) ? 'ورود' : 'عضویت';
        action.onclick = () => openRoom(room, joined.has(room.id));
        el.append(icon,info,action); root.append(el);
      });
      filterWorld();
    } catch (error) {
      console.error('Limo World:',error);
      root.innerHTML = empty(`دریافت اتاق‌ها ممکن نشد: ${error.message || 'خطای ارتباط'}. بررسی کن SQL نسخه ۲ اجرا شده باشد.`);
    }
  }
  function filterWorld() {
    const q = String($('world-query')?.value || '').trim().toLocaleLowerCase();
    document.querySelectorAll('#world-list .limo-v2-room').forEach(el => {
      el.hidden = q && !el.textContent.toLocaleLowerCase().includes(q);
    });
  }
  function openCreateRoom() { const x=$('world-create'); if(x) x.hidden=false; $('world-name')?.focus(); }
  function closeCreateRoom() { const x=$('world-create'); if(x) x.hidden=true; }
  async function createRoom() {
    if (needAuth()) return;
    const name=$('world-name')?.value.trim(), topic=$('world-topic')?.value.trim();
    const category=$('world-category')?.value || 'general', kind=$('world-kind')?.value || 'chat';
    if (!name || name.length<2) return toast('نام اتاق حداقل دو حرف باشد.');
    try {
      const {data,error}=await db.rpc('limo_create_public_room',{p_name:name,p_topic:topic||'',p_category:category,p_language:prefs().locale||'fa',p_kind:kind});
      if(error) throw error;
      toast('اتاق عمومی ساخته شد.');
      const {data:room}=await db.from('limo_public_rooms').select('*').eq('id',data).single();
      if(room) openRoom(room,true); else loadWorld();
    } catch(error) { console.error(error); toast(`ساخت اتاق ناموفق بود: ${error.message || ''}`); }
  }
  async function openRoom(room, alreadyJoined=false) {
    if (needAuth()) return;
    if (!alreadyJoined) {
      const {error}=await db.rpc('limo_join_public_room',{p_room_id:room.id});
      if(error) return toast(`عضویت ناموفق بود: ${error.message || ''}`);
    }
    const {data:membership,error:membershipError}=await db.from('limo_room_members').select('role').eq('room_id',room.id).eq('user_id',user().uid).maybeSingle();
    if(membershipError || !membership) return toast('عضویت اتاق تأیید نشد؛ دوباره تلاش کن.');
    activeRoomRole=membership.role||'member';
    activeRoom = room;
    roomMessageCache = []; roomMessageCursor = null; roomMessageHasMore = false; roomLoadingOlder = false;
    if(roomChannel) { await db.removeChannel(roomChannel).catch(()=>{}); roomChannel=null; }
    featureHeader(room.name);
    const mayPost=room.room_kind!=='channel'||['owner','moderator'].includes(activeRoomRole);
    setBody(`
      <section class="world-room-page">
        <header class="world-room-header">
          <button type="button" class="world-room-back" onclick="LimoV2.renderWorld()" aria-label="بازگشت"><i class="fa-solid fa-arrow-right"></i></button>
          <div class="world-room-heading"><b>${esc(room.name)}</b><small>${room.room_kind==='channel'?'کانال':room.room_kind==='voice'?'اتاق صوتی':'گروه'} · ${esc(room.topic||'گفتگوی عمومی')}</small></div>
          <button type="button" class="world-room-exit" onclick="LimoV2.leaveRoom()">خروج</button>
        </header>
        ${room.room_kind==='voice' ? '<div class="world-room-notice">این اتاق در حال حاضر به‌صورت لابی متنی فعالیت می‌کند.</div>' : ''}
        <div id="room-polls" class="world-room-polls"></div>
        <button id="room-load-older" class="world-room-load-more" style="display:none" onclick="LimoV2.loadOlderRoomMessages()">پیام‌های قدیمی‌تر</button>
        <div id="room-messages" class="world-room-messages"></div>
        ${mayPost ? `<section class="world-room-composer">
          <textarea id="room-text" class="world-room-input" maxlength="10000" rows="1" placeholder="${room.room_kind==='channel'?'پیام کانال را بنویسید…':'پیام گروه را بنویسید…'}"></textarea>
          <div class="room-expiry-popover world-room-expiry" id="room-expiry-popover" hidden><div class="expiry-popover-head"><div><b>ماندگاری پیام</b><br><small>برای تغییر، دکمه ارسال را نگه دار</small></div><button class="icon-btn" type="button" onclick="LimoV2.closeRoomExpiryMenu()" aria-label="بستن"><i class="fa-solid fa-xmark"></i></button></div><div class="expiry-options" id="room-expiry-options"></div></div>
          <select id="room-expiry" aria-label="عمر پیام" hidden><option value="0">ماندگار</option><option value="5">۵ ثانیه</option><option value="10">۱۰ ثانیه</option><option value="30">۳۰ ثانیه</option><option value="60">۱ دقیقه</option><option value="300">۵ دقیقه</option><option value="3600">۱ ساعت</option><option value="86400">۱ روز</option><option value="604800">۷ روز</option><option value="2592000">۳۰ روز</option></select>
          <div class="world-room-actions">
            <button class="limo-v2-btn room-send-button" id="room-send-button" onclick="LimoV2.handleRoomSendClick(event)" onpointerdown="LimoV2.beginRoomExpiryHold(event)" onpointerup="LimoV2.endRoomExpiryHold(event)" onpointercancel="LimoV2.cancelRoomExpiryHold()" onpointerleave="LimoV2.cancelRoomExpiryHold()" oncontextmenu="return false"><i class="fa-solid fa-paper-plane"></i> ارسال <small id="room-expiry-label">ماندگار</small></button>
            ${room.room_kind==='channel' ? '' : '<button type="button" class="world-room-voice" onclick="LimoV2.toggleRoomVoice()" aria-label="ارسال ویس"><i class="fa-solid fa-microphone"></i></button>'}
            <details class="world-room-more"><summary aria-label="امکانات بیشتر"><i class="fa-solid fa-plus"></i></summary><div class="world-room-more-menu"><button type="button" onclick="LimoV2.chooseRoomMedia('image')"><i class="fa-regular fa-image"></i> عکس · Premium</button><button type="button" onclick="LimoV2.chooseRoomMedia('video')"><i class="fa-solid fa-video"></i> فیلم · Premium</button><button type="button" onclick="LimoV2.createPoll()"><i class="fa-solid fa-square-poll-vertical"></i> نظرسنجی</button></div></details>
          </div>
          <input id="room-image-file" type="file" accept="image/jpeg,image/png,image/webp" hidden onchange="LimoV2.uploadRoomMedia(event,'image')">
          <input id="room-video-file" type="file" accept="video/mp4,video/webm,video/quicktime" hidden onchange="LimoV2.uploadRoomMedia(event,'video')">
        </section>` : '<div class="channel-readonly-banner world-channel-readonly"><i class="fa-solid fa-bullhorn"></i><span>فقط مدیران کانال می‌توانند پیام منتشر کنند.</span></div>'}
      </section>
    `);
    await Promise.all([loadRoomMessages(),loadRoomPolls()]);
    roomChannel=db.channel(`limo-room-${room.id}-${Math.random().toString(36).slice(2,8)}`)
      .on('postgres_changes',{event:'*',schema:'public',table:'limo_room_messages',filter:`room_id=eq.${room.id}`},()=>loadRoomMessages())
      .on('postgres_changes',{event:'*',schema:'public',table:'limo_polls'},()=>loadRoomPolls())
      .subscribe();
  }
  function compareRoomMessages(a,b) {
    const time = String(a.created_at).localeCompare(String(b.created_at));
    return time || String(a.id).localeCompare(String(b.id));
  }
  async function loadRoomMessages(before = null) {
    if(!activeRoom || !$('room-messages')) return;
    const roomId = activeRoom.id;
    const root = $('room-messages');
    const wasNearBottom = root.scrollHeight - root.scrollTop - root.clientHeight < 90;
    const oldHeight = root.scrollHeight, oldTop = root.scrollTop;
    let query = db.from('limo_room_messages')
      .select('id,sender_id,sender_name,text,reactions,created_at,attachment_path,attachment_type,attachment_name,attachment_size,is_pinned,is_forwarded,expires_at')
      .eq('room_id', roomId).order('created_at',{ascending:false}).order('id',{ascending:false}).limit(100);
    if (before?.created_at && before?.id) {
      query = query.or(`created_at.lt.${before.created_at},and(created_at.eq.${before.created_at},id.lt.${before.id})`);
    }
    const {data,error}=await query;
    if (activeRoom?.id !== roomId) return;
    if(error) {root.textContent=`خطا در دریافت پیام‌ها: ${error.message}`;return;}
    const newestFirst = data || [];
    const page = newestFirst.slice().reverse();
    if (before) {
      roomMessageCache = [...page, ...roomMessageCache];
      if (newestFirst.length) roomMessageCursor = {created_at:newestFirst[newestFirst.length-1].created_at,id:newestFirst[newestFirst.length-1].id};
      roomMessageHasMore = newestFirst.length === 100;
    } else {
      if (page.length) {
        const newestBoundary = page[0];
        const retainedOlder = roomMessageCache.filter(m => compareRoomMessages(m,newestBoundary) < 0);
        roomMessageCache = [...retainedOlder, ...page];
      } else if (!roomMessageCache.length) roomMessageCache = [];
      if (!roomMessageCursor && newestFirst.length) {
        const oldest = newestFirst[newestFirst.length-1];
        roomMessageCursor = {created_at:oldest.created_at,id:oldest.id};
        roomMessageHasMore = newestFirst.length === 100;
      }
    }
    const now = Date.now();
    roomMessageCache = roomMessageCache.filter(m =>
      (!m.expires_at || Date.parse(m.expires_at) > now) &&
      (m.sender_id === user()?.uid || !core.isBlocked?.(m.sender_id))
    ).sort(compareRoomMessages);
    const olderButton = $('room-load-older');
    if (olderButton) olderButton.style.display = roomMessageHasMore ? 'block' : 'none';
    root.replaceChildren();
    if(!roomMessageCache.length) {root.append(document.createTextNode('هنوز پیامی در این اتاق نیست.'));return;}
    const ids=[...new Set(roomMessageCache.filter(m=>m.sender_name!=='کاربر ناشناس').map(m=>m.sender_id).filter(Boolean))];
    publicProfileCache.clear();
    if(ids.length){const {data:profiles,error:profileError}=await db.from('profiles').select('id,username,display_name,avatar_url').in('id',ids);if(!profileError)(profiles||[]).forEach(profile=>publicProfileCache.set(profile.id,profile));}
    if (activeRoom?.id !== roomId) return;
    roomMessageCache.forEach(m=>{
      const item=document.createElement('div'); item.className='limo-v2-message'+(m.sender_id===user().uid?' mine':'');
      const anonymous=m.sender_name==='کاربر ناشناس';
      const profile=anonymous?{}:(publicProfileCache.get(m.sender_id)||{});
      const author=document.createElement(anonymous?'div':'button');if(!anonymous){author.type='button';author.onclick=()=>openUser(m.sender_id);}author.className='limo-v2-author'+(anonymous?' anonymous':'');
      const avatar=document.createElement('div');avatar.className='avatar';avatar.textContent=anonymous?'؟':(profile.display_name||m.sender_name||'ل').slice(0,1).toUpperCase();
      if(!anonymous&&profile.avatar_url?.startsWith('http')){const img=document.createElement('img');img.src=profile.avatar_url;img.alt='';img.referrerPolicy='no-referrer';avatar.textContent='';avatar.append(img);}
      const authorInfo=document.createElement('span');const authorName=document.createElement('b');authorName.textContent=anonymous?'کاربر ناشناس':(profile.display_name||m.sender_name||'کاربر');const authorHandle=document.createElement('small');authorHandle.textContent=anonymous?'هویت پنهان · '+timeLocal(m.created_at):(profile.username?'@'+profile.username+' · '+timeLocal(m.created_at):timeLocal(m.created_at));authorInfo.append(authorName,authorHandle);
      author.append(avatar,authorInfo);if(!anonymous){const action=document.createElement('i');action.className='fa-solid '+(m.sender_id===user().uid?'fa-user-gear':'fa-paper-plane');action.style.marginRight='auto';action.style.color='var(--muted)';author.append(action);}item.append(author);
      if(m.is_forwarded){const tag=document.createElement('small');tag.textContent='↗ پیام منتقل‌شده';tag.className='limo-v2-muted';item.append(tag);}if(m.is_pinned){const tag=document.createElement('small');tag.textContent='📌 پیام سنجاق‌شده';tag.className='limo-v2-muted';item.append(tag);}const text=document.createElement('div');text.textContent=m.text||'';item.append(text);
      if(m.attachment_path){
        if(m.attachment_type==='audio'){
          const audioWrap=document.createElement('div');audioWrap.className='limo-audio-wrap';
          const audio=document.createElement('audio');audio.controls=true;audio.preload='none';audio.className='limo-v2-audio';
          const caption=document.createElement('small');caption.textContent=m.attachment_name||'پیام صوتی · مدت نامشخص';
          const speed=document.createElement('button');speed.type='button';speed.className='limo-v2-btn secondary';speed.textContent='سرعت ۱×';
          const rates=[1,1.25,1.5,2,0.75];let rateIndex=0;speed.onclick=()=>{rateIndex=(rateIndex+1)%rates.length;audio.playbackRate=rates[rateIndex];speed.textContent=`سرعت ${rates[rateIndex]}×`;};
          audio.addEventListener('loadedmetadata',()=>{if(Number.isFinite(audio.duration))caption.textContent=`${m.attachment_name||'پیام صوتی'} · ${Math.floor(audio.duration/60)}:${String(Math.floor(audio.duration%60)).padStart(2,'0')}`;});
          audioWrap.append(audio,caption,speed);item.append(audioWrap);
          setSignedMediaSource(audio,m.attachment_path,m.expires_at).catch(error=>console.warn('Room audio URL:',error));
        }
        else if(m.attachment_type==='video'){const video=document.createElement('video');video.controls=true;video.playsInline=true;video.preload='metadata';video.className='limo-v2-room-media';item.append(video);setSignedMediaSource(video,m.attachment_path,m.expires_at).catch(error=>console.warn('Room video URL:',error));}
        else if(m.attachment_type==='image'){const img=document.createElement('img');img.alt=m.attachment_name||'تصویر';img.className='limo-v2-room-media';item.append(img);setSignedMediaSource(img,m.attachment_path,m.expires_at).catch(error=>console.warn('Room image URL:',error));}
      }
      const actions=document.createElement('div');actions.className='limo-v2-actions';
      const react=document.createElement('button');react.className='limo-v2-btn secondary';react.textContent='👍 واکنش';react.onclick=()=>reactRoomMessage(m.id,'👍');
      actions.append(react);item.append(actions);root.append(item);
    });
    if (before) root.scrollTop = oldTop + (root.scrollHeight-oldHeight);
    else if (wasNearBottom) root.scrollTop = root.scrollHeight;
  }
  async function loadOlderRoomMessages() {
    if(!activeRoom || !roomMessageCursor || !roomMessageHasMore || roomLoadingOlder) return;
    roomLoadingOlder=true;const button=$('room-load-older');if(button){button.disabled=true;button.textContent='در حال دریافت…';}
    try { await loadRoomMessages(roomMessageCursor); }
    catch(error){console.error('Older room messages:',error);toast('دریافت پیام‌های قدیمی‌تر ناموفق بود.');}
    finally {roomLoadingOlder=false;if(button){button.disabled=false;button.textContent='نمایش پیام‌های قدیمی‌تر';}}
  }
  function beginRoomExpiryHold(event){if(event?.button!==undefined&&event.button!==0)return;clearTimeout(roomExpiryHoldTimer);roomExpiryHoldOpened=false;roomExpiryHoldTimer=setTimeout(()=>{roomExpiryHoldOpened=true;skipRoomExpiryClick=true;openRoomExpiryMenu();},430);}
  function endRoomExpiryHold(){clearTimeout(roomExpiryHoldTimer);roomExpiryHoldTimer=null;if(roomExpiryHoldOpened)setTimeout(()=>{skipRoomExpiryClick=false;roomExpiryHoldOpened=false;},150);}
  function cancelRoomExpiryHold(){clearTimeout(roomExpiryHoldTimer);roomExpiryHoldTimer=null;}
  document.addEventListener('pointerup',()=>{if(roomExpiryHoldOpened)setTimeout(()=>{skipRoomExpiryClick=false;roomExpiryHoldOpened=false;},180);},true);
  document.addEventListener('pointercancel',()=>{if(roomExpiryHoldOpened){skipRoomExpiryClick=false;roomExpiryHoldOpened=false;}},true);
  function handleRoomSendClick(event){if(skipRoomExpiryClick||roomExpiryHoldOpened){event?.preventDefault?.();skipRoomExpiryClick=false;roomExpiryHoldOpened=false;return;}sendRoomMessage();}
  function openRoomExpiryMenu(){const menu=$('room-expiry-popover'),root=$('room-expiry-options'),select=$('room-expiry');if(!menu||!root||!select)return;const current=Number(select.value||0);root.replaceChildren();roomExpiryOptions.forEach(option=>{const b=document.createElement('button');b.type='button';b.className='expiry-option'+(current===option.value?' selected':'');b.innerHTML=`<i class="fa-solid ${option.icon}"></i><span>${option.label}</span>`;b.onclick=()=>setRoomMessageExpiry(option.value);root.append(b);});menu.hidden=false;}
  function closeRoomExpiryMenu(){const menu=$('room-expiry-popover');if(menu)menu.hidden=true;}
  function setRoomMessageExpiry(value){const select=$('room-expiry');if(!select)return;select.value=String(value);const option=roomExpiryOptions.find(x=>x.value===Number(value));const label=$('room-expiry-label');if(label)label.textContent=option?.label||'ماندگار';const button=$('room-send-button');button?.classList.toggle('has-expiry',Number(value)>0);if(button)button.title=`ارسال · ماندگاری ${option?.label||'ماندگار'}؛ برای تغییر نگه دار`;closeRoomExpiryMenu();toast(`ماندگاری پیام: ${option?.label||'ماندگار'}`);}

  document.addEventListener('pointerdown',event=>{const menu=$('room-expiry-popover');if(menu&&!menu.hidden&&!event.target.closest('#room-expiry-popover')&&!event.target.closest('#room-send-button'))closeRoomExpiryMenu();},{passive:true});

  async function sendRoomMessage() {
    if(!activeRoom) return;
    const input=$('room-text'), text=input?.value.trim(); if(!text) return;
    const me=user();
    const payload={room_id:activeRoom.id,sender_id:me.uid,sender_name:prefs().anonymous?'کاربر ناشناس':(me.displayName||me.username),text};
    const ttl=Number($('room-expiry')?.value||0);payload.expires_in_seconds=ttl;payload.client_message_id=crypto.randomUUID();
    const {error}=await db.from('limo_room_messages').insert(payload);
    if(error) return toast(error.message.includes('LIMO_RATE_LIMIT')?'سقف ارسال ۵ پیام در ۳۰ ثانیه است.':`ارسال نشد: ${error.message}`);
    input.value=''; await loadRoomMessages();
  }
  async function chooseRoomMedia(kind) {
    if(!activeRoom) return;
    if(!await requirePremium(kind==='image'?'ارسال عکس':'ارسال ویدئو')) return;
    $(kind==='image'?'room-image-file':'room-video-file')?.click();
  }
  async function uploadRoomMedia(event, kind) {
    const file=event.target.files?.[0];event.target.value='';if(!file||!activeRoom)return;
    if(!await requirePremium(kind==='image'?'ارسال عکس':'ارسال ویدئو'))return;
    const max=kind==='image'?5*1024*1024:40*1024*1024;
    if(file.size>max)return toast(kind==='image'?'حجم تصویر حداکثر ۵ مگابایت است.':'حجم ویدئو حداکثر ۴۰ مگابایت است.');
    if(kind==='image'&&!['image/jpeg','image/png','image/webp'].includes(file.type))return toast('فرمت تصویر پشتیبانی نمی‌شود.');
    if(kind==='video'&&!['video/mp4','video/webm','video/quicktime'].includes(file.type))return toast('فرمت ویدئو پشتیبانی نمی‌شود. از MP4 یا WebM استفاده کن.');
    const me=user(),ext=kind==='image'?(file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg'):(file.type==='video/webm'?'webm':file.type==='video/quicktime'?'mov':'mp4');
    const path=`${activeRoom.id}/${me.uid}/${crypto.randomUUID()}.${ext}`;
    const upload=await db.storage.from('chat-media').upload(path,file,{contentType:file.type,upsert:false});
    if(upload.error)return toast(`آپلود فایل ناموفق بود: ${upload.error.message}`);
    const payload={room_id:activeRoom.id,sender_id:me.uid,sender_name:prefs().anonymous?'کاربر ناشناس':(me.displayName||me.username),text:'',attachment_path:path,attachment_type:kind,attachment_name:file.name||kind,attachment_size:file.size};
    const ttl=Number($('room-expiry')?.value||0);payload.expires_in_seconds=ttl;payload.client_message_id=crypto.randomUUID();
    const {error}=await db.from('limo_room_messages').insert(payload);
    if(error){await db.storage.from('chat-media').remove([path]);return toast(`ثبت فایل ناموفق بود: ${error.message}`);}
    toast(kind==='image'?'تصویر ارسال شد.':'ویدئو ارسال شد.');loadRoomMessages();
  }

  async function leaveRoom() {
    if(!activeRoom) return;
    if(!confirm('از این اتاق خارج می‌شوی؟')) return;
    const {error}=await db.rpc('limo_leave_public_room',{p_room_id:activeRoom.id});
    if(error) return toast(error.message);
    activeRoom=null; if(roomChannel) await db.removeChannel(roomChannel).catch(()=>{}); roomChannel=null;
    toast('از اتاق خارج شدی.'); renderWorld();
  }
  async function reactRoomMessage(id,emoji) {
    const {error}=await db.rpc('limo_toggle_room_reaction',{p_message_id:id,p_emoji:emoji});
    if(error) toast(error.message); else loadRoomMessages();
  }
  async function createPoll() {
    if(!activeRoom) return;
    const question=prompt('سؤال نظرسنجی را وارد کن:'); if(!question?.trim()) return;
    const raw=prompt('گزینه‌ها را با ویرگول جدا کن (حداقل ۲ و حداکثر ۸ گزینه):','گزینه اول, گزینه دوم'); if(!raw) return;
    const options=raw.split(',').map(x=>x.trim()).filter(Boolean);
    const {error}=await db.rpc('limo_create_poll',{p_room_id:activeRoom.id,p_question:question.trim(),p_options:options,p_allow_multiple:false,p_closes_at:null});
    if(error) return toast(`ساخت نظرسنجی ناموفق بود: ${error.message}`);
    toast('نظرسنجی ساخته شد.'); loadRoomPolls();
  }
  async function loadRoomPolls() {
    if(!activeRoom || !$('room-polls')) return;
    const root=$('room-polls');
    const {data:polls,error}=await db.from('limo_polls').select('id,question,allow_multiple,closes_at,created_at').eq('room_id',activeRoom.id).order('created_at',{ascending:false}).limit(10);
    if(error) {root.textContent='نظرسنجی‌ها در دسترس نیستند.';return;}
    root.replaceChildren();
    for(const poll of polls||[]) {
      const [{data:opts},{data:votes}] = await Promise.all([
        db.from('limo_poll_options').select('id,label,sort_order').eq('poll_id',poll.id).order('sort_order'),
        db.from('limo_poll_votes').select('option_id,user_id').eq('poll_id',poll.id)
      ]);
      const card=document.createElement('div');card.className='limo-v2-card';
      const heading=document.createElement('h3');heading.textContent='نظرسنجی: '+poll.question;card.append(heading);
      (opts||[]).forEach(option=>{
        const count=(votes||[]).filter(v=>v.option_id===option.id).length;
        const row=document.createElement('div');row.className='setting-line';
        const label=document.createElement('span');label.textContent=`${option.label} (${count})`;
        const vote=document.createElement('button');vote.className='limo-v2-btn secondary';vote.textContent=(votes||[]).some(v=>v.option_id===option.id&&v.user_id===user().uid)?'انتخاب‌شده':'رأی';
        vote.onclick=async()=>{const {error}=await db.rpc('limo_vote_poll',{p_poll_id:poll.id,p_option_ids:[option.id]});if(error)toast(error.message);else loadRoomPolls();};
        row.append(label,vote);card.append(row);
      });
      root.append(card);
    }
  }

  async function toggleRoomVoice(){
    if(!activeRoom)return;
    if(roomRecorder){if(roomRecorder.state==='recording'){roomRecorder.stop();toast('ویس در حال ارسال است…');}else toast('ویس قبلی هنوز در حال ارسال است.');return;}
    if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)return toast('ضبط صدا در این مرورگر پشتیبانی نمی‌شود.');
    let stream=null;
    try{
      const room=activeRoom,me=user();if(!me?.uid)return toast('ابتدا وارد حساب کاربری شو.');
      stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
      roomRecordingStream=stream;const capture=createVoiceCapture(stream),recorder=capture.recorder;roomRecorder=recorder;
      let uploadedPath=null,completed=false,maxDurationTimer=null;
      const finish=async()=>{
        if(completed)return;completed=true;if(maxDurationTimer)clearTimeout(maxDurationTimer);
        if(roomRecordingStream===stream)roomRecordingStream=null;stream.getTracks().forEach(track=>track.stop());
        try{
          if(capture.error)throw capture.error;const blob=voiceBlob(capture);
          if(!blob.size)throw new Error('صدایی ضبط نشد.');
          if(blob.size>VOICE_MAX_BYTES)throw new Error('حجم ویس بیشتر از ۲۰۰ کیلوبایت شد؛ کوتاه‌تر ضبط کن.');
          if(activeRoom?.id!==room.id)throw new Error('اتاق هنگام ضبط تغییر کرده است؛ ویس ارسال نشد.');
          const ext=voiceFileExtension(blob.type),mime=(blob.type||capture.mimeType||'audio/webm').split(';')[0];
          uploadedPath=room.id+'/'+me.uid+'/'+crypto.randomUUID()+'.'+ext;
          const upload=await db.storage.from('chat-media').upload(uploadedPath,blob,{contentType:mime,upsert:false});if(upload.error)throw upload.error;
          const payload={room_id:room.id,sender_id:me.uid,sender_name:prefs().anonymous?'کاربر ناشناس':(me.displayName||me.username),text:'',attachment_path:uploadedPath,attachment_type:'audio',attachment_name:'پیام صوتی',attachment_size:blob.size,expires_in_seconds:Number($('room-expiry')?.value||0),client_message_id:crypto.randomUUID()};
          const inserted=await db.from('limo_room_messages').insert(payload);if(inserted.error)throw inserted.error;
          uploadedPath=null;await loadRoomMessages();toast(capture.sizeLimitReached?'ویس فشرده تا سقف حجم ارسال شد.':'ویس فشرده ارسال شد.');
        }catch(error){if(uploadedPath)await db.storage.from('chat-media').remove([uploadedPath]).catch(()=>{});console.error('Room voice upload/send failed:',error);toast('ارسال ویس اتاق ناموفق بود: '+(error?.message||'خطای سرور یا دسترسی'));}
        finally{if(roomRecorder===recorder)roomRecorder=null;}
      };
      recorder.addEventListener('stop',()=>{void finish();},{once:true});
      maxDurationTimer=setTimeout(()=>{if(recorder.state==='recording'){recorder.stop();toast('ضبط به سقف ۳ دقیقه رسید؛ ویس ارسال می‌شود.');}},VOICE_MAX_DURATION_MS);
      recorder.start(250);toast('در حال ضبط ویس؛ برای ارسال دوباره دکمه را لمس کن. سقف فایل ۲۰۰ کیلوبایت است.');
    }catch(error){stream?.getTracks?.().forEach(track=>track.stop());if(roomRecordingStream===stream)roomRecordingStream=null;roomRecorder=null;console.error('Room voice recording start failed:',error);toast('شروع ضبط ویس ناموفق بود: '+(error?.message||'دسترسی میکروفون را بررسی کن.'));}
  }

  // ------------------------- LIMO SPACE -------------------------
  function ensureSpaceStyles() {
    if ($('limo-space-chat-style')) return;
    const style = document.createElement('style');
    style.id = 'limo-space-chat-style';
    style.textContent = [
      '.ls-root{display:flex;flex-direction:column;gap:12px;min-height:100%;padding-bottom:10px}',
      '.ls-intro{position:relative;overflow:hidden;padding:18px;border:1px solid var(--border);border-radius:22px;background:linear-gradient(135deg,var(--primary-soft),var(--panel-solid) 68%);box-shadow:0 8px 26px rgba(0,0,0,.045)}',
      '.ls-intro-top{display:flex;align-items:center;gap:12px}.ls-mark{width:48px;height:48px;display:grid;place-items:center;flex:none;border-radius:16px;background:var(--primary);color:var(--on-primary,#233717);font-size:21px;box-shadow:0 7px 17px color-mix(in srgb,var(--primary) 25%,transparent)}',
      '.ls-intro h3{margin:0 0 3px;font-size:17px;font-weight:900}.ls-intro p{margin:0;color:var(--muted);font-size:11px;line-height:1.8}',
      '.ls-action-row{display:flex;gap:8px;margin-top:14px}.ls-action-row button{flex:1;min-width:0}',
      '.ls-search{display:flex;align-items:center;gap:9px;padding:0 13px;border:1px solid var(--border);border-radius:15px;background:var(--panel-solid);color:var(--muted)}.ls-search i{font-size:14px}.ls-search input{width:100%;min-width:0;height:46px;border:0;outline:0;background:transparent;color:var(--text);font:inherit;font-size:12px}',
      '.ls-form{padding:14px;border:1px solid var(--border);border-radius:18px;background:var(--panel-solid);display:grid;gap:8px}.ls-form[hidden]{display:none!important}.ls-form h3{margin:0 0 2px;font-size:14px}',
      '.ls-field{box-sizing:border-box;width:100%;min-width:0;padding:12px;border:1px solid var(--border);border-radius:13px;background:var(--bg);color:var(--text);font:inherit;font-size:12px;outline:none}.ls-field:focus{border-color:var(--primary)}',
      '.ls-section-title{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:2px 3px}.ls-section-title b{font-size:13px}.ls-section-title small{font-size:10px;color:var(--muted)}',
      '.ls-space-list{display:flex;flex-direction:column;border:1px solid var(--border);border-radius:19px;background:var(--panel-solid);overflow:hidden}',
      '.ls-space-row{display:flex;align-items:center;gap:12px;width:100%;padding:13px 12px;border:0;border-bottom:1px solid var(--border);background:transparent;color:var(--text);text-align:right;font:inherit;cursor:pointer;min-width:0}.ls-space-row:last-child{border-bottom:0}.ls-space-row:active{background:var(--primary-soft)}',
      '.ls-space-avatar{width:52px;height:52px;flex:none;display:grid;place-items:center;border-radius:50%;background:var(--primary-soft);color:var(--primary-dark);font-size:20px;font-weight:900}',
      '.ls-space-copy{flex:1;min-width:0;display:flex;flex-direction:column;gap:4px}.ls-space-copy b{font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ls-space-copy small{color:var(--muted);font-size:10px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;line-height:1.6}',
      '.ls-space-meta{display:flex;align-items:center;gap:8px;color:var(--muted);font-size:9px;white-space:nowrap}.ls-space-meta i{font-size:10px}',
      '.ls-empty{padding:28px 16px;text-align:center;color:var(--muted);font-size:11px;line-height:2}.ls-empty i{display:block;font-size:28px;color:var(--primary-dark);margin:0 0 10px}',
      '.ls-space-page{display:flex;flex-direction:column;min-height:0;height:100%;margin:-16px -14px -35px}',
      '#submenu-body.ls-space-chat-active .ls-space-page{margin:0}',
      '#submenu-body.ls-space-chat-active{display:flex;flex-direction:column;min-height:0;height:0;flex:1 1 0%;overflow:hidden;padding:0}',
      '.ls-chat-bar{display:flex;align-items:center;gap:9px;flex:none;padding:10px 12px;background:var(--panel-solid);border-bottom:1px solid var(--border);min-height:65px}',
      '.ls-chat-back,.ls-chat-action{width:38px;height:38px;flex:none;border:0;border-radius:13px;background:var(--bg);color:var(--text);display:grid;place-items:center;font-size:14px}',
      '.ls-chat-avatar{width:42px;height:42px;flex:none;display:grid;place-items:center;border-radius:50%;background:var(--primary-soft);color:var(--primary-dark);font-size:17px;font-weight:900}',
      '.ls-chat-title{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px}.ls-chat-title b{font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ls-chat-title small{font-size:10px;color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.ls-space-info{flex:none;padding:10px 14px;background:var(--primary-soft);border-bottom:1px solid var(--border);font-size:11px;line-height:1.8;color:var(--text)}.ls-space-info[hidden]{display:none!important}.ls-space-invite{display:flex;align-items:center;gap:8px;margin-top:7px}.ls-space-invite code{flex:1;min-width:0;overflow-wrap:anywhere;direction:ltr;text-align:left;background:var(--panel-solid);padding:7px 9px;border-radius:9px}',
      '.ls-tabs{display:flex;gap:4px;flex:none;padding:7px 9px;background:var(--panel-solid);border-bottom:1px solid var(--border)}.ls-tab{flex:1;min-width:0;padding:10px 5px;border:0;border-radius:11px;background:transparent;color:var(--muted);font:inherit;font-size:11px;font-weight:750}.ls-tab.active{background:var(--primary-soft);color:var(--primary-dark)}',
      '.ls-pane{flex:1 1 0%;min-height:0;overflow:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;padding:12px;background:var(--bg)}.ls-pane[hidden]{display:none!important}.ls-pane-chat{display:flex;flex-direction:column;overflow:hidden;padding:0}',
      '.ls-messages{flex:1 1 0%;min-height:0;overflow:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;display:flex;flex-direction:column;gap:8px;padding:13px 12px 17px;background-color:var(--chat-bg);background-image:radial-gradient(color-mix(in srgb,var(--muted) 11%,transparent) .7px,transparent .7px);background-size:16px 16px}',
      '.ls-message{max-width:min(86%,390px);align-self:flex-start;display:flex;flex-direction:column;gap:4px;padding:8px 11px 6px;border:1px solid var(--border);border-radius:15px 15px 15px 5px;background:var(--in);color:var(--text);box-shadow:0 2px 7px rgba(0,0,0,.035);overflow-wrap:anywhere;white-space:pre-wrap;font-size:12px;line-height:1.85}.ls-message.mine{align-self:flex-end;background:var(--out);border-radius:15px 15px 5px 15px}.ls-message-author{font-size:10px;font-weight:850;color:var(--primary-dark)}.ls-message-time{align-self:flex-end;color:var(--muted);font-size:9px;line-height:1.3}',
      '.ls-composer{display:flex;align-items:flex-end;gap:8px;flex:none;padding:9px 10px calc(9px + env(safe-area-inset-bottom));border-top:1px solid var(--border);background:var(--panel-solid)}',
      '.ls-composer textarea{box-sizing:border-box;flex:1;min-width:0;min-height:43px;max-height:112px;resize:none;overflow-y:auto;border:1px solid var(--border);border-radius:19px;padding:10px 13px;background:var(--bg);color:var(--text);font:inherit;font-size:12px;line-height:1.6;outline:none}.ls-composer textarea:focus{border-color:var(--primary)}',
      '.ls-send{width:43px;height:43px;flex:none;border:0;border-radius:50%;background:var(--primary);color:var(--on-primary,#233717);display:grid;place-items:center;font-size:15px;box-shadow:0 5px 14px color-mix(in srgb,var(--primary) 24%,transparent)}.ls-send:disabled{opacity:.55}',
      '.ls-task-card,.ls-note-card{padding:12px;margin:0 0 9px;border:1px solid var(--border);border-radius:16px;background:var(--panel-solid)}.ls-task-top{display:flex;align-items:flex-start;gap:10px}.ls-task-copy{flex:1;min-width:0}.ls-task-copy b{display:block;font-size:12px;overflow-wrap:anywhere}.ls-task-copy small{display:block;margin-top:4px;color:var(--muted);font-size:10px;line-height:1.8;white-space:pre-wrap;overflow-wrap:anywhere}.ls-task-card select{max-width:122px;min-width:82px;padding:8px;border:1px solid var(--border);border-radius:10px;background:var(--bg);color:var(--text);font:inherit;font-size:10px}',
      '.ls-note-card b{display:block;font-size:12px}.ls-note-card p{margin:7px 0 0;color:var(--muted);font-size:11px;line-height:1.9;white-space:pre-wrap;overflow-wrap:anywhere}',
      '.ls-pane-form{padding:12px;margin-bottom:12px;border:1px solid var(--border);border-radius:16px;background:var(--panel-solid);display:grid;gap:8px}.ls-pane-form textarea{min-height:78px;resize:vertical}',
      '.ls-small-btn{border:0;border-radius:11px;background:var(--primary-soft);color:var(--primary-dark);padding:9px 11px;font:inherit;font-size:10px;font-weight:800}',
      '@media(max-width:360px){.ls-chat-bar{gap:6px;padding-inline:8px}.ls-chat-back,.ls-chat-action{width:34px;height:34px}.ls-chat-avatar{width:38px;height:38px}.ls-tab{font-size:10px;padding-inline:2px}.ls-message{max-width:91%}}'
    ].join('');
    document.head.append(style);
  }
  function renderSpace() {
    if (needAuth()) return;
    if (spaceChannel) { db.removeChannel(spaceChannel).catch(() => {}); spaceChannel = null; }
    activeSpace = null;
    $('submenu-body')?.classList.remove('ls-space-chat-active');
    ensureSpaceStyles();
    featureHeader('Limo Space · فضاهای من');
    setBody(
      '<div class="ls-root">' +
        '<section class="ls-intro">' +
          '<div class="ls-intro-top"><div class="ls-mark"><i class="fa-solid fa-people-group"></i></div><div><h3>Limo Space</h3><p>فضاهای اختصاصی برای گفتگو، پروژه‌ها و همکاری تیمی</p></div></div>' +
          '<div class="ls-action-row"><button class="limo-v2-btn" onclick="LimoV2.toggleSpacePanel(\'create\')"><i class="fa-solid fa-plus"></i> ساخت فضای جدید</button><button class="limo-v2-btn secondary" onclick="LimoV2.toggleSpacePanel(\'join\')"><i class="fa-solid fa-link"></i> عضویت با دعوت</button></div>' +
        '</section>' +
        '<section id="space-create-panel" class="ls-form" hidden><h3>ساخت فضای جدید</h3><input id="space-name" class="ls-field" maxlength="70" placeholder="نام فضا؛ مثلاً تیم توسعه"><input id="space-desc" class="ls-field" maxlength="300" placeholder="توضیح کوتاه درباره فضا"><div class="ls-action-row"><button class="limo-v2-btn" onclick="LimoV2.createSpace()">ساخت فضا</button><button class="limo-v2-btn secondary" onclick="LimoV2.toggleSpacePanel(\'create\')">انصراف</button></div></section>' +
        '<section id="space-join-panel" class="ls-form" hidden><h3>پیوستن به یک فضا</h3><input id="space-code" class="ls-field" maxlength="80" placeholder="کد دعوت فضا" dir="ltr"><div class="ls-action-row"><button class="limo-v2-btn" onclick="LimoV2.joinSpace()">پیوستن</button><button class="limo-v2-btn secondary" onclick="LimoV2.toggleSpacePanel(\'join\')">انصراف</button></div></section>' +
        '<label class="ls-search"><i class="fa-solid fa-magnifying-glass"></i><input id="space-query" type="search" placeholder="جستجو میان فضاها..." oninput="LimoV2.filterSpaces(this.value)"><i class="fa-solid fa-sliders"></i></label>' +
        '<div class="ls-section-title"><b>گفتگوهای فضای من</b><small id="space-count">در حال بارگذاری…</small></div>' +
        '<div id="space-list" class="ls-space-list"><div class="ls-empty"><i class="fa-solid fa-circle-notch fa-spin"></i>در حال دریافت فضاها…</div></div>' +
      '</div>'
    );
    loadSpaces();
  }
  function toggleSpacePanel(kind) {
    const target = kind === 'create' ? 'space-create-panel' : 'space-join-panel';
    const panel = $(target);
    if (!panel) return;
    const opening = panel.hidden;
    $('space-create-panel') && ($('space-create-panel').hidden = true);
    $('space-join-panel') && ($('space-join-panel').hidden = true);
    panel.hidden = !opening;
    if (opening) panel.querySelector('input')?.focus();
  }
  function filterSpaces(query) {
    const q = String(query || '').trim().toLocaleLowerCase();
    let visible = 0;
    document.querySelectorAll('#space-list .ls-space-row').forEach(row => {
      const match = !q || (row.dataset.search || '').includes(q);
      row.hidden = !match;
      if (match) visible++;
    });
    const label = $('space-count');
    if (label) label.textContent = q ? visible + ' نتیجه' : visible + ' فضا';
  }
  async function loadSpaces() {
    const root = $('space-list');
    if (!root || !user()?.uid) return;
    const requestId = ++spaceListEpoch;
    root.innerHTML = '<div class="ls-empty"><i class="fa-solid fa-circle-notch fa-spin"></i>در حال بارگذاری فضاها…</div>';
    const { data, error } = await db.from('limo_spaces')
      .select('id,name,description,invite_code,created_at,updated_at,owner_id')
      .order('updated_at', { ascending:false }).limit(100);
    if (requestId !== spaceListEpoch || !$('space-list')) return;
    if (error) {
      root.innerHTML = '<div class="ls-empty"><i class="fa-solid fa-triangle-exclamation"></i>دریافت فضاها انجام نشد.<br>' + esc(error.message) + '</div>';
      if ($('space-count')) $('space-count').textContent = 'خطا';
      return;
    }
    root.replaceChildren();
    if (!data?.length) {
      root.innerHTML = '<div class="ls-empty"><i class="fa-solid fa-comments"></i>هنوز فضایی نداری.<br>یک فضای جدید بساز یا با کد دعوت به فضای دوستانت بپیوند.</div>';
      if ($('space-count')) $('space-count').textContent = '۰ فضا';
      return;
    }
    const ids = data.map(item => item.id);
    let memberCounts = new Map();
    const membersResult = await db.from('limo_space_members').select('space_id').in('space_id', ids);
    if (!membersResult.error) {
      (membersResult.data || []).forEach(member => memberCounts.set(member.space_id, (memberCounts.get(member.space_id) || 0) + 1));
    }
    if (requestId !== spaceListEpoch || !$('space-list')) return;
    data.forEach(space => {
      const row = document.createElement('button');
      row.type = 'button'; row.className = 'ls-space-row';
      row.dataset.search = ((space.name || '') + ' ' + (space.description || '')).toLocaleLowerCase();
      const avatar = document.createElement('span'); avatar.className = 'ls-space-avatar';
      avatar.textContent = String(space.name || 'L').trim().slice(0, 1).toLocaleUpperCase();
      const copy = document.createElement('span'); copy.className = 'ls-space-copy';
      const title = document.createElement('b'); title.textContent = space.name || 'فضای بدون نام';
      const description = document.createElement('small'); description.textContent = space.description || 'فضای همکاری لیمو';
      const meta = document.createElement('span'); meta.className = 'ls-space-meta';
      const member = document.createElement('span'); member.innerHTML = '<i class="fa-solid fa-user-group"></i> ' + String(memberCounts.get(space.id) || 0);
      const time = document.createElement('span'); time.textContent = timeLocal(space.updated_at || space.created_at);
      meta.append(member, time); copy.append(title, description, meta);
      const arrow = document.createElement('i'); arrow.className = 'fa-solid fa-chevron-left'; arrow.style.cssText = 'color:var(--muted);font-size:11px';
      row.append(avatar, copy, arrow); row.addEventListener('click', () => openSpace(space));
      root.append(row);
    });
    if ($('space-count')) $('space-count').textContent = data.length + ' فضا';
    filterSpaces($('space-query')?.value || '');
  }
  async function createSpace() {
    const name = $('space-name')?.value.trim();
    const description = $('space-desc')?.value.trim() || '';
    if (!name || name.length < 2) return toast('نام فضا باید حداقل دو نویسه باشد.');
    const button = $('space-create-panel')?.querySelector('button.limo-v2-btn');
    if (button) { button.disabled = true; button.textContent = 'در حال ساخت…'; }
    try {
      const { data, error } = await db.rpc('limo_create_space', { p_name:name, p_description:description });
      if (error) throw error;
      const { data:space, error:readError } = await db.from('limo_spaces').select('*').eq('id', data).single();
      if (readError) throw readError;
      toast('فضای جدید ساخته شد.');
      openSpace(space);
    } catch (error) {
      console.error('Create Limo Space:', error);
      toast('ساخت فضا انجام نشد: ' + (error?.message || 'خطای سرور'));
      if (button) { button.disabled = false; button.textContent = 'ساخت فضا'; }
    }
  }
  async function joinSpace() {
    const code = $('space-code')?.value.trim();
    if (!code) return toast('کد دعوت را وارد کن.');
    const button = $('space-join-panel')?.querySelector('button.limo-v2-btn');
    if (button) { button.disabled = true; button.textContent = 'در حال عضویت…'; }
    try {
      const { data:spaceId, error } = await db.rpc('limo_join_space', { p_invite_code:code });
      if (error) throw error;
      const { data:space, error:readError } = await db.from('limo_spaces').select('*').eq('id', spaceId).single();
      if (readError) throw readError;
      toast('با موفقیت به فضا پیوستی.');
      openSpace(space);
    } catch (error) {
      console.error('Join Limo Space:', error);
      toast('عضویت انجام نشد: ' + (error?.message || 'خطای سرور'));
      if (button) { button.disabled = false; button.textContent = 'پیوستن'; }
    }
  }
  async function openSpace(space) {
    if (!space?.id) return;
    if (spaceChannel) { await db.removeChannel(spaceChannel).catch(() => {}); spaceChannel = null; }
    activeSpace = space;
    ensureSpaceStyles();
    featureHeader('Limo Space · ' + (space.name || 'فضای همکاری'));
    $('submenu-body')?.classList.add('ls-space-chat-active');
    const initial = String(space.name || 'L').trim().slice(0,1).toLocaleUpperCase();
    setBody(
      '<div class="ls-space-page">' +
        '<header class="ls-chat-bar">' +
          '<button class="ls-chat-back" type="button" onclick="LimoV2.renderSpace()" aria-label="بازگشت به فضاها"><i class="fa-solid fa-arrow-right"></i></button>' +
          '<div class="ls-chat-avatar">' + esc(initial) + '</div>' +
          '<div class="ls-chat-title"><b>' + esc(space.name || 'فضای همکاری') + '</b><small>' + esc(space.description || 'گفتگوی گروهی و همکاری اعضا') + '</small></div>' +
          '<button class="ls-chat-action" type="button" onclick="LimoV2.toggleSpaceInfo()" aria-label="اطلاعات فضا"><i class="fa-solid fa-circle-info"></i></button>' +
          '<button class="ls-chat-action" type="button" onclick="LimoV2.copySpaceInvite(\'' + esc(space.invite_code || '') + '\')" aria-label="کپی دعوت"><i class="fa-solid fa-user-plus"></i></button>' +
        '</header>' +
        '<div id="space-about" class="ls-space-info" hidden><b>درباره این فضا</b><div>' + esc(space.description || 'فضایی برای گفتگو و همکاری اعضا') + '</div><div class="ls-space-invite"><code>' + esc(space.invite_code || '—') + '</code><button class="ls-small-btn" onclick="LimoV2.copySpaceInvite(\'' + esc(space.invite_code || '') + '\')">کپی کد دعوت</button></div></div>' +
        '<nav class="ls-tabs"><button type="button" class="ls-tab active" data-tab="chat" onclick="LimoV2.setSpaceTab(\'chat\')"><i class="fa-solid fa-comments"></i> گفتگو</button><button type="button" class="ls-tab" data-tab="tasks" onclick="LimoV2.setSpaceTab(\'tasks\')"><i class="fa-solid fa-list-check"></i> وظایف</button><button type="button" class="ls-tab" data-tab="notes" onclick="LimoV2.setSpaceTab(\'notes\')"><i class="fa-solid fa-note-sticky"></i> یادداشت‌ها</button></nav>' +
        '<section id="space-pane-chat" class="ls-pane ls-pane-chat"><div id="space-messages" class="ls-messages"><div class="ls-empty">در حال دریافت پیام‌ها…</div></div><form class="ls-composer" onsubmit="event.preventDefault();LimoV2.sendSpaceMessage()"><textarea id="space-message-input" rows="1" maxlength="4000" placeholder="پیام خود را بنویسید…" oninput="LimoV2.resizeSpaceComposer(this)" onkeydown="LimoV2.handleSpaceMessageKeydown(event)"></textarea><button id="space-send-button" class="ls-send" type="submit" aria-label="ارسال پیام"><i class="fa-solid fa-paper-plane"></i></button></form></section>' +
        '<section id="space-pane-tasks" class="ls-pane" hidden><form class="ls-pane-form" onsubmit="event.preventDefault();LimoV2.addTask(\'' + space.id + '\')"><b>وظیفه تازه</b><input id="task-title" class="ls-field" maxlength="200" placeholder="عنوان کار"><textarea id="task-desc" class="ls-field" maxlength="2000" placeholder="توضیحات (اختیاری)"></textarea><button class="limo-v2-btn" type="submit">افزودن وظیفه</button></form><div id="space-tasks"></div></section>' +
        '<section id="space-pane-notes" class="ls-pane" hidden><form class="ls-pane-form" onsubmit="event.preventDefault();LimoV2.addNote(\'' + space.id + '\')"><b>یادداشت تازه</b><input id="note-title" class="ls-field" maxlength="160" placeholder="عنوان یادداشت"><textarea id="note-body" class="ls-field" maxlength="20000" placeholder="متن یادداشت"></textarea><button class="limo-v2-btn" type="submit">ذخیره یادداشت</button></form><div id="space-notes"></div></section>' +
      '</div>'
    );
    $('submenu-body')?.classList.add('ls-space-chat-active');
    await Promise.all([loadSpaceMessages(true), loadSpaceTasks(space.id), loadSpaceNotes(space.id)]);
    spaceChannel = db.channel('limo-space-' + space.id + '-' + Math.random().toString(36).slice(2,7))
      .on('postgres_changes', { event:'*', schema:'public', table:'limo_space_messages', filter:'space_id=eq.' + space.id }, () => loadSpaceMessages(false))
      .on('postgres_changes', { event:'*', schema:'public', table:'limo_space_tasks', filter:'space_id=eq.' + space.id }, () => loadSpaceTasks(space.id))
      .on('postgres_changes', { event:'*', schema:'public', table:'limo_space_notes', filter:'space_id=eq.' + space.id }, () => loadSpaceNotes(space.id))
      .subscribe();
  }
  function toggleSpaceInfo() {
    const panel = $('space-about');
    if (panel) panel.hidden = !panel.hidden;
  }
  function setSpaceTab(tab) {
    if (!activeSpace || !['chat','tasks','notes'].includes(tab)) return;
    document.querySelectorAll('#submenu-body .ls-tab').forEach(button => button.classList.toggle('active', button.dataset.tab === tab));
    ['chat','tasks','notes'].forEach(name => { const pane = $('space-pane-' + name); if (pane) pane.hidden = name !== tab; });
    $('submenu-body')?.classList.toggle('ls-space-chat-active', tab === 'chat');
    if (tab === 'tasks') loadSpaceTasks(activeSpace.id);
    if (tab === 'notes') loadSpaceNotes(activeSpace.id);
    if (tab === 'chat') setTimeout(() => scrollSpaceMessages(true), 0);
  }
  function scrollSpaceMessages(forceBottom = false) {
    const root = $('space-messages');
    if (!root) return;
    const distance = root.scrollHeight - root.scrollTop - root.clientHeight;
    if (forceBottom || distance < 120) root.scrollTop = root.scrollHeight;
  }
  function appendSpaceMessage(root, message) {
    const mine = message.sender_id === user()?.uid;
    const bubble = document.createElement('article');
    bubble.className = 'ls-message' + (mine ? ' mine' : '');
    if (!mine) {
      const author = document.createElement('b');
      author.className = 'ls-message-author';
      author.textContent = message.sender_name || 'عضو فضا';
      bubble.append(author);
    }
    const body = document.createElement('div');
    body.textContent = message.text || '';
    bubble.append(body);
    const time = document.createElement('time');
    time.className = 'ls-message-time';
    time.textContent = new Date(message.created_at || Date.now()).toLocaleTimeString(prefs().locale === 'en' ? 'en-US' : 'fa-IR', { hour:'2-digit', minute:'2-digit' });
    bubble.append(time);
    root.append(bubble);
  }
  async function loadSpaceMessages(forceBottom = false) {
    const root = $('space-messages');
    const space = activeSpace;
    if (!root || !space?.id) return;
    const oldDistance = root.scrollHeight - root.scrollTop - root.clientHeight;
    const wasNearBottom = forceBottom || oldDistance < 120;
    const { data, error } = await db.from('limo_space_messages')
      .select('id,space_id,sender_id,sender_name,text,created_at')
      .eq('space_id', space.id).order('created_at', { ascending:false }).limit(150);
    if (space !== activeSpace || !$('space-messages')) return;
    if (error) {
      root.innerHTML = '<div class="ls-empty"><i class="fa-solid fa-triangle-exclamation"></i>گفتگوی این فضا هنوز آماده نیست.<br>مهاجرت جدید Limo Space را در SQL Editor اجرا کن.<br><small>' + esc(error.message) + '</small></div>';
      return;
    }
    root.replaceChildren();
    const rows = (data || []).reverse();
    if (!rows.length) {
      root.innerHTML = '<div class="ls-empty"><i class="fa-regular fa-comments"></i>هنوز پیامی در این فضا نیست.<br>اولین پیام را ارسال کن.</div>';
    } else {
      rows.forEach(message => appendSpaceMessage(root, message));
    }
    if (wasNearBottom) root.scrollTop = root.scrollHeight;
  }
  async function sendSpaceMessage() {
    const space = activeSpace;
    const input = $('space-message-input');
    const textValue = input?.value.trim();
    if (!space?.id || !user()?.uid) return;
    if (!textValue) return;
    if (textValue.length > 4000) return toast('متن پیام بیش از حد طولانی است.');
    if (!navigator.onLine) return toast('برای ارسال پیام فضای لیمو به اینترنت وصل شو.');
    const button = $('space-send-button');
    if (button) button.disabled = true;
    try {
      const { error } = await db.from('limo_space_messages').insert({
        space_id:space.id, sender_id:user().uid, text:textValue
      });
      if (error) throw error;
      if (input) { input.value = ''; input.style.height = 'auto'; }
      await loadSpaceMessages(true);
    } catch (error) {
      console.error('Limo Space message:', error);
      toast('ارسال پیام انجام نشد: ' + (error?.message || 'خطای سرور'));
    } finally {
      if (button) button.disabled = false;
      input?.focus();
    }
  }
  function handleSpaceMessageKeydown(event) {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      sendSpaceMessage();
    }
  }
  function resizeSpaceComposer(input) {
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 112) + 'px';
  }
  async function loadSpaceTasks(spaceId) {
    const root = $('space-tasks');
    if (!root || !activeSpace || activeSpace.id !== spaceId) return;
    const { data, error } = await db.from('limo_space_tasks').select('*').eq('space_id',spaceId).order('created_at',{ascending:false}).limit(100);
    if (error) { root.innerHTML = '<div class="ls-empty">' + esc(error.message) + '</div>'; return; }
    root.replaceChildren();
    if (!data?.length) { root.innerHTML = '<div class="ls-empty"><i class="fa-solid fa-list-check"></i>هنوز وظیفه‌ای ثبت نشده است.</div>'; return; }
    data.forEach(task => {
      const card = document.createElement('article'); card.className = 'ls-task-card';
      const top = document.createElement('div'); top.className = 'ls-task-top';
      const copy = document.createElement('div'); copy.className = 'ls-task-copy';
      const title = document.createElement('b'); title.textContent = task.title;
      const description = document.createElement('small'); description.textContent = task.description || 'بدون توضیحات';
      copy.append(title,description);
      const select = document.createElement('select');
      [['open','باز'],['doing','در حال انجام'],['done','انجام‌شده']].forEach(([value,label]) => {
        const option = document.createElement('option'); option.value = value; option.textContent = label; option.selected = task.status === value; select.append(option);
      });
      select.addEventListener('change',async()=>{
        const {error:updateError}=await db.from('limo_space_tasks').update({status:select.value,updated_at:new Date().toISOString()}).eq('id',task.id);
        if(updateError) toast(updateError.message);
      });
      top.append(copy,select); card.append(top); root.append(card);
    });
  }
  async function addTask(spaceId) {
    const title = $('task-title')?.value.trim(), description = $('task-desc')?.value.trim() || '';
    if (!title) return toast('عنوان وظیفه را وارد کن.');
    const { error } = await db.from('limo_space_tasks').insert({space_id:spaceId,created_by:user().uid,title,description});
    if (error) return toast('ثبت وظیفه انجام نشد: ' + error.message);
    $('task-title').value = ''; $('task-desc').value = '';
    loadSpaceTasks(spaceId); toast('وظیفه ثبت شد.');
  }
  async function loadSpaceNotes(spaceId) {
    const root = $('space-notes');
    if (!root || !activeSpace || activeSpace.id !== spaceId) return;
    const { data, error } = await db.from('limo_space_notes').select('id,title,body,created_at').eq('space_id',spaceId).order('created_at',{ascending:false}).limit(50);
    if (error) { root.innerHTML = '<div class="ls-empty">' + esc(error.message) + '</div>'; return; }
    root.replaceChildren();
    if (!data?.length) { root.innerHTML = '<div class="ls-empty"><i class="fa-regular fa-note-sticky"></i>هنوز یادداشتی ثبت نشده است.</div>'; return; }
    data.forEach(note => {
      const card = document.createElement('article'); card.className = 'ls-note-card';
      const title = document.createElement('b'); title.textContent = note.title;
      const body = document.createElement('p'); body.textContent = note.body || '';
      const date = document.createElement('small'); date.style.cssText = 'display:block;margin-top:8px;color:var(--muted);font-size:9px'; date.textContent = timeLocal(note.created_at);
      card.append(title,body,date); root.append(card);
    });
  }
  async function addNote(spaceId) {
    const title = $('note-title')?.value.trim(), body = $('note-body')?.value.trim() || '';
    if (!title) return toast('عنوان یادداشت را وارد کن.');
    const { error } = await db.from('limo_space_notes').insert({space_id:spaceId,created_by:user().uid,title,body});
    if (error) return toast('ذخیره یادداشت انجام نشد: ' + error.message);
    $('note-title').value = ''; $('note-body').value = '';
    loadSpaceNotes(spaceId); toast('یادداشت ذخیره شد.');
  }
  async function copySpaceInvite(code) {
    if (!code) return toast('کد دعوت در دسترس نیست.');
    try { await navigator.clipboard.writeText(code); toast('کد دعوت کپی شد.'); }
    catch { toast('کد دعوت: ' + code); }
  }
  // ----------------------------------------------------------------------  // ------------------------- LIMO AI (private, in-browser helpers) -------------------------
  function renderAI() {
    featureHeader('Limo AI · دستیار هوشمند');
    setBody(`<div class="limo-v2-card"><h3>دستیار هوشمند لیمو</h3><p class="limo-v2-muted">لیمو AI با مدل متصل به سرور امن لیمو کار می‌کند. برای پرسش و تولید متن، فقط محتوایی که خودت وارد می‌کنی ارسال می‌شود. برای تحلیل گفتگو نیز فقط تاریخچه‌ای که با انتخاب ابزار مربوط درخواست کرده‌ای خوانده و به سرویس هوش مصنوعی منتقل می‌شود.</p><textarea id="ai-prompt" class="limo-v2-textarea" maxlength="6000" placeholder="هر چیزی می‌خواهی از لیمو بپرس..."></textarea><div class="limo-v2-actions"><button class="limo-v2-btn" onclick="LimoV2.aiAsk()">ارسال به لیمو AI</button><button class="limo-v2-btn secondary" onclick="LimoV2.aiTranslate()">ترجمه به انگلیسی</button></div><div id="ai-status" class="limo-v2-note" role="status" aria-live="polite">آماده دریافت درخواست هستم.</div></div><div class="limo-v2-card"><h3>قابلیت‌ها</h3><div class="limo-v2-note">پاسخ به پرسش‌ها · توضیح امکانات برنامه · نوشتن و بازنویسی · اصلاح لحن · ترجمه · خلاصه‌سازی گفتگو · استخراج کارها و پیگیری‌ها · استخراج لینک‌ها · جستجوی محلی در تاریخچه · آماده‌سازی پیام برای مخاطب با تأیید نهایی.</div><h3>راهنمای گام‌به‌گام</h3><ol class="limo-v2-muted"><li>درخواست را روشن و با جزئیات لازم در کادر وارد کن.</li><li>برای ترجمه، دکمه ترجمه را بزن؛ برای پرسش آزاد، ارسال به لیمو AI را انتخاب کن.</li><li>برای خلاصه و استخراج کارها، ابتدا گفتگوی موردنظر را باز کن و ابزار مناسب را اجرا کن.</li><li>در چت‌ها، دکمه دایره‌ای دستیار را بزن و درخواست را طبیعی بنویس؛ مثلاً «به مامانم پیام بده که الان در جلسه هستم».</li><li>برای ارسال پیام، مخاطب و متن را بررسی و تأیید کن. در صورت ابهام، دستیار از تو سؤال می‌پرسد.</li></ol><h3>حریم خصوصی و محدودیت‌ها</h3><p class="limo-v2-muted">متن درخواست و داده‌های انتخاب‌شده برای تحلیل به سرویس هوش مصنوعی از مسیر تابع امن سرور لیمو فرستاده می‌شوند. محتوای حساس را برای تحلیل انتخاب نکن. ارسال پیام فقط در Limo Chat و به حساب قابل‌دسترسی انجام می‌شود؛ پیامک یا ارسال به برنامه‌های خارجی پشتیبانی نمی‌شود. مدل ممکن است خطا کند؛ پاسخ را پیش از استفاده بررسی کن.</p><h3>سازنده</h3><p class="limo-v2-muted">طراحی و توسعه: امیرمحمد انصاری جبری · پروژه Limo Chat</p></div><div class="limo-v2-card"><h3>ابزارهای هوشمند گفتگو</h3><div class="limo-v2-actions"><button class="limo-v2-btn" onclick="LimoV2.aiSummarize()">خلاصه هوشمند گفتگو</button><button class="limo-v2-btn secondary" onclick="LimoV2.aiTasks()">استخراج هوشمند کارها</button><button class="limo-v2-btn secondary" onclick="LimoV2.aiLinks()">استخراج لینک‌ها</button></div><input id="ai-query" class="limo-v2-input" placeholder="جستجو در پیام‌های همین گفتگو..."><button class="limo-v2-btn secondary" onclick="LimoV2.aiSearch()">جستجوی محلی در تاریخچه</button></div><div class="limo-v2-card"><h3>پاسخ لیمو</h3><textarea id="ai-result" class="limo-v2-textarea" readonly placeholder="پاسخ دستیار اینجا نمایش داده می‌شود..."></textarea><button class="limo-v2-btn secondary" onclick="LimoV2.copyAI()">کپی پاسخ</button></div><div class="limo-v2-note">برای خلاصه‌سازی و استخراج کارها، فقط پیام‌های گفتگوی انتخاب‌شده به سرویس هوش مصنوعی ارسال می‌شوند. محتوای حساس یا گفتگویی را که نباید به سرویس ابری منتقل شود، برای تحلیل انتخاب نکن.</div>`);
  }
  async function getContextMessages() {
    const c=chat();
    if(c.type==='private' && c.id){const {data,error}=await db.from('messages').select('sender_name,text,created_at').eq('chat_id',c.id).order('created_at',{ascending:false}).limit(250);if(error)throw error;return (data||[]).reverse();}
    if(c.type==='global'){const {data,error}=await db.from('global_messages').select('sender_name,text,created_at').order('created_at',{ascending:false}).limit(250);if(error)throw error;return (data||[]).reverse();}
    if(activeRoom){const {data,error}=await db.from('limo_room_messages').select('sender_name,text,created_at').eq('room_id',activeRoom.id).order('created_at',{ascending:false}).limit(250);if(error)throw error;return (data||[]).reverse();}
    throw new Error('ابتدا یک گفتگوی خصوصی، عمومی یا اتاق Limo World را باز کن.');
  }
  async function invokeAI(messages) {
    const {data,error}=await db.functions.invoke('limo-ai',{body:{messages}});
    if(error)throw new Error(error.message||'ارتباط با سرویس هوش مصنوعی ناموفق بود.');
    if(!data?.answer)throw new Error(data?.error||'پاسخ معتبری از مدل دریافت نشد.');
    return String(data.answer);
  }
  async function aiAsk() {
    const prompt=$('ai-prompt')?.value.trim();
    if(!prompt)return toast('ابتدا پرسش خود را بنویس.');
    setAIStatus('لیمو در حال پردازش درخواستت است…',true);
    try{setAI(await invokeAI([{role:'user',content:prompt}]));setAIStatus('پاسخ آماده شد.',false);}
    catch(e){setAI('اتصال هوش مصنوعی انجام نشد: '+(e.message||'خطای نامشخص'));setAIStatus('پردازش ناموفق بود؛ دوباره تلاش کن.',false);}
  }
  async function aiTranslate() {
    const prompt=$('ai-prompt')?.value.trim();
    if(!prompt)return toast('متنی برای ترجمه وارد کن.');
    setAIStatus('در حال ترجمه و پردازش متن…',true);
    try{setAI(await invokeAI([{role:'user',content:'متن زیر را دقیق و روان به انگلیسی ترجمه کن. فقط ترجمه را برگردان:\n\n'+prompt}]));setAIStatus('ترجمه آماده شد.',false);}
    catch(e){setAI('ترجمه انجام نشد: '+(e.message||'خطای نامشخص'));setAIStatus('ترجمه ناموفق بود؛ دوباره تلاش کن.',false);}
  }
  async function aiSummarize() {
    setAIStatus('در حال آماده‌سازی و خلاصه‌سازی پیام‌ها…',true);
    try{
      const rows=await getContextMessages(),last=rows.slice(-80);
      if(!last.length){setAI('پیام قابل خلاصه‌سازی پیدا نشد.');setAIStatus('پیامی برای خلاصه‌سازی وجود ندارد.',false);return;}
      const transcript=last.map(r=>(r.sender_name||'کاربر')+': '+String(r.text||'')).join('\n').slice(-18000);
      setAI(await invokeAI([{role:'user',content:'این گفتگو را به فارسی خلاصه کن. موضوعات اصلی، تصمیم‌ها، پرسش‌های باز و اقدامات بعدی را جداگانه بنویس.\n\n'+transcript}]));
      setAIStatus('خلاصه آماده شد.',false);
    }catch(e){setAI('خلاصه‌سازی انجام نشد: '+(e.message||'خطای نامشخص'));setAIStatus('خلاصه‌سازی ناموفق بود؛ دوباره تلاش کن.',false);}
  }
  function extractTasks(text) {
    const lines=text.split(/\n|(?<=[.!؟])\s+/).map(x=>x.trim()).filter(Boolean);
    const re=/(باید|لطفاً|لطفا|انجام بده|فراموش نکن|یادآوری|مسئولیت|todo|task|please|must|remember|need to)/i;
    return lines.filter(x=>re.test(x)).slice(-25);
  }
  async function aiTasks(){
    setAIStatus('در حال بررسی گفتگو و استخراج کارها…',true);
    try{
      const rows=await getContextMessages();
      const transcript=rows.slice(-80).map(r=>(r.sender_name||'کاربر')+': '+String(r.text||'')).join('\n').slice(-16000);
      if(!transcript.trim()){setAI('پیامی برای بررسی وجود ندارد.');setAIStatus('پیامی برای بررسی وجود ندارد.',false);return;}
      setAI(await invokeAI([{role:'user',content:'از متن گفتگو فقط کارها، مسئول احتمالی، مهلت‌های ذکرشده و موارد نیازمند پیگیری را به فارسی و به شکل فهرست استخراج کن. اگر چیزی مشخص نیست، حدس نزن.\n\n'+transcript}]));
      setAIStatus('استخراج کارها کامل شد.',false);
    }catch(e){setAI('استخراج کارها ناموفق بود: '+(e.message||'خطای نامشخص'));setAIStatus('استخراج کارها ناموفق بود؛ دوباره تلاش کن.',false);}
  }
  async function aiLinks(){try{const rows=await getContextMessages();const links=[...new Set(rows.map(x=>x.text||'').join('\n').match(/https?:\/\/[^\s<>]+/g)||[])];setAI(links.length?links.join('\n'):'لینکی در تاریخچه پیدا نشد.');}catch(e){setAI(e.message);}}
  async function aiSearch(){const q=$('ai-query')?.value.trim();if(!q)return toast('عبارت جستجو را وارد کن.');try{const rows=await getContextMessages();const found=rows.filter(r=>(r.text||'').toLocaleLowerCase().includes(q.toLocaleLowerCase())).slice(-40);setAI(found.length?found.map(r=>`${timeLocal(r.created_at)} · ${r.sender_name||'کاربر'}\n${r.text}`).join('\n\n'):'پیامی مطابق جستجو پیدا نشد.');}catch(e){setAI(e.message);}}
  function aiReply(style){const templates={formal:'سلام، ممنون از پیامتان. بررسی می‌کنم و نتیجه را اطلاع می‌دهم.',friendly:'سلام! ممنون که گفتی، حتماً بررسیش می‌کنم.',short:'حتماً، بررسی می‌کنم.'};setAI(templates[style]||templates.short);}
  function setAI(value){const el=$('ai-result');if(el)el.value=value;}
  function setAIStatus(value,busy){const el=$('ai-status');if(!el)return;el.textContent=value;el.setAttribute('aria-busy',busy?'true':'false');}
  async function copyAI(){try{await navigator.clipboard.writeText($('ai-result')?.value||'');toast('متن کپی شد.');}catch{toast('کپی در این مرورگر در دسترس نیست.');}}

  // ------------------------- LIMO MINI -------------------------
  function renderMini(){
    featureHeader('Limo Mini · ابزارهای داخلی');
    setBody(`<div class="limo-v2-grid">
      <button class="limo-v2-tile" onclick="LimoV2.miniDice()"><i class="fa-solid fa-dice"></i><b>تاس</b><small>تاس تصادفی امن</small></button>
      <button class="limo-v2-tile" onclick="LimoV2.miniCalculator()"><i class="fa-solid fa-calculator"></i><b>ماشین‌حساب</b><small>محاسبات پایه</small></button>
      <button class="limo-v2-tile" onclick="LimoV2.miniText()"><i class="fa-solid fa-align-left"></i><b>ابزار متن</b><small>شمارش حروف و کلمات</small></button>
      <button class="limo-v2-tile" onclick="LimoV2.miniPicker()"><i class="fa-solid fa-shuffle"></i><b>انتخاب‌گر</b><small>انتخاب تصادفی گزینه</small></button>
    </div><div id="mini-workspace" class="limo-v2-card">این نسخه فقط ابزارهای داخلی و ازپیش‌تعریف‌شده دارد؛ اجرای مینی‌اپ ثالث و sandbox مجوزدار هنوز پیاده‌سازی نشده است. ابزارهای داخلی در مرورگر اجرا می‌شوند و داده‌ای به سرور نمی‌فرستند.</div>`);
  }
  function miniDice(){const a=new Uint32Array(1);crypto.getRandomValues(a);const value=(a[0]%6)+1;const root=$('mini-workspace');root.innerHTML=`<h3>تاس لیمو</h3><div class="limo-v2-stat" style="font-size:58px;text-align:center">${['⚀','⚁','⚂','⚃','⚄','⚅'][value-1]}</div><p style="text-align:center">عدد ${value}</p><button class="limo-v2-btn" onclick="LimoV2.miniDice()">پرتاب دوباره</button>`;}
  function miniCalculator(){const root=$('mini-workspace');root.innerHTML=`<h3>ماشین‌حساب امن</h3><input id="mini-expression" class="limo-v2-input" dir="ltr" placeholder="مثلاً (12+8)*3/2"><button class="limo-v2-btn" onclick="LimoV2.calcRun()">محاسبه</button><p id="mini-calc-result" class="limo-v2-stat"></p><small class="limo-v2-muted">عملگرها: + − × ÷ % و پرانتز</small>`;}
  function calcRun(){const raw=$('mini-expression')?.value||'';try{const value=safeArithmetic(raw);$('mini-calc-result').textContent=String(value);}catch{$('mini-calc-result').textContent='عبارت معتبر نیست.';}}
  function safeArithmetic(input){
    const s=input.replace(/\s+/g,'');if(!s||!/^[0-9.+\-*/()%]+$/.test(s))throw new Error('invalid');let i=0;
    function expr(){let v=term();while(s[i]==='+'||s[i]==='-'){const op=s[i++],r=term();v=op==='+'?v+r:v-r;}return v;}
    function term(){let v=factor();while(s[i]==='*'||s[i]==='/'||s[i]==='%'){const op=s[i++],r=factor();if((op==='/'||op==='%')&&r===0)throw new Error('zero');v=op==='*'?v*r:op==='/'?v/r:v%r;}return v;}
    function factor(){if(s[i]==='+'){i++;return factor();}if(s[i]==='-'){i++;return -factor();}if(s[i]==='('){i++;const v=expr();if(s[i++]!==')')throw new Error('paren');return v;}const start=i;while(/[0-9.]/.test(s[i]||''))i++;if(start===i)throw new Error('number');const n=Number(s.slice(start,i));if(!Number.isFinite(n))throw new Error('nan');return n;}
    const result=expr();if(i!==s.length||!Number.isFinite(result))throw new Error('tail');return Math.round(result*1e10)/1e10;
  }
  function miniText(){const root=$('mini-workspace');root.innerHTML=`<h3>شمارش متن</h3><textarea id="mini-text-input" class="limo-v2-textarea" oninput="LimoV2.textStats()" placeholder="متن را وارد کن..."></textarea><div id="mini-text-stats" class="limo-v2-note">۰ حرف · ۰ کلمه · ۰ خط</div>`;}
  function textStats(){const v=$('mini-text-input')?.value||'';const words=v.trim()?v.trim().split(/\s+/u).length:0;const lines=v? v.split(/\r?\n/).length:0;$('mini-text-stats').textContent=`${v.length.toLocaleString()} حرف · ${words.toLocaleString()} کلمه · ${lines.toLocaleString()} خط`;}
  function miniPicker(){const root=$('mini-workspace');root.innerHTML=`<h3>انتخاب‌گر تصادفی</h3><textarea id="mini-options" class="limo-v2-textarea" placeholder="هر گزینه را در یک خط بنویس"></textarea><button class="limo-v2-btn" onclick="LimoV2.pickOption()">انتخاب کن</button><div id="mini-picked" class="limo-v2-stat"></div>`;}
  function pickOption(){const lines=($('mini-options')?.value||'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean);if(!lines.length)return toast('ابتدا چند گزینه وارد کن.');const a=new Uint32Array(1);crypto.getRandomValues(a);$('mini-picked').textContent=lines[a[0]%lines.length];}

  // ------------------------- SCHEDULED MESSAGES -------------------------
  function renderSchedule(){
    featureHeader('Limo Time Capsule · پیام زمان‌دار');
    const c=chat();let targetType='global',targetId='';
    if(activeRoom?.id){targetType='room';targetId=activeRoom.id;}
    else if(c.type==='private'&&c.id){targetType='private';targetId=c.id;}
    else {targetType='global';targetId='';}
    const defaultAt=new Date(Date.now()+3600000);defaultAt.setMinutes(defaultAt.getMinutes()-defaultAt.getTimezoneOffset());
    setBody(`<div class="limo-v2-card"><h3>ارسال در آینده</h3><p class="limo-v2-muted">پیام‌های زمان‌بندی‌شده توسط زمان‌بند امن سمت سرور و بدون نیاز به بازبودن برنامه ارسال می‌شوند.</p><input type="hidden" id="schedule-type" value="${targetType}"><input type="hidden" id="schedule-id" value="${targetId}"><div class="limo-v2-note">مقصد انتخاب‌شده: ${targetType==='global'?'گفتگوی عمومی':targetType==='room'?'اتاق جاری Limo World':targetType==='private'?'گفتگوی خصوصی جاری':'ابتدا یک گفتگو باز کن'}</div><textarea id="schedule-body" class="limo-v2-textarea" maxlength="10000" placeholder="متن پیام..."></textarea><label class="limo-v2-muted">تاریخ و ساعت محلی</label><input id="schedule-time" type="datetime-local" class="limo-v2-input" value="${defaultAt.toISOString().slice(0,16)}"><button class="limo-v2-btn" onclick="LimoV2.saveScheduled()">ثبت پیام زمان‌دار</button></div><div class="limo-v2-card"><h3>پیام‌های زمان‌بندی‌شده من</h3><div id="schedule-list">در حال بارگذاری...</div></div>`);
    loadScheduled();
  }
  async function saveScheduled(){
    const type=$('schedule-type')?.value,id=$('schedule-id')?.value||null,body=$('schedule-body')?.value.trim(),raw=$('schedule-time')?.value;
    if(!body)return toast('متن پیام را وارد کن.');if(type!=='global'&&!id)return toast('برای پیام زمان‌دار ابتدا یک گفتگوی خصوصی یا اتاق عمومی باز کن.');if(!raw)return toast('زمان ارسال را تعیین کن.');
    const date=new Date(raw);if(Number.isNaN(date.getTime())||date.getTime()<Date.now()+15000)return toast('زمان ارسال باید حداقل ۱۵ ثانیه بعد باشد.');
    const {error}=await db.from('limo_scheduled_messages').insert({user_id:user().uid,destination_type:type,destination_id:type==='global'?null:id,body,scheduled_at:date.toISOString()});
    if(error)return toast(`ثبت پیام زمان‌دار ناموفق بود: ${error.message}`);$('schedule-body').value='';toast('پیام برای ارسال زمان‌بندی شد.');loadScheduled();
  }
  async function loadScheduled(){const root=$('schedule-list');if(!root)return;const {data,error}=await db.from('limo_scheduled_messages').select('id,destination_type,body,scheduled_at,status,last_error').order('scheduled_at',{ascending:false}).limit(50);if(error){root.textContent=error.message;return;}root.replaceChildren();if(!data?.length){root.textContent='پیام زمان‌بندی‌شده‌ای وجود ندارد.';return;}data.forEach(row=>{const card=document.createElement('div');card.className='limo-v2-note';const text=document.createElement('div');text.textContent=`${row.body}\n${timeLocal(row.scheduled_at)} · ${row.status}`;card.append(text);if(row.status==='pending'){const cancel=document.createElement('button');cancel.className='limo-v2-btn danger';cancel.textContent='لغو';cancel.onclick=async()=>{const {error}=await db.from('limo_scheduled_messages').update({status:'cancelled'}).eq('id',row.id);if(error)toast(error.message);else loadScheduled();};card.append(cancel);}if(row.last_error){const e=document.createElement('small');e.textContent=row.last_error;card.append(e);}root.append(card);});}

  
  const VOICE_MAX_BYTES=200*1024,VOICE_STOP_AT_BYTES=156*1024,VOICE_MAX_DURATION_MS=180000;
  function createVoiceCapture(stream){
    const mimeType=['audio/webm;codecs=opus','audio/ogg;codecs=opus','audio/mp4','audio/webm','audio/ogg'].find(t=>MediaRecorder.isTypeSupported?.(t))||'';
    const options={audioBitsPerSecond:6400};if(mimeType)options.mimeType=mimeType;
    let recorder;try{recorder=new MediaRecorder(stream,options);}catch(error){console.warn('Low bitrate recorder options unavailable; byte guard remains active.',error);recorder=new MediaRecorder(stream,mimeType?{mimeType}:undefined);}
    const chunks=[];let totalBytes=0,sizeLimitReached=false,recorderError=null;
    recorder.addEventListener('dataavailable',event=>{if(!event.data?.size)return;chunks.push(event.data);totalBytes+=event.data.size;if(totalBytes>=VOICE_STOP_AT_BYTES&&recorder.state==='recording'){sizeLimitReached=true;try{recorder.stop();}catch(error){console.warn('Voice byte-limit stop:',error);}}});
    recorder.addEventListener('error',event=>{recorderError=event.error||new Error('خطای ضبط صدا رخ داد.');});
    return {recorder,chunks,mimeType,get sizeLimitReached(){return sizeLimitReached;},get error(){return recorderError;}};
  }
  function voiceFileExtension(type){const mime=String(type||'').split(';')[0].toLowerCase();if(mime==='audio/mp4')return'm4a';if(mime==='audio/ogg')return'ogg';if(mime==='audio/aac')return'aac';if(mime==='audio/mpeg')return'mp3';return'webm';}
  function voiceBlob(capture){return new Blob(capture.chunks,{type:capture.recorder.mimeType||capture.mimeType||'audio/webm'});}
  // ------------------------- VOICE NOTES FOR PRIVATE/GLOBAL CHAT -------------------------
  async function startMainVoiceNote(){
    const c=chat(),me=user();if(!me?.uid||!c.id||!['private','global'].includes(c.type))return toast('برای ضبط ویس، گفتگوی خصوصی یا عمومی را باز کن.');
    if(mainRecorder||mainVoiceStarting)return;
    if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)return toast('ضبط صدا در این مرورگر پشتیبانی نمی‌شود.');
    let stream=null;mainVoiceStarting=true;
    try{
      stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
      mainRecordingStream=stream;const capture=createVoiceCapture(stream),recorder=capture.recorder;mainRecorder=recorder;
      let uploadedPath=null,completed=false,maxDurationTimer=null;
      const finish=async()=>{
        if(completed)return;completed=true;if(maxDurationTimer)clearTimeout(maxDurationTimer);
        if(mainRecordingStream===stream)mainRecordingStream=null;stream.getTracks().forEach(track=>track.stop());
        try{
          if(capture.error)throw capture.error;const blob=voiceBlob(capture);
          if(!blob.size)throw new Error('صدایی ضبط نشد؛ میکروفون را بررسی کن.');
          if(blob.size>VOICE_MAX_BYTES)throw new Error('حجم ویس بیشتر از ۲۰۰ کیلوبایت شد؛ کوتاه‌تر ضبط کن.');
          const active=chat();if(active.id!==c.id||active.type!==c.type)throw new Error('گفتگوی مقصد هنگام ضبط تغییر کرده است؛ ویس ارسال نشد.');
          const ext=voiceFileExtension(blob.type),mime=(blob.type||capture.mimeType||'audio/webm').split(';')[0];
          uploadedPath=(c.type==='global'?'global':c.id)+'/'+me.uid+'/'+crypto.randomUUID()+'.'+ext;
          const upload=await db.storage.from('chat-media').upload(uploadedPath,blob,{contentType:mime,upsert:false});if(upload.error)throw upload.error;
          const table=c.type==='global'?'global_messages':'messages';
          const payload={sender_id:me.uid,sender_name:prefs().anonymous?'کاربر ناشناس':(me.displayName||me.username),text:'',attachment_path:uploadedPath,attachment_type:'audio',attachment_name:'پیام صوتی',attachment_size:blob.size};
          if(c.type==='private')payload.chat_id=c.id;
          payload.expires_in_seconds=Number($('limo-expiry-select')?.value||0);payload.client_message_id=crypto.randomUUID();
          const {data:voiceRow,error}=await db.from(table).insert(payload).select('id').single();if(error)throw error;
          uploadedPath=null;window.requestPushDelivery?.(voiceRow?.id,table);await core.refreshMessages?.(c.id);
          toast(capture.sizeLimitReached?'ویس فشرده تا سقف حجم ارسال شد.':'ویس فشرده ارسال شد.');
        }catch(error){if(uploadedPath)await db.storage.from('chat-media').remove([uploadedPath]).catch(()=>{});console.error('Voice message upload/send failed:',error);toast('ارسال ویس ناموفق بود: '+(error?.message||'خطای شبکه یا دسترسی'));}
        finally{if(mainRecorder===recorder)mainRecorder=null;$('voice-record-button')?.classList.remove('recording');window.setComposerRecordingUI?.(false);}
      };
      recorder.addEventListener('stop',()=>{void finish();},{once:true});
      maxDurationTimer=setTimeout(()=>{if(recorder.state==='recording'){recorder.stop();toast('ضبط به سقف ۳ دقیقه رسید؛ ویس ارسال می‌شود.');}},VOICE_MAX_DURATION_MS);
      mainRecordingStartedAt=Date.now();recorder.start(250);mainVoiceStarting=false;$('voice-record-button')?.classList.add('recording');window.setComposerRecordingUI?.(true);
      toast('در حال ضبط ویس؛ با رهاکردن دکمه ارسال می‌شود. سقف فایل ۲۰۰ کیلوبایت است.');
    }catch(error){mainVoiceStarting=false;stream?.getTracks?.().forEach(track=>track.stop());if(mainRecordingStream===stream)mainRecordingStream=null;mainRecorder=null;console.error('Voice recording start failed:',error);toast('شروع ضبط ویس ناموفق بود: '+(error?.message||'دسترسی میکروفون را بررسی کن.'));window.setComposerRecordingUI?.(false);}
  }



  // ------------------------- PROFILE STORIES AND POSTS -------------------------
  const PROFILE_CONTENT_BUCKET='limo-profile-content';
  let profileStoryRows=[],profilePostRows=[],profileInteractionRows=[],profileInteractionProfiles=new Map(),profileContentChannel=null,profileSocialChannel=null,profileContentEpoch=0,profileStoryTimer=null,profileStoryIndex=0;
  const profileComposerObjectUrls={story:null,post:null};
  async function profileContentMediaUrl(path,expiresAt){
    if(!path)return '';
    const remaining=expiresAt?Math.min(3600,Math.floor((Date.parse(expiresAt)-Date.now())/1000)-1):3600;
    if(!Number.isFinite(remaining)||remaining<1)return '';
    const {data,error}=await db.storage.from(PROFILE_CONTENT_BUCKET).createSignedUrl(path,remaining);
    if(error)throw error;
    return data?.signedUrl||'';
  }
  function profileContentDate(value){try{return new Date(value).toLocaleString(prefs().locale==='en'?'en-GB':prefs().locale==='ar'?'ar':'fa-IR');}catch{return '—';}}
  async function compressProfileContentImage(file){
    if(!file||!/^image\/(jpeg|png|webp)$/i.test(file.type))throw new Error('فقط تصویر JPG، PNG یا WebP قابل انتشار است.');
    if(file.size>8*1024*1024)throw new Error('حجم تصویر اولیه باید کمتر از ۸ مگابایت باشد.');
    let bitmap,objectUrl='';
    try{
      if(typeof createImageBitmap==='function')bitmap=await createImageBitmap(file);
      else{objectUrl=URL.createObjectURL(file);bitmap=await new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>reject(new Error('خواندن تصویر ممکن نشد.'));image.src=objectUrl;});}
    }catch{if(objectUrl)URL.revokeObjectURL(objectUrl);throw new Error('فایل تصویر معتبر نیست یا قابل خواندن نیست.');}
    try{
      for(const maxSide of [1600,1280,1080,900,720,560]){
        const scale=Math.min(1,maxSide/Math.max(bitmap.width,bitmap.height));
        const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
        const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)throw new Error('پردازش تصویر در این مرورگر پشتیبانی نمی‌شود.');
        ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
        for(const quality of [.84,.76,.68,.60,.52,.44]){const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',quality));if(blob&&blob.size<=500*1024)return blob;}
      }
      throw new Error('تصویر به سقف ۵۰۰ کیلوبایت نرسید؛ تصویر کوچک‌تری انتخاب کن.');
    }finally{bitmap.close?.();if(objectUrl)URL.revokeObjectURL(objectUrl);}
  }
  function clearProfileComposerImage(type){
    if(!['story','post'].includes(type))return;
    if(profileComposerObjectUrls[type]){URL.revokeObjectURL(profileComposerObjectUrls[type]);profileComposerObjectUrls[type]=null;}
    const input=$('profile-'+type+'-image');if(input)input.value='';
    const preview=$('profile-'+type+'-preview');if(preview){preview.hidden=true;const image=preview.querySelector('img');if(image)image.removeAttribute('src');}
    updateProfileComposerUI(type);
  }
  function updateProfileComposerUI(type){
    if(!['story','post'].includes(type))return;
    const story=type==='story',max=story?500:3000;
    const text=$('profile-'+type+'-text'),fileInput=$('profile-'+type+'-image');
    const file=fileInput?.files?.[0]||null,body=text?.value||'';
    const count=$('profile-'+type+'-counter');
    if(count)count.textContent=body.length.toLocaleString('fa-IR')+' / '+max.toLocaleString('fa-IR');
    if(file){
      if(!/^image\/(jpeg|png|webp)$/i.test(file.type)||file.size>8*1024*1024){
        if(profileComposerObjectUrls[type]){URL.revokeObjectURL(profileComposerObjectUrls[type]);profileComposerObjectUrls[type]=null;}
        if(fileInput)fileInput.value='';
        profileContentStatus('تصویر باید JPG، PNG یا WebP و حداکثر ۸ مگابایت باشد.',true);
        const preview=$('profile-'+type+'-preview');if(preview)preview.hidden=true;
      }else{
        if(profileComposerObjectUrls[type])URL.revokeObjectURL(profileComposerObjectUrls[type]);
        profileComposerObjectUrls[type]=URL.createObjectURL(file);
        const preview=$('profile-'+type+'-preview'),image=$('profile-'+type+'-preview-image');
        if(preview)preview.hidden=false;
        if(image)image.src=profileComposerObjectUrls[type];
        const name=$('profile-'+type+'-preview-name'),size=$('profile-'+type+'-preview-size');
        if(name)name.textContent=file.name||'تصویر انتخاب‌شده';
        if(size)size.textContent=(file.size/1024).toLocaleString('fa-IR',{maximumFractionDigits:0})+' کیلوبایت · پس از فشرده‌سازی حداکثر ۵۰۰ کیلوبایت';
      }
    }else{
      if(profileComposerObjectUrls[type]){URL.revokeObjectURL(profileComposerObjectUrls[type]);profileComposerObjectUrls[type]=null;}
      const preview=$('profile-'+type+'-preview');if(preview)preview.hidden=true;
    }
    const publish=$('profile-'+type+'-publish');
    if(publish)publish.disabled=!(body.trim()||(fileInput?.files?.length));
  }
  function profileContentStatus(message,isError=false){
    const node=$('profile-content-status');if(!node)return;node.textContent=message;node.classList.toggle('is-error',!!isError);node.hidden=false;
  }
  function closeProfileStoryViewer(){
    clearTimeout(profileStoryTimer);profileStoryTimer=null;
    const viewer=$('profile-story-viewer');if(viewer){viewer.hidden=true;viewer.setAttribute('aria-hidden','true');}
    const progress=$('profile-story-progress');if(progress)progress.style.animationPlayState='paused';
  }
  function advanceProfileStory(step=1){
    const nextIndex=profileStoryIndex+step;
    if(nextIndex<0)return;
    if(nextIndex>=profileStoryRows.length){closeProfileStoryViewer();return;}
    const next=profileStoryRows[nextIndex];if(next)void openProfileStory(next.id);
  }
  function pauseProfileStory(){
    if(!profileStoryTimer)return;
    clearTimeout(profileStoryTimer);profileStoryTimer=null;
    const progress=$('profile-story-progress');if(progress)progress.style.animationPlayState='paused';
  }
  function resumeProfileStory(){
    const viewer=$('profile-story-viewer');if(!viewer||viewer.hidden)return;
    const progress=$('profile-story-progress');if(progress)progress.style.animationPlayState='running';
    clearTimeout(profileStoryTimer);profileStoryTimer=setTimeout(()=>advanceProfileStory(1),8000);
  }
  async function openProfileStory(id){
    const index=profileStoryRows.findIndex(row=>row.id===id);if(index<0)return;profileStoryIndex=index;
    const storyRow=profileStoryRows[index],viewerId=user()?.uid;
    if(storyRow?.user_id&&viewerId&&storyRow.user_id!==viewerId&&storyRow.visibility==='public'){
      void db.from('limo_profile_content_interactions').insert({content_id:storyRow.id,user_id:viewerId,interaction_type:'view',body:null}).then(({error})=>{if(error&&error.code!=='23505')console.warn('Story view tracking:',error.message);});
    }
    const viewer=$('profile-story-viewer');if(!viewer)return;document.body.append(viewer);viewer.hidden=false;viewer.setAttribute('aria-hidden','false');
    const media=$('profile-story-media'),caption=$('profile-story-caption'),date=$('profile-story-date'),owner=$('profile-story-owner');
    const row=profileStoryRows[index];
    if(media)media.replaceChildren();
    if(caption){caption.textContent=row.media_path?(row.body||''):'';caption.hidden=!(row.media_path&&row.body);}
    if(date)date.textContent=profileContentDate(row.created_at);
    if(owner)owner.textContent=row.user_id===user()?.uid?'استوری من':(row.owner_name||'استوری کاربر');
    if(row.media_path&&media){const image=document.createElement('img');image.alt='استوری';image.loading='eager';media.append(image);try{image.src=await profileContentMediaUrl(row.media_path,row.expires_at);}catch{media.textContent='تصویر استوری بارگذاری نشد.';}}
    else if(media){const quote=document.createElement('div');quote.className='profile-story-text';quote.textContent=row.body||'استوری';media.append(quote);}
    const remove=$('profile-story-delete');if(remove)remove.hidden=row.user_id!==user()?.uid;
    const viewCount=$('profile-story-views');
    updateProfileStoryViewMetric();
    const previous=$('profile-story-step-prev'),next=$('profile-story-step-next');
    if(previous)previous.disabled=index===0;
    if(next)next.disabled=index===profileStoryRows.length-1;
    const progress=$('profile-story-progress');
    if(progress){progress.style.animation='none';progress.style.animationPlayState='running';void progress.offsetWidth;progress.style.animation='profileStoryProgress 8s linear forwards';}
    clearTimeout(profileStoryTimer);profileStoryTimer=setTimeout(()=>advanceProfileStory(1),8000);
  }
  async function openStoryForUser(ownerId,storyId){
    if(!ownerId||!storyId)return toast('استوری پیدا نشد.');
    const {data,error}=await db.from('limo_profile_content')
      .select('id,user_id,content_type,body,media_path,media_type,visibility,expires_at,created_at')
      .eq('user_id',ownerId).eq('content_type','story').gt('expires_at',new Date().toISOString())
      .order('created_at',{ascending:false}).limit(30);
    if(error)return toast('دریافت استوری ناموفق بود: '+error.message);
    profileStoryRows=data||[];
    if(!profileStoryRows.some(row=>row.id===storyId))return toast('این استوری دیگر در دسترس نیست یا حذف شده است.');
    try{await refreshProfileInteractions();}catch(error){console.warn('Story audience count unavailable:',error.message);}
    await openProfileStory(storyId);
  }
  function renderProfileStoryList(rootId,canAdd){
    const root=$(rootId);if(!root)return;root.replaceChildren();
    if(canAdd){const add=document.createElement('button');add.type='button';add.className='profile-story-add';add.innerHTML='<span class="profile-story-add-icon"><i class="fa-solid fa-plus"></i></span><b>افزودن استوری</b>';add.onclick=()=>{$('profile-story-composer').hidden=!$('profile-story-composer').hidden;};root.append(add);}
    if(!profileStoryRows.length){const empty=document.createElement('span');empty.className='profile-story-empty';empty.textContent=canAdd?'استوری فعالی نداری؛ استوری‌ها پس از ۲۴ ساعت از نمایش خارج می‌شوند.':'استوری فعالی منتشر نشده است.';root.append(empty);return;}
    profileStoryRows.forEach(row=>{
      const button=document.createElement('button');button.type='button';button.className='profile-story-item';
      const ring=document.createElement('span');ring.className='profile-story-ring';
      if(row.media_path){const image=document.createElement('img');image.alt='استوری';ring.append(image);profileContentMediaUrl(row.media_path,row.expires_at).then(url=>{if(image.isConnected)image.src=url;}).catch(()=>{image.alt='تصویر در دسترس نیست';});}
      else{const text=document.createElement('span');text.className='profile-story-initial';text.textContent=(row.body||'ل').slice(0,1);ring.append(text);}
      const label=document.createElement('b');label.textContent=row.user_id===user()?.uid?'استوری من':(row.owner_name||'استوری');
      button.append(ring,label);button.onclick=()=>void openProfileStory(row.id);root.append(button);
    });
  }
  function profileInteractionsFor(contentId,type){
    return profileInteractionRows.filter(item=>item.content_id===contentId&&(!type||item.interaction_type===type));
  }
  async function toggleProfilePostLike(row){
    const me=user();if(!me?.uid||!row?.id||row.user_id===me.uid)return;
    const existing=profileInteractionsFor(row.id,'like').find(item=>item.user_id===me.uid);
    try{
      if(existing){
        const {error}=await db.from('limo_profile_content_interactions').delete().eq('id',existing.id).eq('user_id',me.uid);
        if(error)throw error;
      }else{
        const {error}=await db.from('limo_profile_content_interactions').insert({content_id:row.id,user_id:me.uid,interaction_type:'like',body:null});
        if(error&&error.code!=='23505')throw error;
      }
      await refreshProfileInteractions();
      const root=$('profile-posts-list')||$('limo-public-posts');
      if(root)await renderProfilePostList(root.id,root.id==='profile-posts-list');
    }catch(error){toast('ثبت پسند ناموفق بود: '+(error?.message||'خطای نامشخص'));}
  }
  async function submitProfilePostComment(row,textarea,button){
    const me=user(),body=String(textarea?.value||'').trim();
    if(!me?.uid||!row?.id)return;
    if(!body)return toast('متن دیدگاه را بنویس.');
    if(body.length>1000)return toast('دیدگاه حداکثر ۱۰۰۰ نویسه است.');
    if(button){button.disabled=true;button.textContent='در حال ارسال…';}
    try{
      const {error}=await db.from('limo_profile_content_interactions').insert({content_id:row.id,user_id:me.uid,interaction_type:'comment',body});
      if(error)throw error;
      textarea.value='';
      await refreshProfileInteractions();
      const root=$('profile-posts-list')||$('limo-public-posts');
      if(root)await renderProfilePostList(root.id,root.id==='profile-posts-list');
    }catch(error){toast('ارسال دیدگاه ناموفق بود: '+(error?.message||'خطای نامشخص'));}
    finally{if(button){button.disabled=false;button.textContent='ارسال';}}
  }
  async function refreshProfileInteractions(){
    const ids=[...profileStoryRows,...profilePostRows].map(row=>row.id).filter(Boolean);
    if(!ids.length){profileInteractionRows=[];return;}
    const {data,error}=await db.from('limo_profile_content_interactions')
      .select('id,content_id,user_id,interaction_type,body,created_at')
      .in('content_id',ids).order('created_at',{ascending:true}).limit(1200);
    if(error)throw error;
    profileInteractionRows=data||[];
    profileInteractionProfiles=new Map();
    const profileIds=[...new Set(profileInteractionRows.filter(item=>item.interaction_type==='comment').map(item=>item.user_id).filter(Boolean))];
    if(profileIds.length){
      try{
        const profiles=await db.from('profiles').select('id,display_name,username').in('id',profileIds);
        if(!profiles.error)profileInteractionProfiles=new Map((profiles.data||[]).map(profile=>[profile.id,profile]));
        else console.warn('Profile comment identities unavailable:',profiles.error.message);
      }catch(profileError){console.warn('Profile comment identities unavailable:',profileError.message);}
    }
  }
  function updateProfileStoryViewMetric(){
    const row=profileStoryRows[profileStoryIndex],node=$('profile-story-views');if(!row||!node)return;
    const me=user(),own=row.user_id===me?.uid;
    const views=profileInteractionsFor(row.id,'view');
    const pendingLocalView=!own&&!views.some(item=>item.user_id===me?.uid);
    node.textContent='بازدید '+(views.length+(pendingLocalView?1:0)).toLocaleString('fa-IR');
  }
  function watchProfileSocialInteractions(){
    const me=user();if(!me?.uid)return;
    if(profileSocialChannel){void db.removeChannel(profileSocialChannel);profileSocialChannel=null;}
    profileSocialChannel=db.channel('limo-profile-social-'+me.uid)
      .on('postgres_changes',{event:'*',schema:'public',table:'limo_profile_content_interactions'},async()=>{
        try{
          await refreshProfileInteractions();
          const root=$('profile-posts-list')||$('limo-public-posts');
          if(root)await renderProfilePostList(root.id,root.id==='profile-posts-list');
          updateProfileStoryViewMetric();
        }catch(error){console.warn('Profile social realtime refresh:',error.message);}
      }).subscribe(status=>{if(status==='CHANNEL_ERROR'||status==='TIMED_OUT')console.warn('Profile social realtime status:',status);});
  }
  async function renderProfilePostList(rootId,canDelete){
    const root=$(rootId);if(!root)return;root.replaceChildren();
    if(!profilePostRows.length){const empty=document.createElement('div');empty.className='profile-content-empty';empty.textContent=canDelete?'هنوز پستی منتشر نکرده‌ای.':'هنوز پستی منتشر نشده است.';root.append(empty);return;}
    for(const row of profilePostRows){
      const card=document.createElement('article');card.className='profile-post-card';
      const head=document.createElement('div');head.className='profile-post-head';
      const author=document.createElement('div');author.className='profile-post-author';
      const avatar=document.createElement('span');avatar.className='profile-post-avatar';avatar.textContent=(row.user_id===user()?.uid?'ش':(row.owner_name||'ل')).trim().slice(0,1)||'ل';
      const identity=document.createElement('span');identity.className='profile-post-identity';
      const title=document.createElement('b');title.textContent=row.user_id===user()?.uid?'شما':(row.owner_name||'کاربر لیمو');
      const subtitle=document.createElement('small');subtitle.textContent='پست پروفایل';
      identity.append(title,subtitle);author.append(avatar,identity);
      const date=document.createElement('small');date.className='profile-post-date';date.textContent=profileContentDate(row.created_at);
      head.append(author,date);card.append(head);
      if(row.body){const body=document.createElement('p');body.className='profile-post-body';body.textContent=row.body;card.append(body);}
      if(row.media_path){
        const image=document.createElement('img');image.className='profile-post-image';image.alt='تصویر پست';image.loading='lazy';image.decoding='async';
        image.addEventListener('error',()=>{image.alt='تصویر پست در دسترس نیست';image.classList.add('is-unavailable');});
        card.append(image);
        profileContentMediaUrl(row.media_path).then(url=>{if(image.isConnected&&url)image.src=url;}).catch(()=>{image.alt='تصویر پست در دسترس نیست';image.classList.add('is-unavailable');});
      }
      const foot=document.createElement('div');foot.className='profile-post-foot';
      const visibility=document.createElement('span');visibility.className='profile-post-visibility';
      visibility.innerHTML=row.visibility==='public'?'<i class="fa-solid fa-earth-americas"></i> عمومی':'<i class="fa-solid fa-lock"></i> فقط من';
      const likes=profileInteractionsFor(row.id,'like'),comments=profileInteractionsFor(row.id,'comment'),me=user();
      const liked=!!likes.find(item=>item.user_id===me?.uid);
      const social=document.createElement('div');social.className='profile-post-social';
      const like=document.createElement('button');like.type='button';like.className='profile-post-like'+(liked?' is-liked':'');like.setAttribute('aria-pressed',String(liked));like.innerHTML='<i class="fa-'+(liked?'solid':'regular')+' fa-heart"></i><span>'+likes.length.toLocaleString('fa-IR')+'</span>';like.title=liked?'برداشتن پسند':'پسندیدن پست';
      if(row.user_id===me?.uid){like.disabled=true;like.title='پسندیدن پست خودت ممکن نیست';}
      like.onclick=()=>void toggleProfilePostLike(row);
      const commentToggle=document.createElement('button');commentToggle.type='button';commentToggle.className='profile-post-comment-toggle';commentToggle.innerHTML='<i class="fa-regular fa-comment"></i><span>'+comments.length.toLocaleString('fa-IR')+'</span>';commentToggle.title='دیدگاه‌ها';
      social.append(like,commentToggle);foot.append(visibility,social);
      if(canDelete&&row.user_id===me?.uid){const remove=document.createElement('button');remove.type='button';remove.className='profile-content-delete';remove.innerHTML='<i class="fa-solid fa-trash-can"></i> حذف پست';remove.onclick=()=>void deleteProfileContent(row);foot.append(remove);}
      card.append(foot);
      const commentPanel=document.createElement('div');commentPanel.className='profile-post-comments';commentPanel.hidden=true;
      const commentList=document.createElement('div');commentList.className='profile-post-comment-list';
      comments.slice(-8).forEach(item=>{
        const comment=document.createElement('div');comment.className='profile-post-comment';
        const commentAuthor=document.createElement('b');
        const authorProfile=profileInteractionProfiles.get(item.user_id);
        commentAuthor.textContent=item.user_id===row.user_id?'صاحب پست':item.user_id===me?.uid?'شما':(authorProfile?.display_name||authorProfile?.username||'کاربر');
        const commentBody=document.createElement('p');commentBody.textContent=item.body||'';
        comment.append(commentAuthor,commentBody);
        if(item.user_id===me?.uid||row.user_id===me?.uid){
          const removeComment=document.createElement('button');removeComment.type='button';removeComment.className='profile-comment-delete';removeComment.textContent='حذف';
          removeComment.onclick=async()=>{try{const {error}=await db.from('limo_profile_content_interactions').delete().eq('id',item.id);if(error)throw error;await refreshProfileInteractions();const target=$('profile-posts-list')||$('limo-public-posts');if(target)await renderProfilePostList(target.id,target.id==='profile-posts-list');}catch(error){toast('حذف دیدگاه ناموفق بود: '+(error?.message||''));}};
          comment.append(removeComment);
        }
        commentList.append(comment);
      });
      if(!comments.length){const emptyComment=document.createElement('small');emptyComment.className='profile-comments-empty';emptyComment.textContent='هنوز دیدگاهی ثبت نشده است.';commentList.append(emptyComment);}
      const form=document.createElement('form');form.className='profile-post-comment-form';
      const textarea=document.createElement('textarea');textarea.rows=1;textarea.maxLength=1000;textarea.placeholder='دیدگاه خود را بنویسید…';textarea.setAttribute('aria-label','متن دیدگاه');
      const submit=document.createElement('button');submit.type='submit';submit.textContent='ارسال';
      form.append(textarea,submit);
      if(row.user_id===me?.uid)form.hidden=true;
      form.addEventListener('submit',event=>{event.preventDefault();void submitProfilePostComment(row,textarea,submit);});
      commentPanel.append(commentList,form);commentToggle.onclick=()=>{commentPanel.hidden=!commentPanel.hidden;if(!commentPanel.hidden)textarea.focus();};
      card.append(commentPanel);root.append(card);
    }
  }
  async function loadProfileContent(ownerId,canManage,storyRoot,postRoot){
    if(!ownerId)return;const epoch=++profileContentEpoch,now=new Date().toISOString();
    if(canManage){
      const expired=await db.from('limo_profile_content').delete().eq('user_id',ownerId).eq('content_type','story').lte('expires_at',now).select('media_path');
      if(!expired.error){const paths=(expired.data||[]).map(row=>row.media_path).filter(Boolean);if(paths.length){const {error:removeError}=await db.storage.from(PROFILE_CONTENT_BUCKET).remove(paths);if(removeError)console.warn('Expired story media cleanup:',removeError);}}
    }
    const [stories,posts]=await Promise.all([
      db.from('limo_profile_content').select('id,user_id,content_type,body,media_path,media_type,visibility,expires_at,created_at').eq('user_id',ownerId).eq('content_type','story').gt('expires_at',now).order('created_at',{ascending:false}).limit(30),
      db.from('limo_profile_content').select('id,user_id,content_type,body,media_path,media_type,visibility,expires_at,created_at').eq('user_id',ownerId).eq('content_type','post').order('created_at',{ascending:false}).limit(50)
    ]);
    if(epoch!==profileContentEpoch)return;
    if(stories.error||posts.error){
      const error=stories.error||posts.error,message=/limo_profile_content|relation|does not exist/i.test(error.message||'')?'برای فعال‌سازی استوری و پست، Migration نسخه ۲.۲۲.۶ را اجرا کن.':'بارگذاری استوری و پست ناموفق بود: '+error.message;
      const status=$('profile-content-status');if(status){status.textContent=message;status.classList.add('is-error');status.hidden=false;}else{const root=$(storyRoot);if(root)root.textContent=message;}return;
    }
    profileStoryRows=stories.data||[];profilePostRows=posts.data||[];
    try{await refreshProfileInteractions();}catch(error){profileInteractionRows=[];console.warn('Profile social interactions unavailable:',error.message);}
    renderProfileStoryList(storyRoot,canManage);await renderProfilePostList(postRoot,canManage);
  }
  async function saveProfileContent(type){
    if(!['story','post'].includes(type))return;
    const story=type==='story',body=$('profile-'+type+'-text')?.value.trim()||'',file=$('profile-'+type+'-image')?.files?.[0]||null;
    const visibility=$('profile-'+type+'-visibility')?.value==='private'?'private':'public';
    if(!body&&!file)return profileContentStatus('متن یا تصویر برای انتشار انتخاب کن.',true);
    if(body.length>(story?500:3000))return profileContentStatus('متن این محتوا بیش از حد طولانی است.',true);
    if(file&&(!/^image\/(jpeg|png|webp)$/i.test(file.type)||file.size>8*1024*1024))return profileContentStatus('تصویر باید JPG، PNG یا WebP و حداکثر ۸ مگابایت باشد.',true);
    const me=user();if(!me?.uid)return profileContentStatus('نشست کاربری معتبر نیست؛ دوباره وارد شو.',true);
    if(visibility==='public'&&me.publicProfile!==true){
      const select=$('profile-'+type+'-visibility');if(select)select.value='private';
      return profileContentStatus('انتشار عمومی ممکن نیست؛ نمایه شما عمومی نیست یا وضعیت آن از سرور تأیید نشده است. ابتدا نمایش عمومی پروفایل را در تنظیمات حریم خصوصی فعال کن؛ برای انتشار خصوصی، گزینه «فقط من» را انتخاب کن.',true);
    }
    const button=$('profile-'+type+'-publish'),oldLabel=button?.innerHTML;
    if(button){button.disabled=true;button.innerHTML='<i class="fa-solid fa-circle-notch fa-spin"></i> در حال انتشار…';}
    profileContentStatus(file?'در حال فشرده‌سازی تصویر و انتشار امن…':'در حال انتشار…');
    let mediaPath=null;
    try{
      if(file){
        const blob=await compressProfileContentImage(file);
        mediaPath=me.uid+'/'+crypto.randomUUID()+'.webp';
        const upload=await db.storage.from(PROFILE_CONTENT_BUCKET).upload(mediaPath,blob,{contentType:'image/webp',cacheControl:'3600',upsert:false});
        if(upload.error)throw upload.error;
      }
      const payload={user_id:me.uid,content_type:type,body,media_path:mediaPath,media_type:mediaPath?'image':null,visibility,expires_at:story?new Date(Date.now()+24*60*60*1000).toISOString():null};
      const {error}=await db.from('limo_profile_content').insert(payload);if(error)throw error;
      if($('profile-'+type+'-text'))$('profile-'+type+'-text').value='';
      if(profileComposerObjectUrls[type]){URL.revokeObjectURL(profileComposerObjectUrls[type]);profileComposerObjectUrls[type]=null;}
      if($('profile-'+type+'-image'))$('profile-'+type+'-image').value='';
      const form=$('profile-'+type+'-composer');if(form)form.hidden=true;
      updateProfileComposerUI(type);
      profileContentStatus(story?'استوری با موفقیت منتشر شد و تا ۲۴ ساعت نمایش داده می‌شود.':'پست با موفقیت در پروفایل منتشر شد.');
      await loadProfileContent(me.uid,true,'profile-stories-list','profile-posts-list');
      if(story)window.renderChatStoryRail?.();
    }catch(error){
      if(mediaPath)await db.storage.from(PROFILE_CONTENT_BUCKET).remove([mediaPath]).catch(()=>{});
      console.error('Profile content publish failed:',error);
      const message=error?.code==='42501'||/row-level security|permission denied/i.test(error?.message||'')
        ? 'دسترسی انتشار رد شد. حریم خصوصی پروفایل و مجوزهای رسانه را بررسی کن.'
        : 'انتشار محتوا ناموفق بود: '+(error?.message||'خطای سرور یا دسترسی');
      profileContentStatus(message,true);
    }finally{
      if(button){button.innerHTML=oldLabel|| (story?'انتشار استوری':'انتشار پست');button.disabled=false;}
      updateProfileComposerUI(type);
    }
  }
  async function deleteProfileContent(row){
    if(!row?.id||row.user_id!==user()?.uid||!confirm('این محتوا از پروفایل حذف شود؟'))return;
    try{
      const {error}=await db.from('limo_profile_content').delete().eq('id',row.id).eq('user_id',user().uid);if(error)throw error;
      if(row.media_path){const {error:removeError}=await db.storage.from(PROFILE_CONTENT_BUCKET).remove([row.media_path]);if(removeError)console.warn('Profile media cleanup:',removeError);}
      closeProfileStoryViewer();profileContentStatus('محتوا حذف شد.');await loadProfileContent(user().uid,true,'profile-stories-list','profile-posts-list');if(row.content_type==='story')window.renderChatStoryRail?.();
    }catch(error){profileContentStatus('حذف محتوا ناموفق بود: '+(error?.message||''),true);}
  }
  function renderProfileContent(){
    const me=user();if(!me?.uid||!$('screen-profile'))return;
    $('profile-add-story').onclick=()=>{$('profile-story-composer').hidden=!$('profile-story-composer').hidden;updateProfileComposerUI('story');};
    $('profile-add-post').onclick=()=>{$('profile-post-composer').hidden=!$('profile-post-composer').hidden;updateProfileComposerUI('post');};
    $('profile-story-cancel').onclick=()=>{$('profile-story-composer').hidden=true;clearProfileComposerImage('story');$('profile-story-text').value='';updateProfileComposerUI('story');};
    $('profile-post-cancel').onclick=()=>{$('profile-post-composer').hidden=true;clearProfileComposerImage('post');$('profile-post-text').value='';updateProfileComposerUI('post');};
    $('profile-story-publish').onclick=()=>void saveProfileContent('story');$('profile-post-publish').onclick=()=>void saveProfileContent('post');
    for(const type of ['story','post']){
      const input=$('profile-'+type+'-image');if(input)input.onchange=()=>updateProfileComposerUI(type);
      const visibility=$('profile-'+type+'-visibility');if(visibility&&!me.publicProfile)visibility.value='private';
      updateProfileComposerUI(type);
    }
    $('profile-story-viewer-close').onclick=closeProfileStoryViewer;
    $('profile-story-next').onclick=()=>advanceProfileStory(1);
    $('profile-story-step-next').onclick=()=>advanceProfileStory(1);
    $('profile-story-step-prev').onclick=()=>advanceProfileStory(-1);
    $('profile-story-delete').onclick=()=>{const row=profileStoryRows[profileStoryIndex];if(row?.user_id===user()?.uid)void deleteProfileContent(row);};
    const viewer=$('profile-story-viewer');
    viewer.onclick=event=>{if(event.target===viewer)closeProfileStoryViewer();};
    const media=$('profile-story-media');
    if(media&&!media.dataset.pauseBound){
      media.dataset.pauseBound='1';
      media.addEventListener('pointerdown',pauseProfileStory);
      media.addEventListener('pointerup',resumeProfileStory);
      media.addEventListener('pointercancel',resumeProfileStory);
      media.addEventListener('lostpointercapture',resumeProfileStory);
    }
    if(viewer&&!viewer.dataset.keyboardBound){
      viewer.dataset.keyboardBound='1';
      document.addEventListener('keydown',event=>{
        if(viewer.hidden)return;
        if(event.key==='Escape')closeProfileStoryViewer();
        else if(event.key==='ArrowRight')advanceProfileStory(1);
        else if(event.key==='ArrowLeft')advanceProfileStory(-1);
      });
    }
    if(profileContentChannel){void db.removeChannel(profileContentChannel);profileContentChannel=null;}
    profileContentChannel=db.channel('limo-profile-content-'+me.uid).on('postgres_changes',{event:'*',schema:'public',table:'limo_profile_content',filter:'user_id=eq.'+me.uid},()=>void loadProfileContent(me.uid,true,'profile-stories-list','profile-posts-list')).subscribe();
    watchProfileSocialInteractions();
    void loadProfileContent(me.uid,true,'profile-stories-list','profile-posts-list');
  }
  async function renderPublicProfileContent(ownerId,root){
    if(!ownerId||!root)return;
    watchProfileSocialInteractions();
    root.innerHTML='<section class="profile-content-card"><div class="profile-content-heading"><b>استوری‌ها</b><small>استوری‌های فعال این کاربر</small></div><div class="profile-story-list" id="limo-public-stories">در حال بارگذاری…</div></section><section class="profile-content-card"><div class="profile-content-heading"><b>پست‌ها</b><small>انتشارهای پروفایل</small></div><div class="profile-posts-list" id="limo-public-posts">در حال بارگذاری…</div></section>';
    await loadProfileContent(ownerId,false,'limo-public-stories','limo-public-posts');
  }

  // ------------------------- PREMIUM / LANGUAGE / PROFILE -------------------------
  function renderInstall(){
    featureHeader('نصب لیموچت');
    setBody(`<div class="limo-v2-card limo-install-card" style="text-align:center"><i class="fa-solid fa-mobile-screen-button" style="font-size:38px;color:var(--primary-dark)"></i><h2>نصب Limo Chat</h2><p class="limo-v2-muted">نسخه اندروید را از مایکت دریافت کن یا نسخه وب را به صفحه اصلی اضافه کن.</p><a class="limo-v2-btn limo-myket-link" href="https://myket.ir/app/com.xdeveloper.limochat" target="_blank" rel="noopener"><i class="fa-brands fa-android"></i> دریافت از مایکت</a><button class="limo-v2-btn secondary" onclick="window.openLimoAndroidApp(location.href)">بازکردن برنامه اندروید</button><button class="limo-v2-btn secondary" onclick="LimoV2.installApp()">نصب نسخه وب (PWA)</button></div><div class="limo-v2-card"><h3>اندروید</h3><p>اگر نسخه اندروید نصب است، لینک‌های دعوت و اشتراک می‌توانند با پشتیبانی App Links مستقیماً برنامه را باز کنند. در غیر این صورت صفحه وب باز می‌شود.</p><h3>iPhone و iPad</h3><p>در Safari گزینه Share و سپس Add to Home Screen را انتخاب کن.</p></div><div class="limo-v2-note">نام بسته اندروید: <b dir="ltr">com.xdeveloper.limochat</b>. نصب PWA با اپ اندروید مایکت متفاوت است.</div>`);
  }

  const premiumPlanDefinitions = {
    yearly:{label:'سالانه',duration:'۱۲ ماه',price:null},
    quarterly:{label:'سه‌ماهه',duration:'۳ ماه',price:null},
    monthly:{label:'ماهانه',duration:'۱ ماه',price:null}
  };
  let selectedPremiumPlan='yearly';
  let premiumPriceCache=null;

  function premiumPriceNumber(value){
    const number=Number(value);
    return Number.isSafeInteger(number)&&number>=0?number:null;
  }
  function premiumPriceText(value){
    if(value===null||value===undefined)return '—';
    return new Intl.NumberFormat('fa-IR').format(value);
  }
  function renderPremiumPlanCards(){
    const root=$('premium-plan-list');
    if(!root)return;
    const entries=[['yearly',premiumPlanDefinitions.yearly],['quarterly',premiumPlanDefinitions.quarterly],['monthly',premiumPlanDefinitions.monthly]];
    root.innerHTML=entries.map(([key,plan])=>{
      const price=plan.price;
      return `<button type="button" class="limo-premium-plan ${key===selectedPremiumPlan?'is-selected':''}" data-premium-plan="${key}" aria-pressed="${key===selectedPremiumPlan?'true':'false'}" onclick="LimoV2.selectPremiumPlan('${key}')">
        ${key==='yearly'?'<span class="limo-premium-popular">محبوب‌ترین <i class="fa-solid fa-star"></i></span>':''}
        <span class="limo-premium-plan-price"><b>${premiumPriceText(price)}</b><small>تومان</small></span>
        <span class="limo-premium-plan-divider" aria-hidden="true"></span>
        <span class="limo-premium-plan-copy"><b>${plan.label}</b><small>${plan.duration}</small></span>
        <span class="limo-premium-plan-radio" aria-hidden="true"><i class="fa-solid fa-check"></i></span>
      </button>`;
    }).join('');
    selectPremiumPlan(selectedPremiumPlan);
  }
  async function loadPremiumPrices(){
    const {data,error}=await db.from('limo_premium_pricing')
      .select('monthly_price_toman,quarterly_price_toman,yearly_price_toman')
      .eq('id',true).single();
    if(error)throw error;
    const prices={
      monthly:premiumPriceNumber(data.monthly_price_toman),
      quarterly:premiumPriceNumber(data.quarterly_price_toman),
      yearly:premiumPriceNumber(data.yearly_price_toman)
    };
    if(Object.values(prices).some(value=>value===null))throw new Error('قیمت یکی از طرح‌ها معتبر نیست.');
    premiumPriceCache=prices;
    Object.keys(prices).forEach(key=>premiumPlanDefinitions[key].price=prices[key]);
    renderPremiumPlanCards();
    return prices;
  }
  function sharePremium(){
    const url=new URL('./',location.href);url.searchParams.set('open','premium');
    return window.shareLimoLink?.(url.href,'Limo Premium','صفحه اشتراک ویژه Limo Chat را ببین.');
  }
  function renderPremium(){
    featureHeader('لیمو پرمیوم');
    setBody(`
      <div class="limo-premium-page" dir="rtl">
        <section class="limo-premium-hero">
          <div class="limo-premium-hero-copy">
            <div class="limo-premium-eyebrow"><span></span> لیمو پرمیوم</div>
            <h1 dir="ltr">Limo Premium <i class="fa-solid fa-crown"></i></h1>
            <h2>تجربه‌ای بهتر، امکانات بیشتر</h2>
            <p>با اشتراک پرمیوم لیموچت، از امکانات ویژه و تجربه‌ای کامل‌تر در گفتگوهایت استفاده کن.</p>
            <div class="limo-premium-hero-status" id="premium-status-badge"><i class="fa-solid fa-shield-halved"></i> در حال بررسی وضعیت اشتراک…</div>
          </div>
          <div class="limo-premium-hero-mark"><img src="./logo.svg" alt="Limo Chat"></div>
          <span class="limo-premium-orbit orbit-one" aria-hidden="true"></span>
          <span class="limo-premium-orbit orbit-two" aria-hidden="true"></span>
        </section>

        <section class="limo-premium-benefits-panel" aria-label="مزایای اشتراک پرمیوم">
          <div class="limo-premium-benefit"><i class="fa-regular fa-images"></i><b>ارسال عکس و ویدئو</b></div>
          <div class="limo-premium-benefit"><i class="fa-solid fa-folder-open"></i><b>ارسال فایل‌های پشتیبانی‌شده</b></div>
          <div class="limo-premium-benefit"><i class="fa-solid fa-microphone"></i><b>پیام‌های صوتی</b></div>
          <div class="limo-premium-benefit"><i class="fa-solid fa-cloud-arrow-up"></i><b>سهمیهٔ بیشتر برای رسانه</b></div>
          <div class="limo-premium-benefit"><i class="fa-solid fa-palette"></i><b>امکانات شخصی‌سازی فعال</b></div>
          <div class="limo-premium-benefit"><i class="fa-solid fa-star"></i><b>دسترسی به قابلیت‌های پرمیوم</b></div>
        </section>
        <p class="limo-premium-benefits-note">امکانات قابل استفاده به قابلیت‌های فعال نسخهٔ فعلی لیموچت و محدودیت‌های فنی هر نوع رسانه بستگی دارد.</p>

        <section class="limo-premium-plans-section">
          <div class="limo-premium-section-title"><h3>طرح‌های اشتراک</h3><span></span></div>
          <div id="premium-plan-list" class="limo-premium-plan-list"><div class="limo-premium-pricing-loading">در حال دریافت قیمت‌های به‌روز…</div></div>
          <div class="limo-premium-expiry" id="premium-expiry-card" data-state="loading">
            <div class="limo-premium-expiry-icon"><i class="fa-solid fa-calendar-days"></i><i class="fa-solid fa-clock"></i></div>
            <div class="limo-premium-expiry-copy">
              <b id="premium-status">در حال بررسی وضعیت اشتراک…</b>
              <strong id="premium-expiry-date">در حال دریافت تاریخ انقضا</strong>
              <small id="premium-expiry-remaining">اطلاعات از حساب شما خوانده می‌شود.</small>
            </div>
            <span class="limo-premium-expiry-check"><i class="fa-solid fa-check"></i></span>
          </div>
          <button type="button" class="limo-premium-buy" id="premium-buy-button" onclick="LimoV2.requestPremium()" disabled>خرید اشتراک پرمیوم <i class="fa-solid fa-crown"></i></button>
          <button type="button" class="limo-premium-share" onclick="LimoV2.sharePremium()"><i class="fa-solid fa-share-nodes"></i> اشتراک‌گذاری صفحهٔ پرمیوم</button>
          <div class="limo-premium-selected-summary" id="premium-selected-summary">قیمت پلن پس از دریافت از سرور نمایش داده می‌شود.</div>
          <div class="limo-premium-secure-note"><i class="fa-solid fa-shield-halved"></i> درخواست شما از گفتگوی رسمی لیموچت ارسال می‌شود.</div>
          <p class="limo-premium-payment-note">پرداخت خودکار در این صفحه فعال نیست. پس از ارسال درخواست، روش پرداخت با حساب رسمی <b dir="ltr">@premium</b> هماهنگ می‌شود؛ فعال‌سازی پس از تأیید مدیر انجام خواهد شد.</p>
        </section>
      </div>`);
    void refreshPremiumPrices();
    void refreshPremiumStatus();
  }
  async function refreshPremiumPrices(){
    const buy=$('premium-buy-button');
    const root=$('premium-plan-list');
    try{
      await loadPremiumPrices();
      if(buy)buy.disabled=false;
    }catch(error){
      premiumPriceCache=null;
      if(root)root.innerHTML='<div class="limo-premium-pricing-error">قیمت‌های اشتراک دریافت نشد. اتصال را بررسی و دوباره وارد این صفحه شو.</div>';
      if(buy)buy.disabled=true;
      const summary=$('premium-selected-summary');
      if(summary)summary.textContent='تا زمان دریافت قیمت معتبر، درخواست خرید غیرفعال است.';
      console.warn('Premium prices:',error);
      toast('دریافت قیمت‌های اشتراک ناموفق بود.');
    }
  }
  function selectPremiumPlan(planId){
    if(!Object.prototype.hasOwnProperty.call(premiumPlanDefinitions,planId))return;
    selectedPremiumPlan=planId;
    document.querySelectorAll('[data-premium-plan]').forEach(card=>{
      const selected=card.dataset.premiumPlan===planId;
      card.classList.toggle('is-selected',selected);
      card.setAttribute('aria-pressed',String(selected));
    });
    const plan=premiumPlanDefinitions[planId];
    const summary=$('premium-selected-summary');
    if(summary){
      const amount=plan.price===null?'قیمت در دسترس نیست':premiumPriceText(plan.price)+' تومان';
      summary.textContent='پلن انتخابی: '+plan.label+' · '+amount;
    }
  }
  async function refreshPremiumStatus(){
    const status=$('premium-status');
    const date=$('premium-expiry-date');
    const remaining=$('premium-expiry-remaining');
    const badge=$('premium-status-badge');
    const card=$('premium-expiry-card');
    if(!status||!date||!remaining||!badge||!card)return;
    try{
      const {data,error}=await db.from('profiles').select('is_premium,premium_expires_at').eq('id',user().uid).single();
      if(error)throw error;
      const expiryValue=data?.premium_expires_at||null;
      const expiryTime=expiryValue?Date.parse(expiryValue):NaN;
      const hasExpiry=Number.isFinite(expiryTime);
      const isExpired=!!data?.is_premium&&hasExpiry&&expiryTime<=Date.now();
      premiumStatusCache=!!data?.is_premium&&(!hasExpiry||expiryTime>Date.now());

      if(premiumStatusCache){
        card.dataset.state='active';
        status.textContent='اشتراک پرمیوم شما فعال است';
        badge.innerHTML='<i class="fa-solid fa-circle-check"></i> اشتراک فعال';
        if(hasExpiry){
          const days=Math.max(0,Math.ceil((expiryTime-Date.now())/86400000));
          date.textContent=new Date(expiryTime).toLocaleDateString('fa-IR',{year:'numeric',month:'long',day:'numeric'});
          remaining.textContent=new Intl.NumberFormat('fa-IR').format(days)+' روز باقی‌مانده تا پایان اشتراک';
        }else{
          date.textContent='بدون تاریخ انقضای ثبت‌شده';
          remaining.textContent='برای این اشتراک تاریخ پایان مشخص نشده است.';
        }
      }else if(isExpired){
        card.dataset.state='expired';
        status.textContent='اشتراک شما منقضی شده است';
        badge.innerHTML='<i class="fa-solid fa-clock-rotate-left"></i> اشتراک منقضی‌شده';
        date.textContent=new Date(expiryTime).toLocaleDateString('fa-IR',{year:'numeric',month:'long',day:'numeric'});
        remaining.textContent='برای تمدید، یکی از طرح‌های بالا را انتخاب کن.';
      }else{
        card.dataset.state='free';
        status.textContent='هنوز اشتراک پرمیوم فعالی نداری';
        badge.innerHTML='<i class="fa-solid fa-sparkles"></i> حساب رایگان';
        date.textContent='پس از فعال‌سازی اشتراک ثبت می‌شود';
        remaining.textContent='با انتخاب یکی از طرح‌ها، درخواست خرید یا فعال‌سازی بفرست.';
      }
    }catch(error){
      card.dataset.state='error';
      status.textContent='وضعیت اشتراک دریافت نشد';
      date.textContent='اتصال به اطلاعات حساب برقرار نشد';
      remaining.textContent='برای دریافت وضعیت، اتصال اینترنت را بررسی و دوباره تلاش کن.';
      badge.innerHTML='<i class="fa-solid fa-triangle-exclamation"></i> خطا در دریافت وضعیت';
      console.warn('Premium status:',error);
    }
  }

  function premiumRequestText(){
    const me=user()||{};
    const plan=premiumPlanDefinitions[selectedPremiumPlan];
    if(!premiumPriceCache||!plan||plan.price===null)throw new Error('قیمت معتبر این طرح دریافت نشده است.');
    return `سلام، برای خرید یا تمدید اشتراک Limo Premium درخواست دارم.
مدت اشتراک: ${plan.duration}
طرح انتخابی: ${plan.label}
مبلغ طرح: ${premiumPriceText(plan.price)} تومان
آیدی لیموچت: @${me.username||'نامشخص'}
نام نمایشی: ${me.displayName||'نامشخص'}
شناسه حساب: ${me.uid||'نامشخص'}
لطفاً روش پرداخت و مراحل فعال‌سازی را اعلام کنید.

لینک لیموچت: https://xdevelopre.github.io/limochat/`;
  }
  async function requestPremium(){
    const button=$('premium-buy-button');
    if(button)button.disabled=true;
    try{
      // Refresh immediately before requesting so the amount sent matches current admin pricing.
      await loadPremiumPrices();
      const request=premiumRequestText();
      const {data:target,error}=await db.from('profiles').select('id,username,display_name,avatar_url').eq('username','premium').maybeSingle();
      if(error)throw error;
      if(!target)throw new Error('حساب رسمی @premium هنوز در لیموچت ثبت نشده است.');
      await startPrivateChat(target.id,target.display_name||'Limo Premium',target.avatar_url||'');
      const input=$('message-input');
      if(!input){
        try{await navigator.clipboard.writeText(request);}catch{}
        toast('گفتگوی @premium باز شد؛ متن درخواست شامل مبلغ پلن کپی شد.');
        return;
      }
      input.value=request;
      input.dispatchEvent(new Event('input',{bubbles:true}));
      await window.sendMessage();
      toast('درخواست اشتراک با مبلغ فعلی پلن به @premium ارسال شد.');
    }catch(error){
      console.error('Premium in-app request:',error);
      toast('ارسال درخواست اشتراک ناموفق بود: '+(error.message||'خطای سرور'));
    }finally{
      if(button)button.disabled=!premiumPriceCache;
    }
  }
  async function copyPremiumRequest(){
    try{const request=premiumRequestText();await navigator.clipboard.writeText(request);toast('متن درخواست با مبلغ انتخاب‌شده کپی شد.');}
    catch(error){toast(error.message||'کپی متن درخواست ناموفق بود.');}
  }


  function renderLanguage(){
    featureHeader('زبان و جهت نمایش');
    const locale=['fa','en','ar'].includes(prefs().locale)?prefs().locale:'fa';
    const direction=prefs().direction==='ltr'?'ltr':'rtl';
    setBody(`<div class="limo-v2-card"><h3>Language / زبان برنامه</h3><label>زبان رابط</label><select id="limo-locale" class="limo-v2-select"><option value="fa" ${locale==='fa'?'selected':''}>فارسی</option><option value="en" ${locale==='en'?'selected':''}>English</option><option value="ar" ${locale==='ar'?'selected':''}>العربية</option></select><label>جهت نمایش مستقل از زبان</label><select id="limo-direction" class="limo-v2-select"><option value="rtl" ${direction==='rtl'?'selected':''}>راست به چپ (RTL)</option><option value="ltr" ${direction==='ltr'?'selected':''}>چپ به راست (LTR)</option></select><button class="limo-v2-btn" onclick="LimoV2.saveLanguage()">ذخیره زبان و جهت</button><p class="limo-v2-muted">تغییر زبان روی برچسب‌های ترجمه‌شده و جهت سند اعمال می‌شود. بخش‌هایی که هنوز ترجمه نشده‌اند با زبان اصلی باقی می‌مانند.</p></div>`);
  }
  async function saveLanguage(){
    const locale=['fa','en','ar'].includes($('limo-locale')?.value)?$('limo-locale').value:'fa';
    const direction=$('limo-direction')?.value==='ltr'?'ltr':'rtl';
    try{await window.setAppLanguage(locale,direction);applyBasicLocale(locale,document.body);toast(locale==='en'?'Language updated.':locale==='ar'?'تم تحديث اللغة.':'زبان و جهت نمایش ذخیره شد.');}
    catch(error){toast('ذخیره تنظیمات زبان ناموفق بود: '+(error.message||''));}
  }
  const basicTranslations={
    'چت‌ها':'Chats','تماس‌ها':'Calls','برنامه‌ها':'Apps','تنظیمات':'Settings','همه':'All','خصوصی':'Private','عمومی':'Public','دستیار':'Assistant','لیمو چت':'Limo Chat','شروع گفتگو':'New chat','جستجوی کاربر':'Search users','زبان برنامه':'App language','حساب و حریم خصوصی':'Account & privacy','حساب کاربری، آیدی و رمز عبور':'Account, username & password','حریم خصوصی و چت ایمن':'Privacy & chat security','کاربران مسدودشده':'Blocked users','جهان لیمو و اتاق‌های عمومی':'Limo World & public rooms','دستیار هوشمند Limo AI':'Limo AI assistant','فضاهای همکاری Limo Space':'Limo Space collaboration','مینی‌اپ‌های لیمو':'Limo Mini apps','پیام‌های زمان‌دار':'Scheduled messages','اشتراک Limo Premium':'Limo Premium subscription','زبان و منطقه':'Language & region','تم مات Aero و ظاهر':'Themes & appearance','اعلان‌ها':'Notifications','جستجوی کاربران و دعوت دوستان':'Find users & invite friends','داده‌ها و ذخیره‌سازی':'Data & storage','درباره لیمو چت':'About Limo Chat','بررسی اتصال و عیب‌یابی':'Connection diagnostics','خروج از حساب':'Sign out','حساب ندارید؟':'No account?','ورود':'Sign in','ثبت‌نام کنید':'Sign up','نام نمایشی':'Display name','بیوگرافی':'Bio','ذخیره نمایه':'Save profile','جستجو':'Search','پیام':'Message','ارسال':'Send','بستن':'Close','ذخیره':'Save','بازگشت':'Back','لغو':'Cancel','تماس':'Call','حذف':'Delete','گزارش':'Report','پروفایل عمومی':'Public profile','شروع گفتگوی خصوصی':'Start private chat','مخاطبان':'Contacts','ساخت گروه':'Create group','ساخت کانال':'Create channel','مدیریت کاربران':'User management','مدیریت گزارش‌ها':'Report management'
  };

  Object.assign(basicTranslations, {
    'پیام جدید':'New message','جستجوی گفتگوها':'Search chats','جستجوی مخاطبین':'Search contacts','گفتگوهای بایگانی‌شده':'Archived chats','برای مشاهده لمس کنید':'Tap to view','بازگشت به گفتگوها':'Back to chats','گفتگوی بایگانی‌شده‌ای ندارید.':'No archived chats.','پیام خوانده‌نشده':'Unread message','پیام‌های خوانده‌نشده':'Unread messages','گفتگوی خصوصی جدید':'New private chat','جستجوی کاربر با آیدی لیمو':'Find a user by Limo ID','گروه جدید':'New group','ساخت گروه جدید':'Create a new group','ساخت کانال جدید':'Create a new channel','کانال جدید':'New channel','انتشار پیام برای اعضای کانال':'Publish messages to channel members','گفتگوی عمومی':'Global chat','ورود به گفتگوی عمومی':'Open global chat','یک راه برای شروع ارتباط انتخاب کنید':'Choose how to start a conversation','نام گروه':'Group name','نام کانال':'Channel name','نام قابل نمایش':'Display name','آیدی اعضا (اختیاری، با ویرگول جدا کنید)':'Member usernames (optional, comma-separated)','برای ساخت گروه فقط با حساب خودتان، فهرست اعضا را خالی بگذارید.':'Leave members empty to create a group with only your account.','برای ساخت کانال فقط با حساب خودتان، فهرست اعضا را خالی بگذارید.':'Leave members empty to create a channel with only your account.','ایجاد گروه':'Create group','ایجاد کانال':'Create channel','پیشنهاد لیمو':'Limo pick','جهان لیمو':'Limo World','اتاق‌های عمومی را پیدا کن، به گفتگوهای موضوعی بپیوند و جامعه خودت را بساز.':'Discover public rooms, join topic chats, and build your community.','کاوش و کشف':'Explore','برنامه‌های منتخب':'Featured apps','ابزارهای آماده در اکوسیستم لیمو':'Tools in the Limo ecosystem','جستجوی برنامه‌ها و ابزارها':'Search apps and tools','ارتباطات':'Communication','ابزارها':'Tools','حساب کاربری':'Account','پیشنهاد لیمو':'Limo pick','این فروشگاه، فهرست قابلیت‌های داخلی Limo Chat است؛ برنامه‌های بیرونی از این بخش نصب نمی‌شوند.':'This store lists built-in Limo Chat features; it does not install third-party apps.','مخاطبان':'Contacts','جستجوی آیدی و شروع گفتگوی خصوصی':'Find an ID and start a private chat','اتاق‌های عمومی، گروه‌ها و انجمن‌ها':'Public rooms, groups and communities','پیام‌های زمان‌دار':'Scheduled messages','ارسال زمان‌بندی‌شده و انقضای پیام':'Scheduled sending and message expiry','ابزارهای هوشمند داخل برنامه':'Built-in smart tools','فضاهای همکاری، یادداشت و وظایف':'Collaboration spaces, notes and tasks','مینی‌اپ‌ها و ابزارهای سبک':'Mini apps and lightweight tools','مشاهده امکانات و مدیریت درخواست اشتراک':'Explore benefits and manage subscription requests','فارسی، English و جهت RTL / LTR':'Persian, English and RTL / LTR','مدیریت نشست‌ها و دستگاه‌های متصل':'Manage sessions and connected devices','تم روشن، تیره و رنگ اصلی':'Light, dark and accent color','اعلان پیام، صدا و پیش‌نمایش':'Message alerts, sound and previews','بررسی اتصال و سرویس‌های برنامه':'Check connection and app services','حساب و حریم خصوصی':'Account & privacy','اطلاعات حساب، آیدی، رمز عبور و نمایه':'Account details, ID, password and profile','حریم خصوصی و امنیت':'Privacy & security','تنظیمات گفتگو':'Chat settings','پس‌زمینه، حالت شب، انیمیشن‌ها':'Background, night mode and animations','آخرین بازدید، دستگاه‌ها، کلیدهای عبور':'Last seen, devices and passkeys','صداها، تماس‌ها، نشانگرها':'Sounds, calls and badges','داده‌ها و ذخیره‌سازی':'Data & storage','تنظیمات دانلود رسانه':'Media download settings','پوشه‌های گفتگو':'Chat folders','مدیریت دسته‌بندی گفتگوها':'Manage chat categories','دستگاه‌های متصل':'Connected devices','مدیریت دستگاه‌های متصل‌شده':'Manage connected devices','ذخیره انرژی':'Power saving','کاهش مصرف انرژی در شارژ کم':'Reduce power usage on low battery','زبان':'Language','راهنمایی':'Help','پرسیدن سؤال':'Ask a question','پرسش‌های متداول تلگرام':'Frequently asked questions','قابلیت‌های تلگرام':'Telegram features','سیاست حریم خصوصی':'Privacy policy','اعلان پیام‌های جدید':'New message notifications','نمایش اعلان مرورگر در پس‌زمینه':'Show browser notifications in the background','پیش‌نمایش متن و فایل پیام':'Preview message text and attachments','صدای اعلان':'Notification sound','آزمایش اعلان':'Test notification','اعلان هنگام بسته بودن برنامه':'Notifications when the app is closed','فعال‌سازی اعلان Push':'Enable Push notifications','وضعیت: اعلان Push در این دستگاه مشترک نیست':'Status: this device is not subscribed to Push','وضعیت: این دستگاه برای دریافت اعلان Push ثبت شده است.':'Status: this device is registered for Push notifications.','پیام جدید دریافت شد':'New message received','اعلان‌های مرورگر فعال شد.':'Browser notifications enabled.','اعلان‌ها غیرفعال شد.':'Notifications disabled.','اجازه اعلان از تنظیمات مرورگر داده نشد.':'Notification permission was denied in browser settings.','این مرورگر از اعلان پشتیبانی نمی‌کند.':'This browser does not support notifications.','پیام جدید':'New message','پاسخ':'Reply','کپی':'Copy','مشاهده رشته':'View thread','کپی لینک':'Copy link','فوروارد':'Forward','گزارش':'Report','واکنش به پیام':'React to message','گزینه‌های پیام':'Message options','پیام منتقل‌شده':'Forwarded message','پیام سنجاق‌شده':'Pinned message','پیام صوتی':'Voice message','تصویر ارسال‌شده':'Photo sent','دریافت پیام‌ها انجام نشد. لطفاً دوباره تلاش کنید.':'Could not load messages. Please try again.','نمایش پیام‌های قدیمی‌تر':'Load older messages','پاسخ به:':'Replying to:','ویرایش پیام':'Edit message','حذف پیام':'Delete message','سنجاق / برداشتن سنجاق پیام':'Pin / unpin message','انتقال پیام به…':'Forward message to…','پیام متنی منتقل شد.':'Text message forwarded.','متن کپی شد':'Text copied','این پیام متن ندارد':'This message has no text','دسترسی کپی فعال نیست':'Clipboard access is unavailable','ارسال پیام انجام نشد. لطفاً دوباره تلاش کنید.':'Could not send message. Please try again.','دستگاه‌های متصل به حساب':'Devices connected to this account','تازه‌سازی نشست‌ها':'Refresh sessions','مدیریت کاربران مسدودشده':'Manage blocked users','نمایش و حریم خصوصی':'Display & privacy','وضعیت حضور آنلاین':'Online status','توضیح امنیت':'Security information','شناسه پایدار و لینک نمایه':'Permanent ID and profile link','پایان نشست فعلی':'End the current session','نام نمایشی نمی‌تواند خالی باشد':'Display name cannot be empty','کد رنگ معتبر نیست.':'Invalid color code.','رنگ برنامه ذخیره شد.':'App color saved.','بازگشت به رنگ پیش‌فرض':'Reset to default color','انتخاب پوسته':'Choose theme','مات Aero (پیشنهادی)':'Aero matte (recommended)','روشن':'Light','تیره':'Dark','رنگ اصلی':'Accent color','ذخیره زبان و جهت':'Save language and direction','زبان رابط':'Interface language','جهت نمایش مستقل از زبان':'Display direction independent of language','راست به چپ (RTL)':'Right to left (RTL)','چپ به راست (LTR)':'Left to right (LTR)','اطلاعات نمایه':'Profile information','تغییر آیدی':'Change username','تغییر رمز عبور':'Change password','رمز فعلی (در صورت داشتن رمز)':'Current password (if set)','رمز جدید':'New password','تکرار رمز جدید':'Repeat new password','ذخیره رمز عبور':'Save password','نام گروه را وارد کنید':'Enter a group name','نام کانال را وارد کنید':'Enter a channel name','همه گفتگوها':'All chats','گفتگوی خصوصی':'Private chat','کانال':'Channel','گروه':'Group','بازبینی و مدیریت گفتگو':'Review and manage chat','حذف گفتگو':'Delete conversation','انتقال به بایگانی':'Archive','خارج‌کردن از بایگانی':'Unarchive','سنجاق گفتگو':'Pin chat','برداشتن سنجاق گفتگو':'Unpin chat'
  });
  const arabicTranslations={
  "چت‌ها": "المحادثات",
  "تماس‌ها": "المكالمات",
  "برنامه‌ها": "التطبيقات",
  "تنظیمات": "الإعدادات",
  "همه": "الكل",
  "خصوصی": "خاص",
  "عمومی": "عام",
  "دستیار": "المساعد",
  "شروع گفتگو": "محادثة جديدة",
  "جستجوی کاربر": "البحث عن المستخدمين",
  "زبان برنامه": "لغة التطبيق",
  "حساب و حریم خصوصی": "الحساب والخصوصية",
  "حساب کاربری، آیدی و رمز عبور": "الحساب ومعرّف المستخدم وكلمة المرور",
  "حریم خصوصی و چت ایمن": "الخصوصية والمحادثات الآمنة",
  "کاربران مسدودشده": "المستخدمون المحظورون",
  "جهان لیمو و اتاق‌های عمومی": "عالم Limo والغرف العامة",
  "دستیار هوشمند Limo AI": "مساعد Limo AI الذكي",
  "فضاهای همکاری Limo Space": "مساحات تعاون Limo Space",
  "مینی‌اپ‌های لیمو": "تطبيقات Limo المصغّرة",
  "پیام‌های زمان‌دار": "الرسائل المجدولة",
  "اشتراک Limo Premium": "اشتراك Limo Premium",
  "زبان و منطقه": "اللغة والمنطقة",
  "تم مات Aero و ظاهر": "مظهر Aero والسمات",
  "اعلان‌ها": "الإشعارات",
  "جستجوی کاربران و دعوت دوستان": "البحث عن المستخدمين ودعوة الأصدقاء",
  "داده‌ها و ذخیره‌سازی": "البيانات والتخزين",
  "درباره لیمو چت": "حول Limo Chat",
  "بررسی اتصال و عیب‌یابی": "فحص الاتصال واستكشاف الأخطاء",
  "خروج از حساب": "تسجيل الخروج",
  "حساب ندارید؟": "ليس لديك حساب؟",
  "ورود": "تسجيل الدخول",
  "ثبت‌نام کنید": "إنشاء حساب",
  "نام نمایشی": "الاسم المعروض",
  "بیوگرافی": "النبذة الشخصية",
  "ذخیره نمایه": "حفظ الملف الشخصي",
  "جستجو": "بحث",
  "پیام": "رسالة",
  "ارسال": "إرسال",
  "بستن": "إغلاق",
  "ذخیره": "حفظ",
  "بازگشت": "رجوع",
  "لغو": "إلغاء",
  "تماس": "اتصال",
  "حذف": "حذف",
  "گزارش": "إبلاغ",
  "پروفایل عمومی": "الملف الشخصي العام",
  "شروع گفتگوی خصوصی": "بدء محادثة خاصة",
  "مخاطبان": "جهات الاتصال",
  "ساخت گروه": "إنشاء مجموعة",
  "ساخت کانال": "إنشاء قناة",
  "مدیریت کاربران": "إدارة المستخدمين",
  "مدیریت گزارش‌ها": "إدارة البلاغات",
  "پیام جدید": "رسالة جديدة",
  "جستجوی گفتگوها": "البحث في المحادثات",
  "جستجوی مخاطبین": "البحث عن جهات الاتصال",
  "گفتگوهای بایگانی‌شده": "المحادثات المؤرشفة",
  "برای مشاهده لمس کنید": "اضغط للعرض",
  "بازگشت به گفتگوها": "العودة إلى المحادثات",
  "گفتگوی بایگانی‌شده‌ای ندارید.": "لا توجد محادثات مؤرشفة.",
  "پیام خوانده‌نشده": "رسالة غير مقروءة",
  "پیام‌های خوانده‌نشده": "رسائل غير مقروءة",
  "گفتگوی خصوصی جدید": "محادثة خاصة جديدة",
  "جستجوی کاربر با آیدی لیمو": "البحث عن مستخدم بمعرّف Limo",
  "گروه جدید": "مجموعة جديدة",
  "ساخت گروه جدید": "إنشاء مجموعة جديدة",
  "ساخت کانال جدید": "إنشاء قناة جديدة",
  "کانال جدید": "قناة جديدة",
  "انتشار پیام برای اعضای کانال": "نشر رسالة لأعضاء القناة",
  "گفتگوی عمومی": "المحادثة العامة",
  "ورود به گفتگوی عمومی": "فتح المحادثة العامة",
  "یک راه برای شروع ارتباط انتخاب کنید": "اختر طريقة لبدء التواصل",
  "نام گروه": "اسم المجموعة",
  "نام کانال": "اسم القناة",
  "نام قابل نمایش": "الاسم الظاهر",
  "ایجاد گروه": "إنشاء مجموعة",
  "ایجاد کانال": "إنشاء قناة",
  "پیشنهاد لیمو": "اختيار Limo",
  "جهان لیمو": "عالم Limo",
  "کاوش و کشف": "استكشاف",
  "برنامه‌های منتخب": "التطبيقات المميزة",
  "ابزارهای آماده در اکوسیستم لیمو": "أدوات جاهزة ضمن منظومة Limo",
  "جستجوی برنامه‌ها و ابزارها": "البحث عن التطبيقات والأدوات",
  "ارتباطات": "التواصل",
  "ابزارها": "الأدوات",
  "حساب کاربری": "الحساب",
  "اتاق‌های عمومی، گروه‌ها و انجمن‌ها": "الغرف العامة والمجموعات والمجتمعات",
  "ارسال زمان‌بندی‌شده و انقضای پیام": "الإرسال المجدول وانتهاء صلاحية الرسائل",
  "ابزارهای هوشمند داخل برنامه": "أدوات ذكية داخل التطبيق",
  "فضاهای همکاری، یادداشت و وظایف": "مساحات التعاون والملاحظات والمهام",
  "مینی‌اپ‌ها و ابزارهای سبک": "تطبيقات مصغّرة وأدوات خفيفة",
  "مدیریت نشست‌ها و دستگاه‌های متصل": "إدارة الجلسات والأجهزة المتصلة",
  "تم روشن، تیره و رنگ اصلی": "السمة الفاتحة والداكنة واللون الرئيسي",
  "اعلان پیام، صدا و پیش‌نمایش": "تنبيهات الرسائل والصوت والمعاينة",
  "بررسی اتصال و سرویس‌های برنامه": "فحص الاتصال وخدمات التطبيق",
  "اطلاعات حساب، آیدی، رمز عبور و نمایه": "تفاصيل الحساب والمعرّف وكلمة المرور والملف الشخصي",
  "حریم خصوصی و امنیت": "الخصوصية والأمان",
  "تنظیمات گفتگو": "إعدادات المحادثة",
  "پس‌زمینه، حالت شب، انیمیشن‌ها": "الخلفية والوضع الليلي والحركات",
  "آخرین بازدید، دستگاه‌ها، کلیدهای عبور": "آخر ظهور والأجهزة ومفاتيح المرور",
  "صداها، تماس‌ها، نشانگرها": "الأصوات والمكالمات والشارات",
  "تنظیمات دانلود رسانه": "إعدادات تنزيل الوسائط",
  "پوشه‌های گفتگو": "مجلدات المحادثات",
  "مدیریت دسته‌بندی گفتگوها": "إدارة تصنيفات المحادثات",
  "دستگاه‌های متصل": "الأجهزة المتصلة",
  "مدیریت دستگاه‌های متصل‌شده": "إدارة الأجهزة المتصلة",
  "ذخیره انرژی": "توفير الطاقة",
  "کاهش مصرف انرژی در شارژ کم": "تقليل استهلاك الطاقة عند انخفاض الشحن",
  "راهنمایی": "المساعدة",
  "پرسیدن سؤال": "طرح سؤال",
  "سیاست حریم خصوصی": "سياسة الخصوصية",
  "اعلان پیام‌های جدید": "إشعارات الرسائل الجديدة",
  "نمایش اعلان مرورگر در پس‌زمینه": "عرض إشعارات المتصفح في الخلفية",
  "پیش‌نمایش متن و فایل پیام": "معاينة نص الرسالة ومرفقاتها",
  "صدای اعلان": "صوت الإشعار",
  "آزمایش اعلان": "اختبار الإشعار",
  "اعلان هنگام بسته بودن برنامه": "الإشعارات عند إغلاق التطبيق",
  "فعال‌سازی اعلان Push": "تفعيل إشعارات Push",
  "پیام جدید دریافت شد": "وصلت رسالة جديدة",
  "اعلان‌های مرورگر فعال شد.": "تم تفعيل إشعارات المتصفح.",
  "اعلان‌ها غیرفعال شد.": "تم تعطيل الإشعارات.",
  "پاسخ": "رد",
  "کپی": "نسخ",
  "مشاهده رشته": "عرض سلسلة المحادثة",
  "کپی لینک": "نسخ الرابط",
  "فوروارد": "إعادة توجيه",
  "واکنش به پیام": "التفاعل مع الرسالة",
  "گزینه‌های پیام": "خيارات الرسالة",
  "پیام منتقل‌شده": "رسالة مُعاد توجيهها",
  "پیام سنجاق‌شده": "رسالة مثبتة",
  "پیام صوتی": "رسالة صوتية",
  "تصویر ارسال‌شده": "تم إرسال صورة",
  "نمایش پیام‌های قدیمی‌تر": "عرض الرسائل الأقدم",
  "پاسخ به:": "رد على:",
  "ویرایش پیام": "تعديل الرسالة",
  "حذف پیام": "حذف الرسالة",
  "سنجاق / برداشتن سنجاق پیام": "تثبيت / إلغاء تثبيت الرسالة",
  "انتقال پیام به…": "إعادة توجيه الرسالة إلى…",
  "پیام متنی منتقل شد.": "تمت إعادة توجيه الرسالة النصية.",
  "متن کپی شد": "تم نسخ النص",
  "این پیام متن ندارد": "لا تحتوي هذه الرسالة على نص",
  "دستگاه‌های متصل به حساب": "الأجهزة المتصلة بالحساب",
  "تازه‌سازی نشست‌ها": "تحديث الجلسات",
  "مدیریت کاربران مسدودشده": "إدارة المستخدمين المحظورين",
  "نمایش و حریم خصوصی": "العرض والخصوصية",
  "وضعیت حضور آنلاین": "حالة الاتصال",
  "توضیح امنیت": "معلومات الأمان",
  "شناسه پایدار و لینک نمایه": "المعرّف الدائم ورابط الملف الشخصي",
  "پایان نشست فعلی": "إنهاء الجلسة الحالية",
  "نام نمایشی نمی‌تواند خالی باشد": "لا يمكن أن يكون الاسم المعروض فارغاً",
  "کد رنگ معتبر نیست.": "رمز اللون غير صالح.",
  "رنگ برنامه ذخیره شد.": "تم حفظ لون التطبيق.",
  "بازگشت به رنگ پیش‌فرض": "استعادة اللون الافتراضي",
  "انتخاب پوسته": "اختيار السمة",
  "مات Aero (پیشنهادی)": "Aero Matte (موصى به)",
  "روشن": "فاتح",
  "تیره": "داكن",
  "رنگ اصلی": "اللون الرئيسي",
  "ذخیره زبان و جهت": "حفظ اللغة والاتجاه",
  "زبان رابط": "لغة الواجهة",
  "جهت نمایش مستقل از زبان": "اتجاه العرض بشكل مستقل عن اللغة",
  "راست به چپ (RTL)": "من اليمين إلى اليسار (RTL)",
  "چپ به راست (LTR)": "من اليسار إلى اليمين (LTR)",
  "اطلاعات نمایه": "معلومات الملف الشخصي",
  "تغییر آیدی": "تغيير اسم المستخدم",
  "تغییر رمز عبور": "تغيير كلمة المرور",
  "رمز فعلی (در صورت داشتن رمز)": "كلمة المرور الحالية (إن وُجدت)",
  "رمز جدید": "كلمة المرور الجديدة",
  "تکرار رمز جدید": "تأكيد كلمة المرور الجديدة",
  "ذخیره رمز عبور": "حفظ كلمة المرور",
  "نام گروه را وارد کنید": "أدخل اسم المجموعة",
  "نام کانال را وارد کنید": "أدخل اسم القناة",
  "همه گفتگوها": "كل المحادثات",
  "گفتگوی خصوصی": "محادثة خاصة",
  "کانال": "قناة",
  "گروه": "مجموعة",
  "بازبینی و مدیریت گفتگو": "مراجعة المحادثة وإدارتها",
  "حذف گفتگو": "حذف المحادثة",
  "انتقال به بایگانی": "أرشفة",
  "خارج‌کردن از بایگانی": "إلغاء الأرشفة",
  "سنجاق گفتگو": "تثبيت المحادثة",
  "برداشتن سنجاق گفتگو": "إلغاء تثبيت المحادثة",
  "آیدی اعضا (اختیاری، با ویرگول جدا کنید)": "معرّفات الأعضاء (اختياري، افصل بينها بفواصل)",
  "برای ساخت گروه فقط با حساب خودتان، فهرست اعضا را خالی بگذارید.": "اترك قائمة الأعضاء فارغة لإنشاء مجموعة بحسابك فقط.",
  "برای ساخت کانال فقط با حساب خودتان، فهرست اعضا را خالی بگذارید.": "اترك قائمة الأعضاء فارغة لإنشاء قناة بحسابك فقط.",
  "این فروشگاه، فهرست قابلیت‌های داخلی Limo Chat است؛ برنامه‌های بیرونی از این بخش نصب نمی‌شوند.": "يعرض هذا المتجر ميزات Limo Chat المدمجة؛ ولا يثبت تطبيقات خارجية.",
  "جستجوی آیدی و شروع گفتگوی خصوصی": "ابحث عن معرّف وابدأ محادثة خاصة",
  "اتاق‌های عمومی را پیدا کن، به گفتگوهای موضوعی بپیوند و جامعه خودت را بساز.": "اكتشف الغرف العامة وانضم إلى المحادثات حسب الموضوع وأنشئ مجتمعك.",
  "مشاهده امکانات و مدیریت درخواست اشتراک": "استكشف المزايا وأدر طلبات الاشتراك"
};
  const localeOriginalText = new WeakMap();
  const localeOriginalAttrs = new WeakMap();
  function applyBasicLocale(locale,root=document.body){
    if(!root)return;
    const dictionary=locale==='en'?basicTranslations:locale==='ar'?arabicTranslations:null;
    const translateText=node=>{
      if(!node||node.nodeType!==Node.TEXT_NODE)return;
      if(node.parentElement?.closest('script,style,textarea,input,[contenteditable="true"],.msg-text,.message-bubble,.l14-secure-msg,.chat-preview,.user-content,[data-no-translate]'))return;
      const raw=localeOriginalText.has(node)?localeOriginalText.get(node):node.nodeValue;
      if(!localeOriginalText.has(node))localeOriginalText.set(node,raw);
      if(!dictionary){if(node.nodeValue!==raw)node.nodeValue=raw;return;}
      const key=raw.trim(),translated=dictionary[key];
      if(translated){const next=raw.replace(key,translated);if(node.nodeValue!==next)node.nodeValue=next;}
      else if(node.nodeValue!==raw)node.nodeValue=raw;
    };
    const translateAttributes=el=>{
      if(!el||el.nodeType!==Node.ELEMENT_NODE)return;
      if(el.closest('script,style,textarea,input,[contenteditable="true"],.msg-text,.message-bubble,.l14-secure-msg,.chat-preview,.user-content,[data-no-translate]'))return;
      for(const attr of ['placeholder','aria-label','title']){
        if(!el.hasAttribute(attr))continue;
        let saved=localeOriginalAttrs.get(el);if(!saved){saved={};localeOriginalAttrs.set(el,saved);}
        const raw=attr in saved?saved[attr]:el.getAttribute(attr);
        if(!(attr in saved))saved[attr]=raw;
        const translated=dictionary?.[raw];
        const next=translated||raw;
        if(el.getAttribute(attr)!==next)el.setAttribute(attr,next);
      }
    };
    if(root.nodeType===Node.TEXT_NODE){translateText(root);return;}
    if(root.nodeType!==Node.ELEMENT_NODE&&root.nodeType!==Node.DOCUMENT_FRAGMENT_NODE)return;
    if(root.nodeType===Node.ELEMENT_NODE)translateAttributes(root);
    const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let node;
    while((node=walker.nextNode()))translateText(node);
    if(root.querySelectorAll)root.querySelectorAll('[placeholder],[aria-label],[title]').forEach(translateAttributes);
  }


  function renderProfileId(){
    const me=user();if(!me)return;const publicId=`limo_${me.uid.replace(/-/g,'').slice(0,12)}`;const profileUrl=core.getBaseUrl()+`?user=${encodeURIComponent(me.username)}`;
    featureHeader('Limo ID · هویت دیجیتال');
    setBody(`<div class="limo-v2-card" style="text-align:center"><div class="limo-v2-stat">${esc(publicId)}</div><p class="limo-v2-muted">شناسه پایدار حساب؛ برای جستجوی کاربر همچنان از @نام‌کاربری استفاده کن.</p><button class="limo-v2-btn" onclick="LimoV2.copyText('${publicId}')">کپی Limo ID</button><button class="limo-v2-btn secondary" onclick="LimoV2.copyText('${esc(profileUrl)}')">کپی لینک پروفایل</button></div><div class="limo-v2-note">این شناسه از UUID حساب ساخته شده و برای کپی و شناسایی پایدار است. لینک نمایه برای اشتراک‌گذاری آیدی کاربری است؛ گفتگوی مستقیم از جستجوی @نام‌کاربری در برنامه باز می‌شود.</div>`);
  }
  async function copyText(value){try{await navigator.clipboard.writeText(value);toast('کپی شد.');}catch{toast(value);}}

  // ------------------------- OFFLINE OUTBOX -------------------------
  function readOutbox(){try{return JSON.parse(localStorage.getItem(offlineKey())||'[]');}catch{return[];}}
  function writeOutbox(items){localStorage.setItem(offlineKey(),JSON.stringify(items.slice(-100)));}
  const baseSend=window.sendMessage;
  window.sendMessage=async()=>{
    if(navigator.onLine)return baseSend();
    const c=chat(),me=user(),input=$('message-input'),text=input?.value.trim();
    if(!me||!text||!['private','global'].includes(c.type)||!c.id)return toast('صف آفلاین فقط برای گفتگوی خصوصی و عمومی فعال است.');
    const ttl=Number($('limo-expiry-select')?.value||0);
    const queue=readOutbox();queue.push({id:crypto.randomUUID(),type:c.type,chatId:c.id,text,ttl,createdAt:new Date().toISOString()});writeOutbox(queue);input.value='';toast('اینترنت قطع است؛ پیام در صف محلی ذخیره شد و پس از اتصال ارسال می‌شود.');
  };
  async function flushOutbox(){
    if(!navigator.onLine||!user())return;const queue=readOutbox();if(!queue.length)return;
    const remaining=[];
    for(let i=0;i<queue.length;i++){
      const item=queue[i],me=user();let table=item.type==='global'?'global_messages':'messages';const payload={sender_id:me.uid,sender_name:me.displayName||me.username,text:item.text,client_message_id:item.id,expires_in_seconds:Number(item.ttl)||0};if(item.type==='private')payload.chat_id=item.chatId;
      const {error}=await db.from(table).insert(payload);
      if(error && error.code==='23505'){const {data:existing,error:lookupError}=await db.from(table).select('id').eq('sender_id',me.uid).eq('client_message_id',item.id).maybeSingle();if(lookupError||!existing){remaining.push(item,...queue.slice(i+1));toast('بررسی ارسال قبلی پیام ناموفق بود؛ پیام در صف حفظ شد.');break;}}
      else if(error){remaining.push(item,...queue.slice(i+1));toast('بعضی پیام‌های صف آفلاین هنوز ارسال نشدند؛ دوباره تلاش می‌شود.');break;}
    }
    writeOutbox(remaining);if(!remaining.length&&queue.length)toast(`${queue.length} پیام آفلاین ارسال شد.`);
    const c=chat();if(c.id)core.refreshMessages?.(c.id);
  }
  window.addEventListener('online',()=>{toast('اتصال اینترنت برقرار شد.');flushOutbox();});
  window.addEventListener('offline',()=>toast('اینترنت قطع شد؛ پیام‌های متنی قابل صف‌بندی هستند.'));

  // ------------------------- SETTINGS DIAGNOSTICS -------------------------
  function renderDiagnostics(){
    featureHeader('بررسی اتصال و عیب‌یابی');
    setBody(`<div class="limo-v2-card"><h3>وضعیت سرویس‌های لیمو</h3><p class="limo-v2-muted">این صفحه وضعیت نشست و دسترسی واقعی به بخش‌های اصلی Supabase را می‌سنجد. هیچ اطلاعات محرمانه یا کلید مدیریتی نمایش داده نمی‌شود.</p><button class="limo-v2-btn" onclick="LimoV2.runDiagnostics()"><i class="fa-solid fa-rotate"></i> اجرای دوباره آزمایش‌ها</button></div><div id="diagnostic-results" class="limo-v2-card">در حال بررسی…</div><div class="limo-v2-note">نتیجه موفق یعنی درخواست از همین مرورگر پاسخ گرفته است؛ این آزمایش جای تست بار، ممیزی امنیتی یا بررسی تنظیمات داشبورد Supabase را نمی‌گیرد.</div>`);
    runDiagnostics();
  }
  async function runDiagnostics(){
    const root=$('diagnostic-results');if(!root)return;root.textContent='در حال اجرای آزمایش‌ها…';
    const results=[];const add=(name,ok,detail)=>results.push({name,ok,detail:String(detail||'')});
    add('اتصال اینترنت',navigator.onLine,navigator.onLine?'مرورگر آنلاین است.':'مرورگر حالت آفلاین را گزارش می‌کند.');
    const me=user();add('نشست کاربر',!!me?.uid,me?.username?`واردشده با @${me.username}`:'نشست فعال کاربری پیدا نشد.');
    if(me?.uid){
      const tests=[
        ['پروفایل کاربر',()=>db.from('profiles').select('id,username,is_premium,premium_expires_at,is_suspended').eq('id',me.uid).single(),d=>`@${d.username||me.username} · ${d.is_premium&&(!d.premium_expires_at||Date.parse(d.premium_expires_at)>Date.now())?'Premium':'Free'} · ${d.is_suspended?'تعلیق‌شده':'فعال'}`],
        ['تنظیمات ذخیره‌شده',()=>db.from('user_settings').select('user_id').eq('user_id',me.uid).maybeSingle(),d=>d?'رکورد تنظیمات در دیتابیس موجود است.':'رکوردی هنوز ساخته نشده؛ اولین تغییر تنظیمات آن را ایجاد می‌کند.'],
        ['جدول گفتگوی عمومی',()=>db.from('global_messages').select('id',{count:'exact',head:true}),d=>`دسترسی خواندن موفق · ${d.count??'تعداد نامشخص'} پیام`],
        ['فهرست اتاق‌های World',()=>db.from('limo_public_rooms').select('id',{count:'exact',head:true}).eq('is_public',true).eq('is_archived',false),d=>`دسترسی خواندن موفق · ${d.count??'تعداد نامشخص'} اتاق`],
        ['فضاهای همکاری',()=>db.from('limo_spaces').select('id',{count:'exact',head:true}),d=>`دسترسی خواندن موفق · ${d.count??'تعداد نامشخص'} فضا`]
      ];
      const checks=await Promise.all(tests.map(async([name,call,format])=>{
        try{const {data,error,count}=await call();if(error)throw error;return {name,ok:true,detail:format({data,count})};}
        catch(error){return {name,ok:false,detail:error.message||'درخواست ناموفق بود.'};}
      }));
      checks.forEach(item=>add(item.name,item.ok,item.detail));
    }else add('دیتابیس کاربر',false,'برای آزمایش جدول‌ها ابتدا وارد حساب شوید.');
    add('Service Worker',!!navigator.serviceWorker?.controller,navigator.serviceWorker?.controller?'پوسته برنامه تحت کنترل Service Worker است.':'هنوز کنترل فعال ندارد؛ صفحه را پس از انتشار با HTTPS دوباره باز کن.');
    add('اعلان مرورگر','Notification' in window,('Notification' in window)?`مجوز مرورگر: ${Notification.permission}`:'این مرورگر API اعلان را پشتیبانی نمی‌کند.');
    const perf=window.LimoPerformanceDiagnostics?.snapshot?.();
    if(perf){
      const recent=perf.modules.slice(-5);
      if(recent.length){
        const failed=recent.filter(item=>item.status!=='success');
        add('زمان بارگذاری ماژول‌ها',failed.length===0,recent.map(item=>item.name+': '+item.durationMs+'ms'+(item.status==='failed'?' · ناموفق':'')).join(' | '));
      }
      if(perf.longTaskSupported){
        const longest=perf.longTasks.reduce((max,item)=>Math.max(max,item.durationMs),0);
        add('مکث سنگین رابط کاربری',longest<150,longest?`بیشترین مکث ثبت‌شده: ${longest}ms (آستانه ۱۵۰ms)`:'مکث طولانی ثبت نشده است.');
      }
    }
    root.replaceChildren();const summary=document.createElement('div');summary.className='limo-v2-stat';const passed=results.filter(x=>x.ok).length;summary.textContent=`${passed} از ${results.length} آزمایش موفق`;root.append(summary);
    results.forEach(result=>{const row=document.createElement('div');row.className='setting-line';const left=document.createElement('span');left.textContent=result.name;const badge=document.createElement('b');badge.textContent=result.ok?'موفق':'ناموفق';badge.style.color=result.ok?'#278a39':'#c43a3a';row.append(left,badge);const detail=document.createElement('small');detail.className='limo-v2-muted';detail.style.display='block';detail.style.width='100%';detail.textContent=result.detail;root.append(row,detail);});
  }

  // ------------------------- APP INSTALL / STATUS -------------------------
  let installPrompt=null;
  window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();installPrompt=event;});
  async function installApp(){if(!installPrompt)return toast('برای نصب، از منوی مرورگر گزینه Add to Home Screen را انتخاب کن.');installPrompt.prompt();await installPrompt.userChoice;installPrompt=null;}

  // Expose a very small, explicit feature API for static HTML handlers.
  window.LimoV2={
    renderWorld,loadWorld,filterWorld,openCreateRoom,closeCreateRoom,createRoom,openRoom,sendRoomMessage,leaveRoom,createPoll,toggleRoomVoice,beginRoomExpiryHold,endRoomExpiryHold,cancelRoomExpiryHold,handleRoomSendClick,openRoomExpiryMenu,closeRoomExpiryMenu,setRoomMessageExpiry,
    renderSpace,createSpace,joinSpace,copySpaceInvite,addTask,addNote,sendSpaceMessage,setSpaceTab,toggleSpacePanel,filterSpaces,toggleSpaceInfo,handleSpaceMessageKeydown,resizeSpaceComposer,renderAI,aiAsk,aiTranslate,aiSummarize,aiTasks,aiLinks,aiSearch,aiReply,copyAI,sharePremium,
    renderMini,miniDice,miniCalculator,calcRun,miniText,textStats,miniPicker,pickOption,
    renderSchedule,saveScheduled,renderPremium,selectPremiumPlan,renderLanguage,saveLanguage,renderProfileId,renderInstall,renderDiagnostics,runDiagnostics,copyText,startMainVoiceNote,applyBasicLocale,openUser,chooseRoomMedia,uploadRoomMedia,requestPremium,copyPremiumRequest,startPrivateChat,loadOlderRoomMessages,
    installApp,flushOutbox,loadRoomMessages,renderProfileContent,renderPublicProfileContent,openProfileStory,openStoryForUser,closeProfileStoryViewer,updateProfileComposerUI,clearProfileComposerImage
  };

  const featureRender=(key)=>{
    if(needAuth())return true;
    const pages={world:renderWorld,space:renderSpace,ai:renderAI,mini:renderMini,schedule:renderSchedule,premium:renderPremium,language:renderLanguage,limoid:renderProfileId,install:renderInstall,diagnostics:renderDiagnostics};
    if(pages[key]){pages[key]();return true;}return false;
  };
  window.renderSubMenu=(key)=>{try{if(featureRender(key))return;baseRender(key);}catch(error){console.error('Settings page failed:',key,error);featureHeader('خطا در بارگذاری تنظیمات');setBody(`<div class="limo-v2-card"><h3>این بخش بارگذاری نشد</h3><p class="limo-v2-muted">${esc(error?.message||'خطای نامشخص')}</p><button class="limo-v2-btn secondary" onclick="LimoV2.renderWorld()">بازگشت به جهان لیمو</button></div>`);}};
  window.startLimoVoiceNote=startMainVoiceNote;
  window.stopLimoVoiceNote=async()=>{if(mainRecorder?.state==='recording'){const wait=Math.max(0,500-(Date.now()-mainRecordingStartedAt));if(wait)await new Promise(resolve=>setTimeout(resolve,wait));if(mainRecorder?.state==='recording')mainRecorder.stop();}$('voice-record-button')?.classList.remove('recording');window.setComposerRecordingUI?.(false);};
  window.toggleLimoVoiceNote=async()=>{if(mainRecorder?.state==='recording'){await window.stopLimoVoiceNote();return;}if(mainVoiceStarting)return;await startMainVoiceNote();};

  const activeLocale=()=>['fa','en','ar'].includes(prefs().locale)?prefs().locale:'fa';
  document.documentElement.lang=activeLocale();document.documentElement.dir=prefs().direction==='ltr'?'ltr':'rtl';
  applyBasicLocale(activeLocale(),document.body);
  // Translate only newly inserted nodes. Watching characterData caused every
  // translation to re-trigger a full-page scan and made chat/media interactions sluggish.
  const localeObserver=new MutationObserver(records=>{
    const locale=activeLocale();
    for(const record of records)for(const node of record.addedNodes)applyBasicLocale(locale,node);
  });
  localeObserver.observe(document.body,{childList:true,subtree:true});

  // On sign-in, attempt due scheduled messages and queued text. This is not a push daemon:
  // the client must be open unless pg_cron is enabled in the Supabase project.
  setTimeout(()=>{if(user())flushOutbox();},1200);
  let userShortcutHandled=false;
  const openShortcut=async()=>{
    if(!user())return;
    const params=new URLSearchParams(location.search);
    const openTarget=params.get('open');
    if(openTarget&&!userShortcutHandled){const routes={world:'world',premium:'premium',install:'install'};const route=routes[openTarget];if(route){userShortcutHandled=true;try{window.openSubMenu?.(route);}catch(error){console.warn('App deep link:',error);toast('بازکردن مقصد لینک انجام نشد.');}finally{history.replaceState({},'',location.pathname+location.hash);}return;}}
    const chatId=params.get('chat');
    if(chatId && !userShortcutHandled){
      userShortcutHandled=true;
      try{
        if(chatId==='global'){await window.openChatRoom?.('global','گفتگوی عمومی','./logo.svg',[],'global');}
        else {const {data:member,error}=await db.from('chat_members').select('chat_id').eq('chat_id',chatId).eq('user_id',user().uid).maybeSingle();if(error||!member)throw new Error('این گفتگو برای حساب شما قابل دسترسی نیست.');await window.openChatRoom?.(chatId,'گفتگوی خصوصی','',[],'private');}
      }catch(error){toast('بازکردن گفتگو از اعلان ناموفق بود: '+(error.message||''));}
      finally{history.replaceState({},'',location.pathname+location.hash);}
      return;
    }
    const username=String(params.get('user')||'').replace(/^@/,'').trim().toLowerCase();
    if(!username||userShortcutHandled)return;
    userShortcutHandled=true;
    try{
      const {data,error}=await db.from('profiles').select('id,username,display_name,avatar_url').eq('username',username).maybeSingle();
      if(error)throw error;
      if(!data){toast('این پروفایل پیدا نشد یا نمایش عمومی آن غیرفعال است.');return;}
      if(data.id===user().uid)core.openSubMenu?.('account');
      else if(typeof window.startPrivateChat==='function')await window.startPrivateChat(data.id,data.display_name||data.username,data.avatar_url);
      else toast('امکان بازکردن گفتگوی خصوصی فراهم نشد.');
    }catch(error){console.warn('Profile shortcut:',error);toast('بازکردن پروفایل ناموفق بود؛ دوباره تلاش کن.');}
    finally{history.replaceState({},'',location.pathname+location.hash);}
  };
  window.addEventListener('limo:session-ready',openShortcut);
  setTimeout(openShortcut,1800);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&user())flushOutbox();});
})();
