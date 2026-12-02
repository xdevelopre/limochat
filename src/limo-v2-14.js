/* Limo Chat 2.14 — Complete workspace extension.
 * Uses the authenticated Supabase client only. No service-role key or plaintext
 * secure-chat payloads are sent to the database.
 */
(() => {
  'use strict';
  const core = window.LimoCore;
  if (!core || !core.supabase) throw new Error('LimoCore bridge is unavailable for Limo 2.14');
  const db = core.supabase;
  const $ = id => document.getElementById(id);
  const user = () => core.getUser ? core.getUser() : null;
  const uid = () => user() && user().uid ? user().uid : null;
  const prefs = () => core.getPrefs ? core.getPrefs() : {};
  const toast = message => core.showToast ? core.showToast(message) : window.alert(message);
  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const t = (fa, en) => prefs().locale === 'en' ? en : fa;
  const isUuid = value => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value || ''));
  const requireUser = () => {
    if (uid()) return true;
    toast(t('برای استفاده از این بخش ابتدا وارد حساب شوید.','Sign in to use this feature.'));
    window.closeSubMenu && window.closeSubMenu();
    window.navigateTo && window.navigateTo('auth');
    return false;
  };
  const setPage = (title, html) => {
    const heading = $('submenu-title'), body = $('submenu-body'), panel = $('submenu');
    if (heading) heading.textContent = title;
    if (body) body.innerHTML = html;
    if (panel) panel.classList.add('active');
  };
  const style = document.createElement('style');
  style.id = 'limo-v214-style';
  style.textContent = [
    '.l14-card{background:var(--panel-solid);border:1px solid var(--border);border-radius:20px;padding:14px;margin:0 0 12px;box-shadow:0 4px 16px rgba(0,0,0,.035)}',
    '.l14-card h3{margin:0 0 8px;font-size:14px}.l14-muted{color:var(--muted);font-size:11px;line-height:1.9}',
    '.l14-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}',
    '.l14-tile{border:1px solid var(--border);border-radius:17px;background:var(--panel-solid);color:var(--text);padding:13px 10px;text-align:right;min-height:100px}',
    '.l14-tile i{display:grid;place-items:center;width:39px;height:39px;border-radius:13px;background:var(--primary-soft);color:var(--primary-dark);font-size:17px;margin-bottom:8px}',
    '.l14-tile b,.l14-tile small{display:block}.l14-tile b{font-size:12px}.l14-tile small{font-size:9px;color:var(--muted);line-height:1.7;margin-top:3px}',
    '.l14-input,.l14-textarea{display:block;width:100%;border:1px solid var(--border);border-radius:13px;background:var(--bg);color:var(--text);padding:11px 12px;margin:8px 0;font:inherit;font-size:12px;min-width:0}',
    '.l14-textarea{min-height:90px;resize:vertical;line-height:1.8}',
    '.l14-btn{border:0;border-radius:13px;padding:10px 13px;background:var(--primary);color:#15200f;font:inherit;font-size:11px;font-weight:850;margin:4px 3px 4px 0}',
    '.l14-btn.secondary{background:var(--primary-soft);color:var(--primary-dark);border:1px solid var(--border)}.l14-btn.danger{background:rgba(220,65,65,.12);color:#c33}',
    '.l14-row{display:flex;align-items:center;gap:9px;flex-wrap:wrap}.l14-row>*{flex:1}.l14-row .l14-btn{flex:none}',
    '.l14-list{display:grid;gap:9px}.l14-item{background:var(--panel-solid);border:1px solid var(--border);border-radius:16px;padding:12px}',
    '.l14-item-head{display:flex;align-items:center;justify-content:space-between;gap:8px}.l14-item-head b{font-size:12px}.l14-item small{font-size:10px;color:var(--muted)}',
    '.l14-tabs{display:flex;gap:7px;margin:0 0 12px}.l14-tabs button{flex:1;border:1px solid var(--border);border-radius:12px;padding:10px 6px;background:var(--panel-solid);color:var(--muted);font:inherit;font-size:11px}.l14-tabs button.active{background:var(--primary-soft);border-color:var(--primary);color:var(--primary-dark);font-weight:850}',
    '.l14-theme{display:flex;align-items:center;gap:9px;border:1px solid var(--border);border-radius:13px;padding:10px;background:var(--panel-solid);color:var(--text);font:inherit;font-size:11px;text-align:right;width:100%}.l14-swatch{width:26px;height:26px;border-radius:9px;display:inline-block;flex:none}',
    '.l14-post{background:var(--panel-solid);border:1px solid var(--border);border-radius:17px;padding:13px;margin:9px 0}.l14-post p{white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px;line-height:1.9;margin:10px 0}',
    '.l14-secure-msg{border-radius:13px;padding:10px;margin:7px 0;background:var(--bg);font-size:12px;line-height:1.9;overflow-wrap:anywhere}.l14-secure-msg.mine{background:var(--primary-soft)}',
    '.l14-status{padding:10px;border-radius:12px;background:var(--primary-soft);font-size:10px;line-height:1.8;margin:8px 0}',
    'html[data-theme="neon"]{--primary:#c6ff00;--primary-dark:#b7ef00;--primary-soft:rgba(198,255,0,.14);--bg:#090d14;--panel:rgba(17,24,34,.88);--panel-solid:#121b27;--chat-bg:#090f16;--text:#eff7ff;--muted:#9cabb8;--border:rgba(210,240,255,.13);--out:#26391c;--in:#182735;color-scheme:dark}'
  ].join('');
  if (!document.getElementById(style.id)) document.head.appendChild(style);

  /* ------------------------------ LIMO SHELL ------------------------------ */
  const themes = [
    {id:'aero',name:'Aero Glass',fa:'شیشه‌ای روشن',color:'#91d832'},
    {id:'light',name:'Pure Light',fa:'روشن ساده',color:'#58ae24'},
    {id:'dark',name:'Midnight',fa:'تیره',color:'#a5e65c'},
    {id:'carbon',name:'Carbon Black',fa:'کربن مشکی',color:'#c6f36a'},
    {id:'neon',name:'Neon Lime',fa:'نئون لیمویی',color:'#c6ff00'}
  ];
  function renderShell() {
    if (!requireUser()) return;
    const current = themes.find(x => x.id === prefs().theme) || themes[0];
    const swatches = themes.map(x => '<button class="l14-theme" onclick="LimoV214.setTheme(\'' + x.id + '\')"><span class="l14-swatch" style="background:' + x.color + '"></span><span style="flex:1"><b>' + x.name + '</b><small style="display:block;color:var(--muted)">' + x.fa + '</small></span>' + (current.id === x.id ? '<i class="fa-solid fa-check" style="color:var(--primary-dark)"></i>' : '') + '</button>').join('');
    const accent = /^#[0-9a-f]{6}$/i.test(prefs().primary || '') ? prefs().primary : '#91d832';
    setPage('Limo Shell · ' + t('شخصی‌سازی پوسته','Theme studio'),
      '<div class="l14-card"><h3>' + t('پوسته‌های آماده','Ready-made themes') + '</h3><p class="l14-muted">' + t('انتخاب پوسته روی همین دستگاه اعمال و در تنظیمات حساب ذخیره می‌شود.','Themes are applied on this device and saved to your account preferences.') + '</p><div class="l14-list">' + swatches + '</div></div>' +
      '<div class="l14-card"><h3>' + t('رنگ اختصاصی','Custom accent color') + '</h3><div class="l14-row"><input id="l14-accent" type="color" value="' + accent + '" style="height:46px;max-width:90px;border:0;background:transparent"><button class="l14-btn" onclick="LimoV214.applyAccent()">' + t('اعمال رنگ','Apply color') + '</button></div><p class="l14-muted">' + t('رنگ انتخابی به‌عنوان رنگ اصلی رابط استفاده می‌شود.','The selected color becomes the primary interface accent.') + '</p></div>' +
      '<div class="l14-card"><h3>' + t('بازنشانی ظاهر','Reset appearance') + '</h3><button class="l14-btn secondary" onclick="LimoV214.resetShell()">' + t('بازگشت به Aero','Restore Aero defaults') + '</button></div>');
  }
  async function setTheme(name) {
    if (!themes.some(x => x.id === name)) return;
    document.documentElement.dataset.theme = name;
    try { await core.setPref('theme', name); toast(t('پوسته ذخیره شد.','Theme saved.')); }
    catch (error) { toast(t('ذخیره پوسته ناموفق بود: ','Could not save theme: ') + error.message); }
    renderShell();
  }
  async function applyAccent() {
    const input = $('l14-accent'), value = input ? input.value : '';
    if (!/^#[0-9a-f]{6}$/i.test(value)) return toast(t('کد رنگ معتبر نیست.','Invalid color value.'));
    document.documentElement.style.setProperty('--primary', value);
    document.documentElement.style.setProperty('--primary-dark', value);
    document.documentElement.style.setProperty('--primary-soft', 'color-mix(in srgb,' + value + ' 16%, transparent)');
    try { await core.setPref('primary', value); toast(t('رنگ دلخواه ذخیره شد.','Custom accent saved.')); }
    catch (error) { toast(t('ذخیره رنگ ناموفق بود: ','Could not save accent: ') + error.message); }
  }
  async function resetShell() {
    document.documentElement.dataset.theme = 'aero';
    document.documentElement.style.removeProperty('--primary');
    document.documentElement.style.removeProperty('--primary-dark');
    document.documentElement.style.removeProperty('--primary-soft');
    try { await core.setPref('theme', 'aero'); await core.setPref('primary', '#91d832'); toast(t('ظاهر پیش‌فرض بازیابی شد.','Default appearance restored.')); }
    catch (error) { toast(error.message); }
    renderShell();
  }

  /* ------------------------------ APP CENTER ----------------------------- */
  function go(key) { if (typeof window.openSubMenu === 'function') window.openSubMenu(key); }
  function renderAppCenter() {
    if (!requireUser()) return;
    const tiles = [
      ['fa-address-book','مخاطبان','Contact Notebook','contacts','ذخیره مخاطبان در حساب'],
      ['fa-earth-americas','Limo World','شبکه اجتماعی و مشاغل','worldplus','پست، دنبال‌کردن و فرصت شغلی'],
      ['fa-lock','Security Chat','گفتگوی رمزنگاری‌شده آزمایشی','secure','رمزنگاری روی دستگاه'],
      ['fa-palette','Limo Shell','پوسته و رنگ اختصاصی','shell','شخصی‌سازی رابط'],
      ['fa-cubes','Limo Mini','مینی‌اپ‌ها و ابزارها','mini','ابزارهای سبک داخلی'],
      ['fa-wand-magic-sparkles','Limo AI','دستیار داخلی','ai','خلاصه‌سازی و ابزارهای هوشمند'],
      ['fa-users','Limo Space','فضاهای همکاری','space','وظایف و یادداشت‌های مشترک'],
      ['fa-clock','پیام زمان‌دار','Scheduled messages','schedule','ارسال در زمان تعیین‌شده'],
      ['fa-globe','اتاق‌های عمومی','Public rooms','world','گفتگوهای موضوعی'],
      ['fa-stethoscope','عیب‌یابی','Diagnostics','diagnostics','آزمون اتصال و سرویس‌ها']
    ];
    const html = tiles.map(x => '<button class="l14-tile" onclick="LimoV214.go(\'' + x[3] + '\')"><i class="fa-solid ' + x[0] + '"></i><b>' + x[1] + '</b><small>' + x[4] + '</small></button>').join('');
    setPage('Limo App Center', '<div class="l14-card"><h3>' + t('مرکز برنامه‌های لیمو','Limo app center') + '</h3><p class="l14-muted">' + t('بخش‌های فعال برنامه از اینجا در دسترس هستند. قابلیت‌های بیرونی که هنوز سرویس واقعی ندارند، به‌عنوان فعال نمایش داده نمی‌شوند.','Launch working Limo modules here. External services without a live backend are not presented as active.') + '</p><div class="l14-grid">' + html + '</div></div>');
  }

  /* --------------------------- CONTACT NOTEBOOK -------------------------- */
  let contacts = [];
  let editingContact = null;
  function renderContacts() {
    if (!requireUser()) return;
    editingContact = null;
    setPage(t('دفترچه مخاطبان','Contact Notebook'),
      '<div class="l14-card"><h3>' + t('افزودن مخاطب','Add a contact') + '</h3><input id="l14-contact-name" class="l14-input" maxlength="100" placeholder="' + t('نام مخاطب *','Contact name *') + '">' +
      '<div class="l14-row"><input id="l14-contact-user" class="l14-input" maxlength="30" dir="ltr" placeholder="@username"><input id="l14-contact-phone" class="l14-input" maxlength="40" dir="ltr" placeholder="' + t('شماره تلفن','Phone') + '"></div>' +
      '<textarea id="l14-contact-notes" class="l14-textarea" maxlength="1500" placeholder="' + t('یادداشت خصوصی برای این مخاطب','Private note about this contact') + '"></textarea>' +
      '<button class="l14-btn" id="l14-contact-save" onclick="LimoV214.saveContact()">' + t('ذخیره مخاطب','Save contact') + '</button><button class="l14-btn secondary" onclick="LimoV214.cancelContactEdit()">' + t('پاک‌کردن فرم','Clear form') + '</button></div>' +
      '<div class="l14-card"><input id="l14-contact-search" class="l14-input" placeholder="' + t('جستجو در دفترچه','Search notebook') + '" oninput="LimoV214.filterContacts(this.value)"><div id="l14-contact-list" class="l14-list">' + t('در حال بارگذاری…','Loading…') + '</div></div>');
    loadContacts();
  }
  async function loadContacts() {
    const target = $('l14-contact-list');
    if (!target || !uid()) return;
    const result = await db.from('limo_contacts').select('id,display_name,username,phone,notes,linked_user_id,created_at,updated_at').eq('owner_id', uid()).order('updated_at', {ascending:false}).limit(200);
    if (result.error) {
      target.innerHTML = '<div class="l14-status">' + t('جدول دفترچه هنوز در دیتابیس ساخته نشده است. ابتدا Migration نسخه ۲.۱۴ را اجرا کنید. جزئیات: ','Run the Limo 2.14 SQL migration first. Details: ') + esc(result.error.message) + '</div>';
      return;
    }
    contacts = result.data || [];
    filterContacts($('l14-contact-search') ? $('l14-contact-search').value : '');
  }
  function filterContacts(query) {
    const target = $('l14-contact-list');
    if (!target) return;
    const q = String(query || '').trim().toLocaleLowerCase();
    const list = contacts.filter(c => !q || [c.display_name,c.username,c.phone,c.notes].join(' ').toLocaleLowerCase().includes(q));
    if (!list.length) { target.innerHTML = '<div class="l14-status">' + t('مخاطبی پیدا نشد.','No contacts found.') + '</div>'; return; }
    target.innerHTML = list.map(c =>
      '<article class="l14-item"><div class="l14-item-head"><b>' + esc(c.display_name) + '</b><small>' + (c.username ? '@' + esc(c.username) : '') + '</small></div>' +
      (c.phone ? '<small dir="ltr">' + esc(c.phone) + '</small>' : '') +
      (c.notes ? '<p class="l14-muted">' + esc(c.notes) + '</p>' : '') +
      '<div><button class="l14-btn secondary" onclick="LimoV214.startContactChat(\'' + esc(c.id) + '\')">' + t('گفتگو','Chat') + '</button>' +
      '<button class="l14-btn secondary" onclick="LimoV214.editContact(\'' + esc(c.id) + '\')">' + t('ویرایش','Edit') + '</button>' +
      '<button class="l14-btn danger" onclick="LimoV214.deleteContact(\'' + esc(c.id) + '\')">' + t('حذف','Delete') + '</button></div></article>'
    ).join('');
  }
  async function saveContact() {
    if (!requireUser()) return;
    const name = $('l14-contact-name') ? $('l14-contact-name').value.trim() : '';
    const username = $('l14-contact-user') ? $('l14-contact-user').value.trim().replace(/^@/,'').toLowerCase() : '';
    const phone = $('l14-contact-phone') ? $('l14-contact-phone').value.trim() : '';
    const notes = $('l14-contact-notes') ? $('l14-contact-notes').value.trim() : '';
    if (name.length < 1) return toast(t('نام مخاطب را وارد کنید.','Enter a contact name.'));
    if (username && !/^[a-z0-9_.]{3,24}$/.test(username)) return toast(t('فرمت آیدی معتبر نیست.','Username format is invalid.'));
    let linked_user_id = null;
    if (username) {
      const lookup = await db.from('profiles').select('id').eq('username', username).maybeSingle();
      if (!lookup.error && lookup.data) linked_user_id = lookup.data.id;
    }
    const row = {owner_id:uid(),display_name:name,username:username || null,phone:phone || null,notes:notes || null,linked_user_id:linked_user_id};
    const result = editingContact
      ? await db.from('limo_contacts').update(row).eq('id', editingContact).eq('owner_id', uid()).select('id').maybeSingle()
      : await db.from('limo_contacts').insert(row).select('id').maybeSingle();
    if (result.error) return toast(t('ذخیره مخاطب ناموفق بود: ','Could not save contact: ') + result.error.message);
    toast(t('مخاطب ذخیره شد.','Contact saved.'));
    editingContact = null;
    renderContacts();
  }
  function editContact(id) {
    const c = contacts.find(x => x.id === id);
    if (!c) return;
    editingContact = id;
    $('l14-contact-name').value = c.display_name || '';
    $('l14-contact-user').value = c.username || '';
    $('l14-contact-phone').value = c.phone || '';
    $('l14-contact-notes').value = c.notes || '';
    $('l14-contact-save').textContent = t('ذخیره تغییرات','Save changes');
    $('l14-contact-name').focus();
  }
  function cancelContactEdit() {
    editingContact = null;
    ['l14-contact-name','l14-contact-user','l14-contact-phone','l14-contact-notes'].forEach(id => { if ($(id)) $(id).value = ''; });
    if ($('l14-contact-save')) $('l14-contact-save').textContent = t('ذخیره مخاطب','Save contact');
  }
  async function deleteContact(id) {
    if (!confirm(t('این مخاطب از دفترچه شما حذف شود؟','Delete this contact?'))) return;
    const result = await db.from('limo_contacts').delete().eq('id', id).eq('owner_id', uid());
    if (result.error) return toast(result.error.message);
    contacts = contacts.filter(x => x.id !== id);
    filterContacts($('l14-contact-search') ? $('l14-contact-search').value : '');
  }
  async function startContactChat(id) {
    const c = contacts.find(x => x.id === id);
    if (!c) return;
    let target = c.linked_user_id;
    if (!target && c.username) {
      const lookup = await db.from('profiles').select('id,display_name,username,avatar_url').eq('username',c.username).maybeSingle();
      if (!lookup.error && lookup.data) target = lookup.data.id;
    }
    if (!target) return toast(t('این آیدی هنوز به یک حساب قابل دسترس وصل نیست.','This username is not linked to an accessible account yet.'));
    if (typeof window.startPrivateChat !== 'function') return toast(t('شروع گفتگوی خصوصی در دسترس نیست.','Private chat is unavailable.'));
    window.startPrivateChat(target,c.display_name,c.avatar_url || '');
  }

  /* ------------------------- SECURITY CHAT (BETA) ------------------------ */
  let securePeer = null;
  let securePhrase = null;
  let secureConversation = null;
  const toB64 = bytes => {
    let binary = '';
    for (let i=0;i<bytes.length;i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary);
  };
  const fromB64 = value => Uint8Array.from(atob(value), c => c.charCodeAt(0));
  const conversationKey = (a,b) => [String(a).toLowerCase(),String(b).toLowerCase()].sort().join(':');
  async function deriveSecureKey(phrase, conv) {
    const material = await crypto.subtle.importKey('raw',new TextEncoder().encode(phrase),'PBKDF2',false,['deriveKey']);
    const salt = new TextEncoder().encode('limo-chat-2.14-e2ee|' + conv);
    return crypto.subtle.deriveKey({name:'PBKDF2',salt:salt,iterations:310000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  }
  function renderSecure() {
    if (!requireUser()) return;
    securePeer = null; securePhrase = null; secureConversation = null;
    setPage('Security Chat · Beta',
      '<div class="l14-card"><h3>' + t('گفتگوی رمزنگاری‌شده','Encrypted conversation') + '</h3><p class="l14-muted">' + t('شناسه UUID مخاطب و یک عبارت مشترک حداقل ۱۲ کاراکتری وارد کنید. عبارت را از راهی مستقل و امن با مخاطب به اشتراک بگذارید. این نسخه از رمزنگاری AES-GCM روی دستگاه استفاده می‌کند.','Enter the recipient UUID and a shared passphrase of at least 12 characters. Exchange the phrase with the recipient through a separate trusted channel. This beta encrypts messages locally with AES-GCM.') + '</p>' +
      '<input id="l14-sec-peer" class="l14-input" dir="ltr" placeholder="Recipient user UUID">' +
      '<input id="l14-sec-phrase" class="l14-input" type="password" minlength="12" autocomplete="off" placeholder="' + t('عبارت مشترک حداقل ۱۲ کاراکتری','Shared passphrase (12+ characters)') + '">' +
      '<button class="l14-btn" onclick="LimoV214.openSecureConversation()">' + t('بازکردن گفتگوی امن','Open encrypted chat') + '</button></div>' +
      '<div id="l14-secure-panel" class="l14-card"><div class="l14-status">' + t('هنوز گفتگویی باز نشده است.','No secure conversation is open.') + '</div></div>' +
      '<div class="l14-status">' + t('محدودیت امنیتی: این پیاده‌سازی هنوز پروتکل Signal، تبادل کلید تأییدشده، ratchet یا Forward Secrecy ندارد. عبارت مشترک نباید در همین گفتگو ارسال شود. فراموش‌شدن عبارت، بازیابی پیام‌ها را ناممکن می‌کند.','Security limitation: this is not the Signal protocol and does not provide authenticated key exchange, a ratchet, or forward secrecy. Never send the shared phrase in this same chat. Losing it makes old messages unreadable.') + '</div>');
  }
  async function openSecureConversation() {
    const peer = $('l14-sec-peer') ? $('l14-sec-peer').value.trim().toLowerCase() : '';
    const phrase = $('l14-sec-phrase') ? $('l14-sec-phrase').value : '';
    if (!isUuid(peer) || peer === uid()) return toast(t('شناسه مخاطب معتبر نیست.','Recipient UUID is invalid.'));
    if (phrase.length < 12) return toast(t('عبارت مشترک باید حداقل ۱۲ کاراکتر باشد.','The shared passphrase must be at least 12 characters.'));
    if (!crypto || !crypto.subtle) return toast(t('رمزنگاری امن در این مرورگر در دسترس نیست.','Web Crypto is unavailable in this browser.'));
    securePeer = peer; securePhrase = phrase; secureConversation = conversationKey(uid(), peer);
    $('l14-secure-panel').innerHTML = '<div class="l14-status">' + t('در حال دریافت پیام‌های رمزنگاری‌شده…','Loading encrypted messages…') + '</div>';
    await loadSecureMessages();
  }
  async function loadSecureMessages() {
    const panel = $('l14-secure-panel');
    if (!panel || !securePeer || !securePhrase) return;
    const result = await db.from('limo_secure_messages').select('id,sender_id,recipient_id,ciphertext,iv,created_at').eq('conversation_key',secureConversation).order('created_at',{ascending:true}).limit(100);
    if (result.error) {
      panel.innerHTML = '<div class="l14-status">' + t('جدول Security Chat هنوز ایجاد نشده است؛ Migration نسخه ۲.۱۴ را اجرا کنید. جزئیات: ','Run the Limo 2.14 migration first. Details: ') + esc(result.error.message) + '</div>';
      return;
    }
    let key;
    try { key = await deriveSecureKey(securePhrase,secureConversation); }
    catch (error) { panel.textContent = t('ساخت کلید رمزنگاری ناموفق بود: ','Could not derive the encryption key: ') + error.message; return; }
    const rows = result.data || [];
    const decrypted = await Promise.all(rows.map(async row => {
      try {
        const clear = await crypto.subtle.decrypt({name:'AES-GCM',iv:fromB64(row.iv)},key,fromB64(row.ciphertext));
        return {row:row,text:new TextDecoder().decode(clear),ok:true};
      } catch (_) { return {row:row,text:t('[رمزگشایی ناموفق: عبارت مشترک اشتباه است]','[Decryption failed: check the shared passphrase]'),ok:false}; }
    }));
    panel.innerHTML = '<div class="l14-item-head"><b>' + t('گفتگوی رمزنگاری‌شده','Encrypted conversation') + '</b><small>' + rows.length + ' / 100</small></div>' +
      '<div class="l14-status">' + t('پیام‌ها فقط در این دستگاه رمزگشایی می‌شوند.','Messages are decrypted only on this device.') + '</div>' +
      '<div id="l14-secure-messages">' + decrypted.map(item => '<div class="l14-secure-msg ' + (item.row.sender_id === uid() ? 'mine' : '') + '"><small>' + (item.row.sender_id === uid() ? t('شما','You') : t('مخاطب','Contact')) + ' · ' + new Date(item.row.created_at).toLocaleString() + '</small><div>' + esc(item.text) + '</div></div>').join('') + '</div>' +
      '<textarea id="l14-sec-message" class="l14-textarea" maxlength="4000" placeholder="' + t('پیام رمزنگاری‌شده…','Encrypted message…') + '"></textarea>' +
      '<button class="l14-btn" onclick="LimoV214.sendSecureMessage()">' + t('رمزنگاری و ارسال','Encrypt and send') + '</button><button class="l14-btn secondary" onclick="LimoV214.loadSecureMessages()">' + t('به‌روزرسانی','Refresh') + '</button>';
    const list = $('l14-secure-messages');
    if (list) list.scrollTop = list.scrollHeight;
  }
  async function sendSecureMessage() {
    if (!securePeer || !securePhrase || !secureConversation) return toast(t('ابتدا گفتگو را باز کنید.','Open a conversation first.'));
    const field = $('l14-sec-message'), body = field ? field.value.trim() : '';
    if (!body) return;
    if (body.length > 4000) return toast(t('پیام بیش از حد طولانی است.','Message is too long.'));
    try {
      const key = await deriveSecureKey(securePhrase,secureConversation);
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const cipher = new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv:iv},key,new TextEncoder().encode(body)));
      const result = await db.from('limo_secure_messages').insert({conversation_key:secureConversation,sender_id:uid(),recipient_id:securePeer,ciphertext:toB64(cipher),iv:toB64(iv)});
      if (result.error) return toast(t('ارسال پیام رمزنگاری‌شده ناموفق بود: ','Could not send encrypted message: ') + result.error.message);
      field.value = '';
      await loadSecureMessages();
    } catch (error) { console.error('Limo secure send:',error); toast(t('رمزنگاری یا ارسال انجام نشد: ','Encryption or sending failed: ') + error.message); }
  }

  /* ------------------------------ LIMO WORLD ----------------------------- */
  let worldSection = 'feed';
  let likedPosts = new Set();
  let followedUsers = new Set();
  function renderWorldPlus() {
    if (!requireUser()) return;
    worldTab = 'feed';
    setPage('Limo World · Professional',
      '<div class="l14-card"><h3>' + t('جامعه و فرصت‌های حرفه‌ای','Community and professional opportunities') + '</h3><p class="l14-muted">' + t('پست‌های عمومی، دنبال‌کردن کاربران و آگهی‌های شغلی در یک فضای مشترک.','Public posts, follows and job listings in one community.') + '</p><div class="l14-tabs"><button id="l14-world-tab-feed" class="active" onclick="LimoV214.worldTab(\'feed\')">' + t('فید اجتماعی','Social feed') + '</button><button id="l14-world-tab-jobs" onclick="LimoV214.worldTab(\'jobs\')">' + t('فرصت‌های شغلی','Jobs') + '</button></div><div id="l14-world-content"></div></div>');
    worldTab('feed');
  }
  function worldTab(name) {
    if (name !== 'feed' && name !== 'jobs') return;
    worldSection = name;
    $('l14-world-tab-feed') && $('l14-world-tab-feed').classList.toggle('active',name === 'feed');
    $('l14-world-tab-jobs') && $('l14-world-tab-jobs').classList.toggle('active',name === 'jobs');
    if (name === 'feed') loadWorldFeed(); else renderJobs();
  }
  async function loadWorldFeed() {
    const target = $('l14-world-content');
    if (!target) return;
    target.innerHTML = '<div class="l14-status">' + t('در حال دریافت فید…','Loading feed…') + '</div>';
    const result = await db.from('limo_world_posts').select('id,author_id,body,created_at').order('created_at',{ascending:false}).limit(50);
    if (result.error) { target.innerHTML = '<div class="l14-status">' + t('Migration نسخه ۲.۱۴ هنوز اجرا نشده است: ','The Limo 2.14 migration has not been applied: ') + esc(result.error.message) + '</div>'; return; }
    const posts = result.data || [];
    if (!posts.length) {
      target.innerHTML = '<div class="l14-status">' + t('هنوز پستی وجود ندارد. اولین پست جامعه را منتشر کنید.','No posts yet. Publish the first community post.') + '</div><textarea id="l14-world-post" class="l14-textarea" maxlength="3000" placeholder="' + t('چه چیزی می‌خواهید به اشتراک بگذارید؟','What would you like to share?') + '"></textarea><button class="l14-btn" onclick="LimoV214.createWorldPost()">' + t('انتشار پست','Publish post') + '</button>';
      return;
    }
    const authorIds = Array.from(new Set(posts.map(p => p.author_id)));
    const [profilesResult,likesResult,commentsResult,followsResult] = await Promise.all([
      db.from('profiles').select('id,username,display_name,avatar_url').in('id',authorIds),
      db.from('limo_world_likes').select('post_id').eq('user_id',uid()).in('post_id',posts.map(p => p.id)),
      db.from('limo_world_comments').select('post_id').in('post_id',posts.map(p => p.id)),
      db.from('limo_world_follows').select('followed_id').eq('follower_id',uid()).in('followed_id',authorIds)
    ]);
    const profiles = new Map((profilesResult.data || []).map(p => [p.id,p]));
    likedPosts = new Set((likesResult.data || []).map(x => x.post_id));
    followedUsers = new Set((followsResult.data || []).map(x => x.followed_id));
    const likeCounts = new Map(), commentCounts = new Map();
    (commentsResult.data || []).forEach(x => commentCounts.set(x.post_id,(commentCounts.get(x.post_id)||0)+1));
    const countsResult = await db.from('limo_world_likes').select('post_id').in('post_id',posts.map(p => p.id));
    (countsResult.data || []).forEach(x => likeCounts.set(x.post_id,(likeCounts.get(x.post_id)||0)+1));
    target.innerHTML = '<textarea id="l14-world-post" class="l14-textarea" maxlength="3000" placeholder="' + t('چه چیزی می‌خواهید به اشتراک بگذارید؟','What would you like to share?') + '"></textarea><button class="l14-btn" onclick="LimoV214.createWorldPost()">' + t('انتشار پست','Publish post') + '</button><button class="l14-btn secondary" onclick="LimoV214.loadWorldFeed()">' + t('تازه‌سازی','Refresh') + '</button>' +
      posts.map(p => {
        const profile = profiles.get(p.author_id) || {};
        const author = profile.display_name || (profile.username ? '@' + profile.username : 'کاربر لیمو');
        const followButton = p.author_id === uid() ? '' : '<button class="l14-btn secondary" onclick="LimoV214.toggleFollow(\'' + p.author_id + '\')">' + (followedUsers.has(p.author_id) ? t('دنبال‌شده','Following') : t('دنبال‌کردن','Follow')) + '</button>';
        return '<article class="l14-post"><div class="l14-item-head"><b>' + esc(author) + '</b><small>' + new Date(p.created_at).toLocaleString() + '</small></div><p>' + esc(p.body) + '</p><div><button class="l14-btn secondary" onclick="LimoV214.toggleLike(\'' + p.id + '\')">' + (likedPosts.has(p.id) ? '♥ ' : '♡ ') + (likeCounts.get(p.id)||0) + '</button><button class="l14-btn secondary" onclick="LimoV214.commentPost(\'' + p.id + '\')">' + t('نظر','Comment') + ' · ' + (commentCounts.get(p.id)||0) + '</button>' + followButton + '</div></article>';
      }).join('');
  }
  async function createWorldPost() {
    const field = $('l14-world-post'), body = field ? field.value.trim() : '';
    if (!body) return;
    const result = await db.from('limo_world_posts').insert({author_id:uid(),body:body});
    if (result.error) return toast(t('انتشار پست ناموفق بود: ','Post could not be published: ') + result.error.message);
    toast(t('پست منتشر شد.','Post published.'));
    loadWorldFeed();
  }
  async function toggleLike(postId) {
    if (!isUuid(postId)) return;
    const exists = likedPosts.has(postId);
    const result = exists
      ? await db.from('limo_world_likes').delete().eq('post_id',postId).eq('user_id',uid())
      : await db.from('limo_world_likes').insert({post_id:postId,user_id:uid()});
    if (result.error) return toast(result.error.message);
    if (exists) likedPosts.delete(postId); else likedPosts.add(postId);
    loadWorldFeed();
  }
  async function toggleFollow(otherId) {
    if (!isUuid(otherId) || otherId === uid()) return;
    const exists = followedUsers.has(otherId);
    const result = exists
      ? await db.from('limo_world_follows').delete().eq('follower_id',uid()).eq('followed_id',otherId)
      : await db.from('limo_world_follows').insert({follower_id:uid(),followed_id:otherId});
    if (result.error) return toast(result.error.message);
    if (exists) followedUsers.delete(otherId); else followedUsers.add(otherId);
    loadWorldFeed();
  }
  async function commentPost(postId) {
    if (!isUuid(postId)) return;
    const body = prompt(t('نظر خود را بنویسید (حداکثر ۱۲۰۰ نویسه):','Write a comment (up to 1200 characters):'));
    if (!body || !body.trim()) return;
    if (body.trim().length > 1200) return toast(t('نظر بیش از حد طولانی است.','Comment is too long.'));
    const result = await db.from('limo_world_comments').insert({post_id:postId,author_id:uid(),body:body.trim()});
    if (result.error) return toast(result.error.message);
    loadWorldFeed();
  }
  function renderJobs() {
    const target = $('l14-world-content');
    if (!target) return;
    target.innerHTML = '<div class="l14-card"><h3>' + t('ثبت فرصت شغلی','Post a job') + '</h3><input id="l14-job-title" class="l14-input" maxlength="120" placeholder="' + t('عنوان شغل *','Job title *') + '"><input id="l14-job-org" class="l14-input" maxlength="120" placeholder="' + t('شرکت یا مجموعه','Company or organization') + '"><div class="l14-row"><input id="l14-job-location" class="l14-input" maxlength="100" placeholder="' + t('مکان','Location') + '"><select id="l14-job-type" class="l14-input"><option value="full-time">' + t('تمام‌وقت','Full-time') + '</option><option value="part-time">' + t('پاره‌وقت','Part-time') + '</option><option value="remote">' + t('دورکاری','Remote') + '</option><option value="internship">' + t('کارآموزی','Internship') + '</option></select></div><textarea id="l14-job-desc" class="l14-textarea" maxlength="3000" placeholder="' + t('شرح فرصت شغلی','Job description') + '"></textarea><input id="l14-job-contact" class="l14-input" maxlength="200" placeholder="' + t('راه ارتباطی برای درخواست','Application contact') + '"><button class="l14-btn" onclick="LimoV214.createJob()">' + t('ثبت آگهی','Publish job') + '</button></div><div id="l14-jobs-list" class="l14-list">' + t('در حال بارگذاری…','Loading…') + '</div>';
    loadJobs();
  }
  async function loadJobs() {
    const target = $('l14-jobs-list');
    if (!target) return;
    const result = await db.from('limo_jobs').select('id,owner_id,title,organization,location,employment_type,description,apply_contact,created_at').eq('is_active',true).order('created_at',{ascending:false}).limit(50);
    if (result.error) { target.innerHTML = '<div class="l14-status">' + t('دریافت آگهی‌ها ناموفق بود: ','Could not load jobs: ') + esc(result.error.message) + '</div>'; return; }
    const jobs = result.data || [];
    target.innerHTML = jobs.length ? jobs.map(j => '<article class="l14-item"><div class="l14-item-head"><b>' + esc(j.title) + '</b><small>' + esc(j.employment_type) + '</small></div><p class="l14-muted">' + esc(j.organization || '') + ' · ' + esc(j.location || '') + '</p><p class="l14-muted">' + esc(j.description || '') + '</p><div class="l14-row"><small>' + esc(j.apply_contact || t('راه ارتباطی ثبت نشده','No contact provided')) + '</small>' + (j.owner_id === uid() ? '<button class="l14-btn danger" onclick="LimoV214.deleteJob(\'' + j.id + '\')">' + t('حذف آگهی','Delete') + '</button>' : '') + '</div></article>').join('') : '<div class="l14-status">' + t('هنوز آگهی شغلی ثبت نشده است.','There are no job listings yet.') + '</div>';
  }
  async function createJob() {
    const title = $('l14-job-title') ? $('l14-job-title').value.trim() : '';
    const organization = $('l14-job-org') ? $('l14-job-org').value.trim() : '';
    const location = $('l14-job-location') ? $('l14-job-location').value.trim() : '';
    const employment_type = $('l14-job-type') ? $('l14-job-type').value : 'full-time';
    const description = $('l14-job-desc') ? $('l14-job-desc').value.trim() : '';
    const apply_contact = $('l14-job-contact') ? $('l14-job-contact').value.trim() : '';
    if (title.length < 2) return toast(t('عنوان شغل حداقل دو حرف باشد.','Job title must contain at least two characters.'));
    const result = await db.from('limo_jobs').insert({owner_id:uid(),title,organization,location,employment_type,description,apply_contact});
    if (result.error) return toast(t('ثبت آگهی ناموفق بود: ','Could not post job: ') + result.error.message);
    toast(t('آگهی ثبت شد.','Job posted.'));
    renderJobs();
  }
  async function deleteJob(id) {
    if (!isUuid(id) || !confirm(t('این آگهی حذف شود؟','Delete this job listing?'))) return;
    const result = await db.from('limo_jobs').delete().eq('id',id).eq('owner_id',uid());
    if (result.error) return toast(result.error.message);
    loadJobs();
  }

  const handlers = {appcenter:renderAppCenter,shell:renderShell,secure:renderSecure,contacts:renderContacts,worldplus:renderWorldPlus};
  const baseRender = window.renderSubMenu;
  window.renderSubMenu = key => {
    if (handlers[key]) {
      try { handlers[key](); }
      catch (error) {
        console.error('Limo 2.14 page error:',key,error);
        setPage(t('خطای بارگذاری','Loading error'),'<div class="l14-status">' + esc(error.message || error) + '</div>');
      }
      return;
    }
    if (typeof baseRender === 'function') return baseRender(key);
  };
  window.LimoV214 = {
    go,renderAppCenter,renderShell,setTheme,applyAccent,resetShell,
    renderContacts,loadContacts,filterContacts,saveContact,editContact,cancelContactEdit,deleteContact,startContactChat,
    renderSecure,openSecureConversation,loadSecureMessages,sendSecureMessage,
    renderWorldPlus,worldTab,loadWorldFeed,createWorldPost,toggleLike,toggleFollow,commentPost,
    renderJobs,loadJobs,createJob,deleteJob
  };
  // Apply the persisted 2.14 theme accent without changing the existing preference model.
  if (/^#[0-9a-f]{6}$/i.test(prefs().primary || '')) {
    document.documentElement.style.setProperty('--primary',prefs().primary);
    document.documentElement.style.setProperty('--primary-dark',prefs().primary);
    document.documentElement.style.setProperty('--primary-soft','color-mix(in srgb,' + prefs().primary + ' 16%, transparent)');
  }
})();