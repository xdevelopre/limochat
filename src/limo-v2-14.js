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
  ].join('');
  if (!document.getElementById(style.id)) document.head.appendChild(style);

  const accentFixStyle = document.createElement('style');
  accentFixStyle.id = 'limo-accent-token-fix';
  accentFixStyle.textContent = [
    '.btn:not(.outline):not(.google):not(.danger),.send-btn,.badge-count,.switch:checked,.call-row button,.l14-btn:not(.secondary):not(.danger){background:var(--primary)!important;color:var(--on-primary)!important}',
    '.fab,.avatar,.brand-mark{background:linear-gradient(135deg,var(--accent-light),var(--primary))!important}',
    '.icon-btn,.nav-item.active,.setting-row:active,.l14-tile i,.l14-tabs button.active{background-color:var(--primary-soft)!important}',
    '.icon-btn,.nav-item.active,.top-title,.setting-row>i:first-child,.chat-head-status,.sender,.pin-mark,.l14-tabs button.active,.l14-btn.secondary{color:var(--primary-dark)!important}',
    '.btn:not(.outline):not(.google):not(.danger),.send-btn,.fab{box-shadow:0 7px 20px color-mix(in srgb,var(--primary) 28%,transparent)!important}',
    'input[type=range],.image-card input{accent-color:var(--primary)!important}'
  ].join('');
  if (!document.getElementById(accentFixStyle.id)) document.head.appendChild(accentFixStyle);

  /* ------------------------------ LIMO SHELL ------------------------------ */
  const themes = [
    {id:'aero',name:'Aero White',fa:'سفید آرو · روشن',color:'#ffffff'},
    {id:'carbon',name:'Carbon Black',fa:'کربن بلک · تاریک',color:'#15191f'}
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
  // Keep every accent token in sync so controls that use legacy aliases
  // (not only --primary) follow the user's selected color.
  function syncAccent(color) {
    const value = /^#[0-9a-f]{6}$/i.test(String(color || '')) ? String(color) : '#91d832';
    const root = document.documentElement;
    const r = parseInt(value.slice(1, 3), 16), g = parseInt(value.slice(3, 5), 16), b = parseInt(value.slice(5, 7), 16);
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    const onPrimary = luminance > 0.58 ? '#1b2a12' : '#ffffff';
    const soft = 'color-mix(in srgb,' + value + ' 16%, transparent)';
    const light = 'color-mix(in srgb,' + value + ' 68%, #fff)';
    const dark = 'color-mix(in srgb,' + value + ' 62%, #000)';
    const rgb = r + ',' + g + ',' + b;
    [['--primary',value],['--primary-dark',dark],['--primary-soft',soft],
     ['--accent',value],['--accent-soft',soft],['--accent-light',light],
     ['--on-primary',onPrimary],['--accent-rgb',rgb],
     ['--limo-accent-gradient','linear-gradient(135deg,' + light + ',' + value + ')']]
      .forEach(([name,token]) => root.style.setProperty(name,token));
    root.style.colorScheme = root.dataset.theme === 'carbon' ? 'dark' : 'light';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', value);
    root.dataset.accent = value.toLowerCase();
    return value;
  }
  window.applyLimoAccent = syncAccent;
  async function setTheme(name) {
    if (!themes.some(x => x.id === name)) return;
    document.documentElement.dataset.theme = name;
    if (/^#[0-9a-f]{6}$/i.test(prefs().primary || '')) syncAccent(prefs().primary);
    try { await core.setPref('theme', name); toast(t('پوسته ذخیره شد.','Theme saved.')); }
    catch (error) { toast(t('ذخیره پوسته ناموفق بود: ','Could not save theme: ') + error.message); }
    renderShell();
  }
  async function applyAccent() {
    const input = $('l14-accent'), value = input ? input.value : '';
    if (!/^#[0-9a-f]{6}$/i.test(value)) return toast(t('کد رنگ معتبر نیست.','Invalid color value.'));
    syncAccent(value);
    try { await core.setPref('primary', value); toast(t('رنگ دلخواه ذخیره شد.','Custom accent saved.')); }
    catch (error) { toast(t('ذخیره رنگ ناموفق بود: ','Could not save accent: ') + error.message); }
  }
  async function resetShell() {
    document.documentElement.dataset.theme = 'aero';
    try { await core.setPref('theme', 'aero'); await core.setPref('primary', '#91d832'); syncAccent('#91d832'); toast(t('ظاهر پیش‌فرض بازیابی شد.','Default appearance restored.')); }
    catch (error) { toast(error.message); }
    renderShell();
  }

  /* ------------------------------ APP CENTER ----------------------------- */
  function go(key) {
    if (key === 'voice') { window.closeSubMenu?.(); window.switchTab?.('calls'); return; }
    if (key === 'inbox') { window.closeSubMenu?.(); window.switchTab?.('main'); return; }
    if (key === 'offline') { window.location.href = './offline.html'; return; }
    if (typeof window.openSubMenu === 'function') window.openSubMenu(key);
  }
  function renderAppCenter() {
    if (!requireUser()) return;
    const tiles = [
      ['fa-language','Limo Live','ترجمه با تأیید شما','live','متن فقط با اقدام شما به مترجم بیرونی می‌رود.','ابزار محدود'],
      ['fa-wand-magic-sparkles','Limo AI','دستیار داخلی','ai','راهنمای محلی؛ هنوز به مدل آنلاین متصل نیست.','محلی'],
      ['fa-users','Limo Space','فضاهای همکاری','space','فضاها، یادداشت‌ها و وظایف مشترک.','داخلی'],
      ['fa-user-secret','Limo Ghost','حریم خصوصی','privacy','کنترل نمایه عمومی، ناشناس‌بودن و رسید خواندن.','داخلی'],
      ['fa-id-card','Limo ID','هویت دیجیتال','limoid','شناسه و اطلاعات عمومی پروفایل.','داخلی'],
      ['fa-phone','Limo Voice','تماس صوتی','voice','تماس صوتی دونفره؛ تماس تصویری و گروهی فعال نیست.','صوتی'],
      ['fa-cubes','Limo Mini','مینی‌اپ‌ها و ابزارها','mini','ابزارهای سبک داخلی.','داخلی'],
      ['fa-inbox','Limo Inbox','مدیریت پیام‌ها','inbox','فیلترها، بایگانی، خوانده‌نشده و سنجاق چت‌ها.','داخلی'],
      ['fa-square-poll-vertical','Limo Decision','نظرسنجی و تصمیم‌گیری','decision','نظرسنجی مشترک با رأی‌گیری زنده','فعال'],
      ['fa-cloud-arrow-down','Limo Offline','ابزارهای آفلاین','offline','یادداشت، پیش‌نویس و صف محلی؛ همگام‌سازی نیازمند اینترنت است.','محلی'],
      ['fa-clock','Limo Time','پیام‌های زمان‌دار','schedule','زمان‌بندی و انقضای پیام.','داخلی'],
      ['fa-shield-halved','Limo Shield','امنیت حساب و دستگاه','sessions','مشاهده نشست‌ها و مدیریت دستگاه‌های متصل.','داخلی'],
      ['fa-photo-film','Limo Studio','ساخت و انتشار محتوا','studio','ساخت پوستر رویداد و محتوای شخصی.','داخلی'],
      ['fa-award','Limo Reputation','اعتبار اجتماعی','reputation','امتیاز عمومی هنوز فعال نیست؛ امتیاز ساختگی نمایش داده نمی‌شود.','در حال طراحی'],
      ['fa-address-book','مخاطبان','Contact Notebook','contacts','دفترچه خصوصی همگام با حساب.','داخلی'],
      ['fa-lock','Security Chat','رمزنگاری آزمایشی','secure','AES-GCM روی دستگاه؛ پروتکل Signal یا E2EE ممیزی‌شده نیست.','بتا'],
      ['fa-palette','Limo Shell','پوسته و رنگ اختصاصی','shell','شخصی‌سازی ظاهر و رنگ.','داخلی'],
      ['fa-dice','بازی‌ها','Limo Games','games','بازی تاس و حدس عدد.','داخلی'],
      ['fa-music','موسیقی','Limo Music','music','پخش فایل صوتی انتخاب‌شده از دستگاه.','محلی'],
      ['fa-shop','بازارچه','Limo Market','market','آگهی و ارتباط با فروشنده؛ پرداخت آنلاین ندارد.','داخلی'],
      ['fa-magnifying-glass','جستجو','Limo Search','search','جستجو در محتوای مجاز حساب.','داخلی'],
      ['fa-newspaper','Limo News','کانال رسمی و اطلاعیه‌ها','news','خبرها و اطلاعیه‌های کانال رسمی Limo.','کانال رسمی'],
      ['fa-calendar-days','پوستر رویداد','Live Poster Board','posters','اطلاعیه رویداد؛ پخش زنده صوتی/تصویری نیست.','داخلی'],
      ['fa-globe','اتاق‌های عمومی','Public rooms','world','گفتگوهای موضوعی.','داخلی'],
      ['fa-stethoscope','عیب‌یابی','Diagnostics','diagnostics','آزمون اتصال و سرویس‌ها.','داخلی']
    ];
    const html = tiles.map(x => '<button class="l14-tile" onclick="LimoV214.go(\'' + x[3] + '\')"><i class="fa-solid ' + x[0] + '"></i><b>' + x[1] + '</b><small>' + x[4] + '</small><small style="color:var(--primary-dark);font-weight:800">' + x[5] + '</small></button>').join('');
    setPage('Limo App Center', '<div class="l14-card"><h3>' + t('مرکز قابلیت‌های لیمو','Limo feature center') + '</h3><p class="l14-muted">' + t('قابلیت‌های آماده، آزمایشی و در حال طراحی را از یک فهرست مرتب باز کنید. وضعیت هر قابلیت شفاف مشخص شده است.','Open built-in, experimental and planned features from one organized directory. Each feature clearly shows its current status.') + '</p><div class="l14-grid">' + html + '</div><p class="l14-status">' + t('برای حفظ امنیت، قابلیت‌های نیازمند سرویس بیرونی یا زیرساخت سرور تا زمان آماده‌سازی کامل، فعال فرض نمی‌شوند.','Features that require external services or server infrastructure are not represented as fully enabled until they are ready.') + '</p></div>');
  }

  /* -------------------------------- GAMES ------------------------------- */
  let guessTarget = 0, guessesLeft = 0;
  function renderGames() {
    if (!requireUser()) return;
    guessTarget = Math.floor(Math.random()*10)+1; guessesLeft = 3;
    setPage('Limo Games',
      '<div class="l14-card"><h3>' + t('تاس لیمو','Limo Dice') + '</h3><div id="l14-dice-face" style="font-size:58px;text-align:center;padding:10px">🎲</div><div id="l14-dice-result" class="l14-status">' + t('برای انداختن تاس بزنید.','Roll the dice to begin.') + '</div><button class="l14-btn" onclick="LimoV214.rollDice()">' + t('انداختن تاس','Roll dice') + '</button></div>' +
      '<div class="l14-card"><h3>' + t('حدس عدد','Guess the number') + '</h3><p class="l14-muted">' + t('یک عدد بین ۱ تا ۱۰ حدس بزنید. سه فرصت دارید.','Guess a number from 1 to 10. You have three attempts.') + '</p><input id="l14-guess" class="l14-input" type="number" min="1" max="10" inputmode="numeric" placeholder="' + t('عدد شما','Your number') + '"><div id="l14-guess-status" class="l14-status">' + t('۳ فرصت باقی مانده','3 attempts left') + '</div><button class="l14-btn" onclick="LimoV214.checkGuess()">' + t('بررسی حدس','Check guess') + '</button><button class="l14-btn secondary" onclick="LimoV214.newGuessGame()">' + t('بازی تازه','New game') + '</button></div>');
  }
  function rollDice() {
    const value = Math.floor(Math.random()*6)+1;
    const faces = ['⚀','⚁','⚂','⚃','⚄','⚅'];
    if ($('l14-dice-face')) $('l14-dice-face').textContent = faces[value-1];
    if ($('l14-dice-result')) $('l14-dice-result').textContent = t('عدد تاس: ','Dice result: ') + value + (value===6?' · '+t('عالی!','Great!'):'');
  }
  function newGuessGame() {
    guessTarget = Math.floor(Math.random()*10)+1; guessesLeft = 3;
    if ($('l14-guess')) $('l14-guess').value = '';
    if ($('l14-guess-status')) $('l14-guess-status').textContent = t('۳ فرصت باقی مانده','3 attempts left');
  }
  function checkGuess() {
    const value = Number($('l14-guess')?.value);
    const status = $('l14-guess-status');
    if (!Number.isInteger(value) || value<1 || value>10) return toast(t('یک عدد صحیح بین ۱ تا ۱۰ وارد کنید.','Enter a whole number between 1 and 10.'));
    if (guessesLeft<=0) return toast(t('فرصت‌ها تمام شد؛ بازی تازه شروع کنید.','No attempts left. Start a new game.'));
    guessesLeft--;
    if (value===guessTarget) {
      if (status) status.textContent = t('درست حدس زدید! 🎉 بازی تازه شروع کنید.','Correct! 🎉 Start a new game.');
      guessesLeft=0; return;
    }
    const hint = value<guessTarget ? t('عدد هدف بزرگ‌تر است.','The target is higher.') : t('عدد هدف کوچک‌تر است.','The target is lower.');
    if (status) status.textContent = hint + ' · ' + guessesLeft + (prefs().locale==='en'?' attempts left':' فرصت باقی مانده');
    if (!guessesLeft && status) status.textContent += ' · ' + t('عدد درست: ','Correct number: ') + guessTarget;
  }

  /* -------------------------------- MUSIC ------------------------------- */
  let localAudioUrl = null;
  function renderMusic() {
    if (!requireUser()) return;
    setPage('Limo Music',
      '<div class="l14-card"><h3>' + t('پخش‌کننده موسیقی دستگاه','Device music player') + '</h3><p class="l14-muted">' + t('یک فایل صوتی از دستگاه انتخاب کنید. فایل به سرور ارسال نمی‌شود و فقط در همین مرورگر پخش می‌شود.','Choose an audio file from your device. It is not uploaded; playback stays in this browser.') + '</p><input id="l14-audio-file" class="l14-input" type="file" accept="audio/*" onchange="LimoV214.loadLocalAudio(this.files && this.files[0])"><div id="l14-audio-name" class="l14-status">' + t('هنوز فایلی انتخاب نشده است.','No file selected.') + '</div><audio id="l14-audio" controls preload="metadata" style="width:100%;margin-top:10px"></audio><button class="l14-btn secondary" onclick="LimoV214.clearLocalAudio()">' + t('پاک‌کردن پخش‌کننده','Clear player') + '</button></div>');
  }
  function loadLocalAudio(file) {
    if (!file) return;
    if (!file.type || !file.type.startsWith('audio/')) return toast(t('فایل صوتی معتبر انتخاب کنید.','Choose a valid audio file.'));
    if (file.size>50*1024*1024) return toast(t('حداکثر حجم فایل صوتی ۵۰ مگابایت است.','Audio files are limited to 50 MB.'));
    if (localAudioUrl) URL.revokeObjectURL(localAudioUrl);
    localAudioUrl = URL.createObjectURL(file);
    const player=$('l14-audio'), label=$('l14-audio-name');
    if (player) { player.src=localAudioUrl; player.load(); }
    if (label) label.textContent = file.name + ' · ' + (file.size/1048576).toFixed(1) + ' MB · ' + t('محلی','Local');
  }
  function clearLocalAudio() {
    const player=$('l14-audio');
    if (player) { player.pause(); player.removeAttribute('src'); player.load(); }
    if (localAudioUrl) URL.revokeObjectURL(localAudioUrl);
    localAudioUrl=null;
    if ($('l14-audio-name')) $('l14-audio-name').textContent=t('هنوز فایلی انتخاب نشده است.','No file selected.');
  }

  /* -------------------------------- MARKET ------------------------------ */
  function renderMarket() {
    if (!requireUser()) return;
    setPage('Limo Market',
      '<div class="l14-card"><h3>' + t('ثبت آگهی جدید','Create a listing') + '</h3><input id="l14-market-title" class="l14-input" maxlength="120" placeholder="' + t('عنوان محصول یا خدمت *','Product or service title *') + '"><div class="l14-row"><input id="l14-market-price" class="l14-input" maxlength="60" placeholder="' + t('قیمت یا توافقی','Price / negotiable') + '"><input id="l14-market-category" class="l14-input" maxlength="60" placeholder="' + t('دسته‌بندی','Category') + '"></div><textarea id="l14-market-desc" class="l14-textarea" maxlength="2500" placeholder="' + t('توضیحات آگهی','Listing description') + '"></textarea><input id="l14-market-contact" class="l14-input" maxlength="180" placeholder="' + t('راه ارتباطی فروشنده *','Seller contact *') + '"><button class="l14-btn" onclick="LimoV214.createMarketItem()">' + t('انتشار آگهی','Publish listing') + '</button></div><div class="l14-card"><h3>' + t('آگهی‌های بازارچه','Marketplace listings') + '</h3><div id="l14-market-list" class="l14-list">' + t('در حال بارگذاری…','Loading…') + '</div></div><div class="l14-status">' + t('این بازارچه فقط آگهی و راه ارتباطی فروشنده را نمایش می‌دهد؛ پرداخت، ضمانت معامله و درگاه خرید در این نسخه فعال نیست.','This marketplace displays listings and seller contact only. Checkout, escrow and payment processing are not enabled in this version.') + '</div>');
    loadMarketItems();
  }
  async function loadMarketItems() {
    const target=$('l14-market-list'); if(!target) return;
    const result=await db.from('limo_market_items').select('id,owner_id,title,description,price_label,category,contact,created_at').eq('is_active',true).order('created_at',{ascending:false}).limit(80);
    if(result.error){target.innerHTML='<div class="l14-status">'+esc(result.error.message)+'</div>';return;}
    const items=result.data||[];
    target.innerHTML=items.length?items.map(item=>'<article class="l14-item"><div class="l14-item-head"><b>'+esc(item.title)+'</b><small>'+esc(item.category||t('عمومی','General'))+'</small></div><p class="l14-muted">'+esc(item.description||'')+'</p><div class="l14-row"><b>'+esc(item.price_label||t('توافقی','Negotiable'))+'</b><small dir="auto">'+esc(item.contact)+'</small></div>'+(item.owner_id===uid()?'<button class="l14-btn danger" onclick="LimoV214.deleteMarketItem(\''+item.id+'\')">'+t('حذف آگهی','Delete listing')+'</button>':'')+'</article>').join(''):'<div class="l14-status">'+t('آگهی‌ای ثبت نشده است.','No listings yet.')+'</div>';
  }
  async function createMarketItem() {
    const title=$('l14-market-title')?.value.trim()||'';
    const description=$('l14-market-desc')?.value.trim()||'';
    const price_label=$('l14-market-price')?.value.trim()||'';
    const category=$('l14-market-category')?.value.trim()||'';
    const contact=$('l14-market-contact')?.value.trim()||'';
    if(title.length<2||!contact) return toast(t('عنوان و راه ارتباطی فروشنده لازم است.','A title and seller contact are required.'));
    const result=await db.from('limo_market_items').insert({owner_id:uid(),title,description,price_label,category,contact});
    if(result.error) return toast(t('ثبت آگهی ناموفق بود: ','Could not create listing: ')+result.error.message);
    toast(t('آگهی منتشر شد.','Listing published.'));
    renderMarket();
  }
  async function deleteMarketItem(id) {
    if(!isUuid(id)||!confirm(t('آگهی حذف شود؟','Delete this listing?'))) return;
    const result=await db.from('limo_market_items').delete().eq('id',id).eq('owner_id',uid());
    if(result.error) return toast(result.error.message);
    loadMarketItems();
  }

  /* -------------------------------- SEARCH ------------------------------ */
  function renderLimoSearch() {
    if (!requireUser()) return;
    setPage('Limo Search',
      '<div class="l14-card"><h3>' + t('جستجوی یکپارچه','Unified search') + '</h3><input id="l14-search-query" class="l14-input" maxlength="100" placeholder="' + t('عبارت جستجو را وارد کنید…','Enter a search term…') + '" onkeydown="if(event.key===\'Enter\')LimoV214.runLimoSearch()"><button class="l14-btn" onclick="LimoV214.runLimoSearch()">' + t('جستجو','Search') + '</button><p class="l14-muted">' + t('جستجو در پیام‌های قابل‌دسترسی، پیام‌های عمومی، پست‌های World و دفترچه مخاطبان انجام می‌شود.','Searches messages visible to your account, public messages, World posts and your contact notebook.') + '</p></div><div id="l14-search-results" class="l14-list"></div>');
  }
  async function runLimoSearch() {
    const field=$('l14-search-query');
    const q=field?field.value.trim():'';
    const target=$('l14-search-results');
    if(!target)return;
    if(q.length<2)return toast(t('حداقل دو نویسه وارد کنید.','Enter at least two characters.'));
    target.innerHTML='<div class="l14-status">'+t('در حال جستجو…','Searching…')+'</div>';
    const pattern='%'+q.replace(/[\\%_]/g,'\\$&')+'%';
    const [privateResult,globalResult,worldResult,contactResult,profileUserResult,profileNameResult]=await Promise.all([
      db.from('messages').select('id,chat_id,sender_name,text,created_at').ilike('text',pattern).order('created_at',{ascending:false}).limit(20),
      db.from('global_messages').select('id,sender_name,text,created_at').ilike('text',pattern).order('created_at',{ascending:false}).limit(20),
      db.from('limo_world_posts').select('id,body,created_at').ilike('body',pattern).order('created_at',{ascending:false}).limit(20),
      db.from('limo_contacts').select('id,display_name,username,phone,notes').eq('owner_id',uid()).or('display_name.ilike.'+pattern+',username.ilike.'+pattern+',phone.ilike.'+pattern+',notes.ilike.'+pattern).limit(20),
      db.from('profiles').select('id,username,display_name,avatar_url').ilike('username',pattern).limit(20),
      db.from('profiles').select('id,username,display_name,avatar_url').ilike('display_name',pattern).limit(20)
    ]);
    const results=[];
    (privateResult.data||[]).forEach(x=>results.push({kind:t('پیام خصوصی','Private message'),date:x.created_at,text:x.sender_name+': '+x.text,meta:x.chat_id.slice(0,8)}));
    (globalResult.data||[]).forEach(x=>results.push({kind:t('پیام عمومی','Public message'),date:x.created_at,text:x.sender_name+': '+x.text}));
    (worldResult.data||[]).forEach(x=>results.push({kind:'Limo World',date:x.created_at,text:x.body}));
    (contactResult.data||[]).forEach(x=>results.push({kind:t('مخاطب و یادداشت','Contact / note'),text:x.display_name+(x.username?' · @'+x.username:'')+(x.phone?' · '+x.phone:'')+(x.notes?' — '+x.notes:'')}));
    const foundProfiles=new Map();[...(profileUserResult.data||[]),...(profileNameResult.data||[])].forEach(x=>foundProfiles.set(x.id,x));
    [...foundProfiles.values()].forEach(x=>results.push({kind:t('کاربر لیمو','Limo user'),text:(x.display_name||x.username)+' · @'+x.username,meta:x.id.slice(0,8)}));
    const ordered=results.slice(0,60);
    target.innerHTML=ordered.length?ordered.map(x=>'<article class="l14-item"><div class="l14-item-head"><b>'+esc(x.kind)+'</b><small>'+(x.date?new Date(x.date).toLocaleString():'')+'</small></div><p style="white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.9;font-size:12px">'+esc(x.text)+'</p>'+(x.meta?'<small>'+esc(x.meta)+'</small>':'')+'</article>').join(''):'<div class="l14-status">'+t('نتیجه‌ای پیدا نشد.','No results found.')+'</div>';
    const errors=[privateResult.error,globalResult.error,worldResult.error,contactResult.error,profileUserResult.error,profileNameResult.error].filter(Boolean);
    if(errors.length)target.insertAdjacentHTML('afterbegin','<div class="l14-status">'+t('برخی منابع جستجو در دسترس نبودند: ','Some search sources were unavailable: ')+esc(errors.map(e=>e.message).join(' · '))+'</div>');
  }

  /* -------------------------------- NEWS -------------------------------- */
  async function renderNews() {
    if (!requireUser()) return;
    setPage('Limo News',
      '<div class="l14-card"><h3>' + t('خبرها و اطلاعیه‌های رسمی لیمو','Official Limo news and announcements') + '</h3><p class="l14-muted">' + t('حساب شما به‌صورت خودکار عضو کانال رسمی Limo است. رسانه‌های تصویری و ویدئویی تا بررسی مدیران در فید عمومی نمایش داده نمی‌شوند.','Your account is automatically subscribed to the official Limo channel. New images and videos are held for moderator review before public display.') + '</p><div id="l14-news-list" class="l14-list">' + t('در حال دریافت اطلاعیه‌ها…','Loading announcements…') + '</div><button class="l14-btn secondary" onclick="LimoV214.loadCommunityNews()">' + t('تازه‌سازی','Refresh') + '</button></div>');
    loadCommunityNews();
  }
  async function loadCommunityNews() {
    const target=$('l14-news-list');if(!target)return;
    target.textContent=t('در حال دریافت کانال رسمی…','Loading official channel…');
    const roomResult=await db.from('limo_public_rooms').select('id,name,topic').eq('room_kind','channel').eq('name','Limo').eq('is_public',true).maybeSingle();
    if(roomResult.error){target.textContent=t('دریافت کانال رسمی ناموفق بود: ','Could not load the official channel: ')+roomResult.error.message;return;}
    const room=roomResult.data;
    if(!room){target.textContent=t('کانال رسمی Limo هنوز در سرور ساخته نشده است.','The official Limo channel has not been provisioned on the server.');return;}
    const membership=await db.from('limo_room_members').select('room_id').eq('room_id',room.id).eq('user_id',uid()).maybeSingle();
    if(membership.error){target.textContent=t('بررسی عضویت کانال ناموفق بود: ','Could not verify channel membership: ')+membership.error.message;return;}
    if(!membership.data){
      const joined=await db.from('limo_room_members').insert({room_id:room.id,user_id:uid(),role:'member'});
      if(joined.error){target.textContent=t('عضویت خودکار کانال ناموفق بود: ','Automatic channel subscription failed: ')+joined.error.message;return;}
    }
    const result=await db.from('limo_room_messages').select('id,sender_id,sender_name,text,created_at,attachment_path,attachment_type,attachment_name,attachment_size,expires_at').eq('room_id',room.id).order('created_at',{ascending:false}).limit(50);
    if(result.error){target.textContent=t('دریافت خبرها ناموفق بود: ','Could not load news: ')+result.error.message;return;}
    const posts=result.data||[];
    target.innerHTML=posts.length?posts.map(post=>'<article class="l14-item"><div class="l14-item-head"><b>'+esc(post.sender_name||'Limo')+'</b><small>'+new Date(post.created_at).toLocaleString()+'</small></div>'+(post.text?'<p style="white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.9;font-size:13px">'+esc(post.text)+'</p>':'')+(post.attachment_name?'<small>'+esc(post.attachment_name)+' · '+Number(post.attachment_size||0).toLocaleString()+' bytes</small>':'')+'</article>').join(''):'<div class="l14-status">'+t('هنوز اطلاعیه‌ای در کانال رسمی منتشر نشده است. شما عضو کانال هستید و اطلاعیه‌های بعدی در همین صفحه نمایش داده می‌شوند.','No announcements have been published yet. You are subscribed; new announcements will appear here.')+'</div>';
  }

  /* --------------------------- LIVE POSTER BOARD ------------------------- */
  function renderPosters() {
    if (!requireUser()) return;
    setPage('Live Poster Board',
      '<div class="l14-card"><h3>' + t('ساخت پوستر رویداد','Create an event poster') + '</h3><input id="l14-poster-title" class="l14-input" maxlength="120" placeholder="' + t('عنوان رویداد *','Event title *') + '"><div class="l14-row"><input id="l14-poster-date" class="l14-input" type="datetime-local"><input id="l14-poster-location" class="l14-input" maxlength="100" placeholder="' + t('مکان رویداد','Event location') + '"></div><textarea id="l14-poster-desc" class="l14-textarea" maxlength="1800" placeholder="' + t('توضیحات رویداد','Event details') + '"></textarea><input id="l14-poster-image" class="l14-input" type="url" placeholder="https://... poster image (optional)" dir="ltr"><button class="l14-btn" onclick="LimoV214.createPoster()">' + t('انتشار پوستر','Publish poster') + '</button></div><div class="l14-card"><h3>' + t('رویدادهای پیش‌رو','Upcoming events') + '</h3><div id="l14-poster-list" class="l14-list">' + t('در حال بارگذاری…','Loading…') + '</div></div><div class="l14-status">' + t('این بخش تابلو اطلاع‌رسانی رویدادهاست؛ پخش زنده صوتی/تصویری ارائه نمی‌کند.','This is an event announcement board; it does not stream live audio or video.') + '</div>');
    loadPosters();
  }
  async function loadPosters() {
    const target=$('l14-poster-list');if(!target)return;
    const result=await db.from('limo_live_posters').select('id,owner_id,title,description,starts_at,location,poster_url,created_at').eq('is_active',true).order('starts_at',{ascending:true}).limit(60);
    if(result.error){target.innerHTML='<div class="l14-status">'+esc(result.error.message)+'</div>';return;}
    const rows=result.data||[];
    target.innerHTML=rows.length?rows.map(p=>'<article class="l14-item">'+(p.poster_url?'<img src="'+esc(p.poster_url)+'" alt="" loading="lazy" style="width:100%;max-height:180px;object-fit:cover;border-radius:12px;margin-bottom:8px">':'')+'<div class="l14-item-head"><b>'+esc(p.title)+'</b><small>'+new Date(p.starts_at).toLocaleString()+'</small></div><p class="l14-muted">'+esc(p.location||'')+'</p><p class="l14-muted">'+esc(p.description||'')+'</p>'+(p.owner_id===uid()?'<button class="l14-btn danger" onclick="LimoV214.deletePoster(\''+p.id+'\')">'+t('حذف پوستر','Delete poster')+'</button>':'')+'</article>').join(''):'<div class="l14-status">'+t('رویدادی ثبت نشده است.','No events listed yet.')+'</div>';
  }
  async function createPoster() {
    const title=$('l14-poster-title')?.value.trim()||'';
    const date=$('l14-poster-date')?.value||'';
    const location=$('l14-poster-location')?.value.trim()||'';
    const description=$('l14-poster-desc')?.value.trim()||'';
    const poster=$('l14-poster-image')?.value.trim()||'';
    if(title.length<2||!date) return toast(t('عنوان و زمان رویداد لازم است.','Event title and date are required.'));
    let starts_at;try{starts_at=new Date(date).toISOString();}catch(_){return toast(t('زمان رویداد معتبر نیست.','Invalid event date.'));}
    if(poster){try{const u=new URL(poster);if(u.protocol!=='https:')throw new Error();}catch(_){return toast(t('لینک تصویر باید HTTPS معتبر باشد.','Poster image must use a valid HTTPS URL.'));}}
    const result=await db.from('limo_live_posters').insert({owner_id:uid(),title,starts_at,location,description,poster_url:poster||null});
    if(result.error) return toast(t('انتشار پوستر ناموفق بود: ','Could not publish poster: ')+result.error.message);
    toast(t('پوستر رویداد منتشر شد.','Event poster published.'));
    renderPosters();
  }
  async function deletePoster(id) {
    if(!isUuid(id)||!confirm(t('این پوستر حذف شود؟','Delete this poster?')))return;
    const result=await db.from('limo_live_posters').delete().eq('id',id).eq('owner_id',uid());
    if(result.error)return toast(result.error.message);
    loadPosters();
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
  let secureLoadEpoch = 0;
  let secureLoadController = null;
  const SECURE_DECRYPT_BATCH_SIZE = 8;
  const toB64 = bytes => {
    let binary = '';
    for (let i=0;i<bytes.length;i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary);
  };
  const fromB64 = value => Uint8Array.from(atob(value), c => c.charCodeAt(0));
  const conversationKey = (a,b) => [String(a).toLowerCase(),String(b).toLowerCase()].sort().join(':');
  async function deriveSecureKey(phrase, conv, version = 1) {
    const material = await crypto.subtle.importKey('raw',new TextEncoder().encode(phrase),'PBKDF2',false,['deriveKey']);
    const salt = new TextEncoder().encode(version >= 2 ? 'limo-encrypt-formula-v2|' + conv : 'limo-chat-2.14-e2ee|' + conv);
    return crypto.subtle.deriveKey({name:'PBKDF2',salt:salt,iterations:310000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  }
  const lefAad = (conv,sender,recipient) => new TextEncoder().encode('Limo Encrypt Formula|v2|' + conv + '|' + sender + '|' + recipient);
  function renderSecure() {
    if (!requireUser()) return;
    secureLoadEpoch++;
    if (secureLoadController) secureLoadController.abort();
    secureLoadController = null;
    securePeer = null; securePhrase = null; secureConversation = null;
    setPage('Limo Encrypt Formula (LEF) · Beta',
      '<div class="l14-card"><h3>' + t('گفتگوی رمزنگاری‌شده','Encrypted conversation') + '</h3><p class="l14-muted">' + t('شناسه UUID مخاطب و یک عبارت مشترک حداقل ۱۲ کاراکتری وارد کنید. عبارت را از راهی مستقل و امن با مخاطب به اشتراک بگذارید. این نسخه از LEF v2 با AES-GCM، کلید مشتق‌شده PBKDF2 و احراز اصالت فراداده پیام استفاده می‌کند.','Enter the recipient UUID and a shared passphrase of at least 12 characters. Exchange the phrase with the recipient through a separate trusted channel. This beta uses LEF v2: AES-GCM, PBKDF2-derived keys and authenticated message metadata.') + '</p>' +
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
    const loadEpoch = ++secureLoadEpoch;
    const phrase = securePhrase, peer = securePeer, conversation = secureConversation;
    if (secureLoadController) secureLoadController.abort();
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    secureLoadController = controller;
    let timeoutId = null, timedOut = false, result;
    try {
      const query = db.from('limo_secure_messages')
        .select('id,sender_id,recipient_id,ciphertext,iv,format_version,created_at')
        .eq('conversation_key',conversation).order('created_at',{ascending:true}).limit(100);
      const request = controller && typeof query.abortSignal === 'function' ? query.abortSignal(controller.signal) : query;
      const timeoutTask = new Promise((resolve,reject)=>{
        timeoutId=setTimeout(()=>{
          timedOut=true;
          if(controller)controller.abort();
          reject(new Error('مهلت دریافت پیام‌های رمزنگاری‌شده تمام شد.'));
        },15000);
      });
      result=await Promise.race([request,timeoutTask]);
    } catch(error) {
      if(loadEpoch!==secureLoadEpoch||!panel.isConnected)return;
      panel.textContent=timedOut
        ? 'دریافت پیام‌ها بیش از ۱۵ ثانیه طول کشید. اتصال را بررسی و دوباره تلاش کن.'
        : 'دریافت پیام‌های رمزنگاری‌شده ناموفق بود: '+(error?.message||'خطای ارتباط');
      return;
    } finally {
      if(timeoutId)clearTimeout(timeoutId);
      if(secureLoadController===controller)secureLoadController=null;
    }
    if(loadEpoch!==secureLoadEpoch||!panel.isConnected)return;
    if(result.error) {
      panel.innerHTML='<div class="l14-status">'+t('جدول Security Chat هنوز ایجاد نشده است؛ Migration نسخه ۲.۱۴ را اجرا کنید. جزئیات: ','Run the Limo 2.14 migration first. Details: ')+esc(result.error.message)+'</div>';
      return;
    }
    const keyCache=new Map();
    const getKey=version=>{
      const v=Number(version||1)>=2?2:1;
      // Cache the promise immediately so 100 rows do not start 100 PBKDF2 jobs.
      if(!keyCache.has(v))keyCache.set(v,deriveSecureKey(phrase,conversation,v));
      return keyCache.get(v);
    };
    const rows=result.data||[],decrypted=[];
    for(let offset=0;offset<rows.length;offset+=SECURE_DECRYPT_BATCH_SIZE) {
      const batch=await Promise.all(rows.slice(offset,offset+SECURE_DECRYPT_BATCH_SIZE).map(async row=>{
        try {
          const version=Number(row.format_version||1)>=2?2:1;
          const key=await getKey(version);
          const algorithm={name:'AES-GCM',iv:fromB64(row.iv)};
          if(version>=2)algorithm.additionalData=lefAad(conversation,row.sender_id,row.recipient_id);
          const clear=await crypto.subtle.decrypt(algorithm,key,fromB64(row.ciphertext));
          return {row,text:new TextDecoder().decode(clear),ok:true};
        } catch(_) {
          return {row,text:t('[رمزگشایی ناموفق: عبارت مشترک یا فراداده پیام نامعتبر است]','[Decryption failed: check the passphrase or authenticated metadata]'),ok:false};
        }
      }));
      decrypted.push(...batch);
      if(loadEpoch!==secureLoadEpoch||!panel.isConnected)return;
      if(offset+SECURE_DECRYPT_BATCH_SIZE<rows.length)await new Promise(resolve=>setTimeout(resolve,0));
    }
    if(loadEpoch!==secureLoadEpoch||!panel.isConnected||secureConversation!==conversation||securePeer!==peer)return;
    panel.innerHTML='<div class="l14-item-head"><b>'+t('گفتگوی رمزنگاری‌شده','Encrypted conversation')+'</b><small>'+rows.length+' / 100</small></div>'+
      '<div class="l14-status">'+t('پیام‌ها فقط در این دستگاه رمزگشایی می‌شوند.','Messages are decrypted only on this device.')+'</div>'+
      '<div id="l14-secure-messages">'+decrypted.map(item=>'<div class="l14-secure-msg '+(item.row.sender_id===uid()?'mine':'')+'"><small>'+(item.row.sender_id===uid()?t('شما','You'):t('مخاطب','Contact'))+' · '+new Date(item.row.created_at).toLocaleString()+'</small><div>'+esc(item.text)+'</div></div>').join('')+'</div>'+
      '<textarea id="l14-sec-message" class="l14-textarea" maxlength="4000" placeholder="'+t('پیام رمزنگاری‌شده…','Encrypted message…')+'"></textarea>'+
      '<button class="l14-btn" onclick="LimoV214.sendSecureMessage()">'+t('رمزنگاری و ارسال','Encrypt and send')+'</button><button class="l14-btn" onclick="LimoV214.loadSecureMessages()">'+t('به‌روزرسانی','Refresh')+'</button>';
    const list=$('l14-secure-messages');
    if(list)list.scrollTop=list.scrollHeight;
  }
  async function sendSecureMessage() {
    if (!securePeer || !securePhrase || !secureConversation) return toast(t('ابتدا گفتگو را باز کنید.','Open a conversation first.'));
    const field = $('l14-sec-message'), body = field ? field.value.trim() : '';
    if (!body) return;
    if (body.length > 4000) return toast(t('پیام بیش از حد طولانی است.','Message is too long.'));
    try {
      const version=2;
      const key = await deriveSecureKey(securePhrase,secureConversation,version);
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const algorithm={name:'AES-GCM',iv,additionalData:lefAad(secureConversation,uid(),securePeer)};
      const cipher = new Uint8Array(await crypto.subtle.encrypt(algorithm,key,new TextEncoder().encode(body)));
      const result = await db.from('limo_secure_messages').insert({conversation_key:secureConversation,sender_id:uid(),recipient_id:securePeer,ciphertext:toB64(cipher),iv:toB64(iv),format_version:version});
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
      '<div class="l14-card"><h3>' + t('جامعه و فرصت‌های حرفه‌ای','Community and professional opportunities') + '</h3><p class="l14-muted">' + t('پست‌های عمومی، دنبال‌کردن کاربران و آگهی‌های شغلی در یک فضای مشترک.','Public posts, follows and job listings in one community.') + '</p><div class="l14-tabs"><button id="l14-world-tab-feed" class="active" onclick="LimoV214.worldTab(\'feed\')">' + t('فید اجتماعی','Social feed') + '</button><button id="l14-world-tab-stories" onclick="LimoV214.worldTab(\'stories\')">' + t('داستان‌ها','Stories') + '</button><button id="l14-world-tab-jobs" onclick="LimoV214.worldTab(\'jobs\')">' + t('فرصت‌های شغلی','Jobs') + '</button></div><div id="l14-world-content"></div></div>');
    worldTab('feed');
  }
  function worldTab(name) {
    if (!['feed','jobs','stories'].includes(name)) return;
    worldSection = name;
    $('l14-world-tab-feed') && $('l14-world-tab-feed').classList.toggle('active',name === 'feed');
    $('l14-world-tab-jobs') && $('l14-world-tab-jobs').classList.toggle('active',name === 'jobs');
    $('l14-world-tab-stories') && $('l14-world-tab-stories').classList.toggle('active',name === 'stories');
    if (name === 'feed') loadWorldFeed();
    else if (name === 'jobs') renderJobs();
    else window.LimoV2175?.renderWorldStories?.();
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
    const [profilesResult,likesResult,commentsResult,followsResult,countsResult] = await Promise.all([
      db.from('profiles').select('id,username,display_name,avatar_url').in('id',authorIds),
      db.from('limo_world_likes').select('post_id').eq('user_id',uid()).in('post_id',posts.map(p => p.id)),
      db.from('limo_world_comments').select('post_id').in('post_id',posts.map(p => p.id)),
      db.from('limo_world_follows').select('followed_id').eq('follower_id',uid()).in('followed_id',authorIds),
      db.from('limo_world_likes').select('post_id').in('post_id',posts.map(p => p.id))
    ]);
    const profiles = new Map((profilesResult.data || []).map(p => [p.id,p]));
    likedPosts = new Set((likesResult.data || []).map(x => x.post_id));
    followedUsers = new Set((followsResult.data || []).map(x => x.followed_id));
    const likeCounts = new Map(), commentCounts = new Map();
    (commentsResult.data || []).forEach(x => commentCounts.set(x.post_id,(commentCounts.get(x.post_id)||0)+1));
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
    const {data:plan,error:planError}=await db.from('profiles').select('is_premium,premium_expires_at').eq('id',uid()).maybeSingle();
    if(planError)return toast(t('بررسی اشتراک Premium ناموفق بود: ','Could not verify Premium: ')+planError.message);
    if(!plan?.is_premium||(plan.premium_expires_at&&Date.parse(plan.premium_expires_at)<=Date.now()))return toast(t('انتشار پست در Limo World مخصوص کاربران Premium است.','Publishing to Limo World is a Premium feature.'));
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

  function renderLimoLive() {
    if (!requireUser()) return;
    setPage('Limo Live', '<div class="l14-card"><h3>' + t('ترجمه متن با تأیید شما','Translate text with your approval') + '</h3><textarea id="l14-live-text" class="l14-textarea" maxlength="5000" placeholder="' + t('متن را برای ترجمه وارد کنید…','Enter text to translate…') + '"></textarea><div class="l14-row"><select id="l14-live-target" class="l14-input"><option value="fa">فارسی</option><option value="en">English</option><option value="ar">العربية</option><option value="de">Deutsch</option><option value="tr">Türkçe</option></select><button class="l14-btn" onclick="LimoV214.translateLive()">' + t('بازکردن مترجم','Open translator') + '</button></div><p class="l14-muted">' + t('این ابزار ترجمه خودکار پیام‌های چت نیست. فقط با زدن دکمه، متن واردشده به Google Translate و سرویس بیرونی ارسال می‌شود؛ متن محرمانه وارد نکنید.','This does not auto-translate chat messages. Only when you press the button, the entered text is sent to Google Translate. Do not enter confidential text.') + '</p></div>');
  }
  function translateLive() {
    const source = $('l14-live-text')?.value.trim() || '';
    const target = $('l14-live-target')?.value || 'fa';
    if (!source) return toast(t('ابتدا متن را وارد کنید.','Enter text first.'));
    const url = new URL('https://translate.google.com/');
    url.searchParams.set('sl','auto');
    url.searchParams.set('tl',target);
    url.searchParams.set('text',source);
    url.searchParams.set('op','translate');
    window.open(url.toString(),'_blank','noopener,noreferrer');
  }

  let decisionChannel = null;
  let decisionLoading = false;
  function renderDecision() {
    if (!requireUser()) return;
    setPage('Limo Decision', '<div class="l14-card"><h3>' + t('ساخت نظرسنجی عمومی','Create a community poll') + '</h3><input id="l14-decision-title" class="l14-input" maxlength="160" placeholder="' + t('سؤال نظرسنجی','Poll question') + '"><textarea id="l14-decision-options" class="l14-textarea" maxlength="500" placeholder="' + t('هر گزینه را در یک خط بنویسید (۲ تا ۶ گزینه)','Enter one option per line (2–6 options)') + '"></textarea><div class="l14-row"><select id="l14-decision-expiry" class="l14-input"><option value="0">' + t('بدون انقضا','No expiry') + '</option><option value="24">' + t('۲۴ ساعت','24 hours') + '</option><option value="168">' + t('۷ روز','7 days') + '</option></select><button class="l14-btn" onclick="LimoV214.createDecisionPoll()">' + t('انتشار نظرسنجی','Publish poll') + '</button></div><p class="l14-muted">' + t('نظرسنجی برای کاربران واردشده قابل مشاهده است؛ هر حساب فقط یک رأی ثبت می‌کند.','Polls are visible to signed-in users; each account gets one vote.') + '</p></div><div class="l14-card"><div class="l14-item-head"><h3>' + t('نظرسنجی‌های جامعه','Community polls') + '</h3><button class="l14-btn secondary" onclick="LimoV214.refreshDecisionPolls()">' + t('تازه‌سازی','Refresh') + '</button></div><div id="l14-decision-list" class="l14-list"><div class="l14-status">' + t('در حال بارگذاری…','Loading…') + '</div></div></div>');
    loadDecisionPolls();
    subscribeDecisionPolls();
  }
  async function loadDecisionPolls() {
    const target = $('l14-decision-list');
    if (!target || decisionLoading) return;
    decisionLoading = true;
    try {
      const pollResult = await db.from('limo_decision_polls')
        .select('id,created_by,question,options,is_open,expires_at,created_at')
        .order('created_at',{ascending:false}).limit(40);
      if (pollResult.error) throw pollResult.error;
      const polls = Array.isArray(pollResult.data) ? pollResult.data : [];
      const ids = polls.map(p => p.id);
      let votes = [];
      if (ids.length) {
        const voteResult = await db.rpc('limo_get_decision_poll_results',{p_poll_ids:ids});
        if (voteResult.error) throw voteResult.error;
        votes = Array.isArray(voteResult.data) ? voteResult.data : [];
      }
      renderDecisionPollRows(polls,votes);
    } catch (error) {
      console.error('Limo Decision load:',error);
      if (target.isConnected) target.innerHTML = '<div class="l14-status">' + esc(t('بارگذاری نظرسنجی‌ها ناموفق بود. اتصال و مهاجرت نسخه ۲.۱۶ را بررسی کنید.','Could not load polls. Check the connection and v2.16 migration.')) + '</div>';
    } finally { decisionLoading = false; }
  }
  function renderDecisionPollRows(polls,votes) {
    const target = $('l14-decision-list');
    if (!target) return;
    if (!polls.length) {
      target.innerHTML = '<div class="l14-status">' + t('هنوز نظرسنجی‌ای منتشر نشده است.','No community polls yet.') + '</div>';
      return;
    }
    target.innerHTML = polls.map(poll => {
      const options = Array.isArray(poll.options) ? poll.options : [];
      const pollVotes = votes.filter(v => v.poll_id === poll.id);
      const mine = pollVotes.some(v => v.voted_by_me === true);
      const expired = !!poll.expires_at && new Date(poll.expires_at).getTime() <= Date.now();
      const open = !!poll.is_open && !expired;
      const total = pollVotes.reduce((sum,row) => sum + Number(row.vote_count || 0),0);
      const choices = options.map((label,index) => {
        const count = Number(pollVotes.find(v => Number(v.option_index) === index)?.vote_count || 0);
        const percent = total ? Math.round(count * 100 / total) : 0;
        const button = open && !mine
          ? '<button class="l14-btn" data-poll="' + esc(poll.id) + '" data-option="' + index + '" onclick="LimoV214.voteDecisionPoll(this.dataset.poll,Number(this.dataset.option))">' + esc(label) + '</button>'
          : '<div class="l14-item-head"><b>' + esc(label) + '</b><small>' + count + ' · ' + percent + '%</small></div>';
        return '<div class="l14-poll-choice">' + button + '<div style="height:6px;border-radius:8px;background:var(--border);overflow:hidden;margin:6px 0 10px"><div style="height:100%;width:' + percent + '%;background:var(--primary);border-radius:8px"></div></div>' + (open && !mine ? '<small class="l14-muted">' + count + ' ' + t('رأی','votes') + '</small>' : '') + '</div>';
      }).join('');
      const ownerAction = poll.created_by === uid() && open
        ? '<button class="l14-btn secondary" data-poll="' + esc(poll.id) + '" onclick="LimoV214.closeDecisionPoll(this.dataset.poll)">' + t('بستن نظرسنجی','Close poll') + '</button>' : '';
      const state = open ? t('فعال','Open') : t('بسته','Closed');
      return '<article class="l14-item"><div class="l14-item-head"><b>' + esc(poll.question) + '</b><small>' + total + ' ' + t('رأی','votes') + '</small></div><div class="l14-row"><small class="l14-muted">' + state + '</small>' + ownerAction + '</div>' + choices + '<small class="l14-muted">' + (mine ? t('رأی شما ثبت شده است.','Your vote is recorded.') : open ? t('یک گزینه را انتخاب کنید.','Choose one option.') : t('این نظرسنجی دیگر رأی نمی‌پذیرد.','This poll is no longer accepting votes.')) + '</small></article>';
    }).join('');
  }
  function subscribeDecisionPolls() {
    if (decisionChannel) { db.removeChannel(decisionChannel); decisionChannel = null; }
    decisionChannel = db.channel('limo:decision')
      .on('postgres_changes',{event:'*',schema:'public',table:'limo_decision_polls'},()=>loadDecisionPolls())
      .on('broadcast',{event:'poll_vote'},()=>loadDecisionPolls())
      .subscribe();
  }
  function refreshDecisionPolls() { loadDecisionPolls(); }
  async function createDecisionPoll() {
    const question = $('l14-decision-title')?.value.trim() || '';
    const options = ($('l14-decision-options')?.value || '').split(/\n|,/).map(x=>x.trim()).filter(Boolean);
    const expiryHours = Number($('l14-decision-expiry')?.value || 0);
    const normalized = options.map(x=>x.toLocaleLowerCase());
    if (question.length < 3 || question.length > 160 || options.length < 2 || options.length > 6 || options.some(x=>x.length>70) || new Set(normalized).size !== options.length) {
      return toast(t('یک سؤال و ۲ تا ۶ گزینه کوتاه و غیرتکراری وارد کنید.','Enter a question and 2–6 short, unique options.'));
    }
    const expires_at = expiryHours ? new Date(Date.now()+expiryHours*3600000).toISOString() : null;
    const result = await db.from('limo_decision_polls').insert({created_by:uid(),question,options,expires_at}).select('id').single();
    if (result.error) { console.error('Limo Decision create:',result.error); return toast(t('انتشار نظرسنجی انجام نشد.','Could not publish poll.')); }
    $('l14-decision-title').value='';
    $('l14-decision-options').value='';
    toast(t('نظرسنجی منتشر شد.','Poll published.'));
    loadDecisionPolls();
  }
  async function voteDecisionPoll(id,index) {
    if (!id || !Number.isInteger(index) || index<0 || index>5) return;
    const result = await db.from('limo_decision_votes').insert({poll_id:id,user_id:uid(),option_index:index});
    if (result.error) {
      const message = result.error.code === '23505'
        ? t('برای این نظرسنجی قبلاً رأی داده‌اید.','You have already voted in this poll.')
        : result.error.message === 'POLL_CLOSED' ? t('این نظرسنجی بسته شده است.','This poll is closed.')
        : t('ثبت رأی انجام نشد.','Could not submit your vote.');
      toast(message);
      return loadDecisionPolls();
    }
    toast(t('رأی شما ثبت شد.','Your vote was recorded.'));
    loadDecisionPolls();
  }
  async function closeDecisionPoll(id) {
    const result = await db.from('limo_decision_polls').update({is_open:false}).eq('id',id).eq('created_by',uid()).select('id').maybeSingle();
    if (result.error) return toast(t('بستن نظرسنجی انجام نشد.','Could not close poll.'));
    toast(t('نظرسنجی بسته شد.','Poll closed.'));
    loadDecisionPolls();
  }

  function renderVoiceHub() {
    if (!requireUser()) return;
    setPage('Limo Voice', '<div class="l14-card"><h3>' + t('تماس صوتی لیمو','Limo audio calls') + '</h3><p class="l14-muted">' + t('نسخه فعلی تماس صوتی یک‌به‌یک WebRTC را از داخل گفتگوی خصوصی پشتیبانی می‌کند. تماس تصویری، تماس گروهی و TURN اختصاصی در این نسخه آماده نیستند.','Current release supports one-to-one WebRTC audio calls from private chats. Video calls, group calls and a dedicated TURN relay are not configured.') + '</p><button class="l14-btn" onclick="LimoV214.openCalls()">' + t('رفتن به تماس‌ها','Open calls') + '</button></div>');
  }
  function openCalls() { window.closeSubMenu?.(); window.switchTab?.('calls'); }
  function renderInboxHub() {
    if (!requireUser()) return;
    setPage('Limo Inbox', '<div class="l14-card"><h3>' + t('مدیریت گفتگوها','Conversation management') + '</h3><p class="l14-muted">' + t('فیلترهای گفتگو، بایگانی، نشان پیام خوانده‌نشده و سنجاق گفتگوها در صندوق چت‌ها قرار دارند.','Conversation filters, archive, unread markers and pinned chats are available in the chats inbox.') + '</p><button class="l14-btn" onclick="LimoV214.openInbox()">' + t('رفتن به صندوق پیام‌ها','Open inbox') + '</button></div>');
  }
  function openInbox() { window.closeSubMenu?.(); window.switchTab?.('main'); }
  function renderOfflineHub() {
    if (!requireUser()) return;
    setPage('Limo Offline', '<div class="l14-card"><h3>' + t('ابزارهای آفلاین','Offline tools') + '</h3><p class="l14-muted">' + t('یادداشت‌ها، پیش‌نویس‌ها، دفترچه محلی و صف ارسال متن روی دستگاه ذخیره می‌شوند. ارسال و همگام‌سازی پیام نیازمند اتصال اینترنت است.','Notes, drafts, local contacts and the text outbox are stored on this device. Sending and synchronization require internet.') + '</p><button class="l14-btn" onclick="LimoV214.openOfflinePage()">' + t('بازکردن فضای آفلاین','Open offline workspace') + '</button></div>');
  }
  function openOfflinePage() { window.location.href = './offline.html'; }
  function renderStudio() {
    if (!requireUser()) return;
    setPage('Limo Studio', '<div class="l14-card"><h3>' + t('ساخت محتوا','Create content') + '</h3><p class="l14-muted">' + t('از ابزارهای موجود برای انتشار پست اجتماعی یا پوستر رویداد استفاده کنید.','Use the available tools to publish a social post or an event poster.') + '</p><button class="l14-btn" onclick="LimoV214.openStudioWorld()">' + t('ساخت پست در Limo World','Create a World post') + '</button><button class="l14-btn secondary" onclick="LimoV214.openStudioPoster()">' + t('ساخت پوستر رویداد','Create event poster') + '</button></div>');
  }
  function openStudioWorld() { go('worldplus'); }
  function openStudioPoster() { go('posters'); }
  function renderReputation() {
    if (!requireUser()) return;
    setPage('Limo Reputation', '<div class="l14-card"><h3>' + t('اعتبار اجتماعی','Community reputation') + '</h3><p class="l14-muted">' + t('سامانه امتیازدهی هنوز فعال نشده است. برای جلوگیری از نمایش رتبه ساختگی، امتیاز عمومی نشان داده نمی‌شود. طراحی آن به قواعد ضدتقلب، گزارش و اعتراض نیاز دارد.','The reputation score is not active. No artificial public score is displayed. A fair system requires anti-abuse, reporting and appeal rules.') + '</p><span class="l14-status">' + t('در حال طراحی','In design') + '</span></div>');
  }

  const handlers = {appcenter:renderAppCenter,live:renderLimoLive,decision:renderDecision,voice:renderVoiceHub,inbox:renderInboxHub,offline:renderOfflineHub,studio:renderStudio,reputation:renderReputation,shell:renderShell,secure:renderSecure,contacts:renderContacts,worldplus:renderNews,games:renderGames,music:renderMusic,market:renderMarket,search:renderLimoSearch,news:renderNews,posters:renderPosters};
  const baseRender = window.renderSubMenu;
  window.renderSubMenu = key => {
    if (key !== 'secure') {
      secureLoadEpoch++;
      if (secureLoadController) secureLoadController.abort();
      secureLoadController = null;
      securePeer = null; securePhrase = null; secureConversation = null;
    }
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
    go,renderAppCenter,renderLimoLive,translateLive,renderDecision,refreshDecisionPolls,createDecisionPoll,voteDecisionPoll,closeDecisionPoll,renderVoiceHub,openCalls,renderInboxHub,openInbox,renderOfflineHub,openOfflinePage,renderStudio,openStudioWorld,openStudioPoster,renderReputation,renderShell,setTheme,applyAccent,resetShell,syncAccent,
    renderGames,rollDice,newGuessGame,checkGuess,renderMusic,loadLocalAudio,clearLocalAudio,
    renderLimoSearch,runLimoSearch,
    renderMarket,loadMarketItems,createMarketItem,deleteMarketItem,renderNews,loadCommunityNews,renderPosters,loadPosters,createPoster,deletePoster,
    renderContacts,loadContacts,filterContacts,saveContact,editContact,cancelContactEdit,deleteContact,startContactChat,
    renderSecure,openSecureConversation,loadSecureMessages,sendSecureMessage,
    renderWorldPlus,worldTab,loadWorldFeed,createWorldPost,toggleLike,toggleFollow,commentPost,
    renderJobs,loadJobs,createJob,deleteJob
  };
  // Restore all accent aliases at startup so the selected color survives reloads
  // and is shared by the main UI, legacy controls and Limo Shell modules.
  if (/^#[0-9a-f]{6}$/i.test(prefs().primary || '')) syncAccent(prefs().primary);
})();