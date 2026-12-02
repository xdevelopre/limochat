import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
const root=path.dirname(new URL(import.meta.url).pathname); const aliases={'limo-v2.js':'assets/js/limo-v2.js','limo-session-manager.ts':'supabase/functions/limo-session-manager/index.ts','limo-push.ts':'supabase/functions/limo-push/index.ts','limochat-v2.04-migration.sql':'database/migrations/limochat-v2.04-migration.sql','limochat-v2.05-migration.sql':'database/migrations/limochat-v2.05-migration.sql','limochat-v2.05-profile-avatar-migration.sql':'database/archive/limochat-v2.05-profile-avatar-migration.sql','limochat-v2.07-migration.sql':'database/migrations/limochat-v2.07-migration.sql','limochat-v2.09-migration.sql':'database/migrations/limochat-v2.09-migration.sql','limochat-v2.10-migration.sql':'database/migrations/limochat-v2.10-migration.sql'}; const resolveFile=f=>path.join(root,aliases[f]||f);let pass=0,fail=0;const results=[];
function check(name,ok,detail=''){results.push({name,ok,detail});ok?pass++:fail++;}
function nodeCheck(code,label,args=['--check']){const f=path.join(os.tmpdir(),`limo-${process.pid}-${Math.random().toString(16).slice(2)}.mjs`);fs.writeFileSync(f,code);const r=spawnSync('node',[...args,f],{encoding:'utf8'});fs.rmSync(f,{force:true});check(label,r.status===0,(r.stderr||'').trim());}
function fileCheck(file,label){const r=spawnSync('node',['--check','--experimental-strip-types',resolveFile(file)],{encoding:'utf8'});check(label,r.status===0,(r.stderr||'').trim());}
function read(f){return fs.readFileSync(resolveFile(f),'utf8');}
for(const f of ['index.html','admin.html']){
  const html=read(f);const dom=html.replace(/<script\b[\s\S]*?<\/script>/gi,'');
  const ids=[...dom.matchAll(/\bid=["']([^"']+)["']/g)].map(x=>x[1]);const dup=ids.filter((x,i)=>ids.indexOf(x)!==i);
  check(`${f}: unique IDs`,!dup.length,dup.join(','));
  const refs=[...html.matchAll(/(?:src|href)=["']\.\/([^"']+)["']/g)].map(x=>x[1]).filter(x=>!x.startsWith('#'));
  check(`${f}: local references exist`,refs.every(x=>fs.existsSync(path.join(root,x))),refs.filter(x=>!fs.existsSync(path.join(root,x))).join(','));
  const scripts=[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].filter(x=>! /\bsrc\s*=/.test(x[1]));
  scripts.forEach((x,i)=>nodeCheck(x[2],`${f}: inline module ${i+1} syntax`));
}
nodeCheck(read('limo-v2.js'),'limo-v2.js syntax');
fileCheck('limo-session-manager.ts','limo-session-manager.ts syntax');
fileCheck('limo-push.ts','limo-push.ts syntax');
try{JSON.parse(read('manifest.json'));check('manifest parses',true);}catch(e){check('manifest parses',false,e.message);}
const app=read('index.html'),mod=read('limo-v2.js'),sql204=read('limochat-v2.04-migration.sql'),sql205=read('limochat-v2.05-migration.sql'),sql207=read('limochat-v2.07-migration.sql'),sql209=read('limochat-v2.09-migration.sql'),sql210=read('limochat-v2.10-migration.sql'),sessionEdge=read('limo-session-manager.ts'),pushEdge=read('limo-push.ts'),sw=read('sw.js');
check('version label is 2.13',app.includes('<title>Limo Chat 2.13</title>')&&app.includes('Limo Chat v2.13'));
check('module loader resolves the v2.13 module in assets/js',app.includes("new URL('./assets/js/limo-v2.js?build=213-offline-shell', import.meta.url)"));
check('module loader preflights HTTP status, MIME and HTML fallbacks',app.includes('await fetch(moduleUrl')&&app.includes('probe.ok')&&app.includes("probe.headers.get('content-type')")&&app.includes("sample.startsWith('<html')"));
check('module loader gives a useful file protocol warning',app.includes("location.protocol === 'file:'")&&app.includes('HTTPS'));
check('module file exists beside index.html',fs.existsSync(resolveFile('limo-v2.js')));
check('module loader checks exposed API',app.includes('if (!window.LimoV2) throw new Error'));
check('module bridge initialized before import',app.indexOf('window.LimoCore = {')<app.indexOf('window.ensureLimoV2().catch'));
check('feature module requires bridge',mod.includes('const core = window.LimoCore'));
check('sessions setting visible',app.includes("openSubMenu('sessions')"));
check('sessions realtime filter is per-user',app.includes('filter:`user_id=eq.${currentUserData.uid}`'));
check('session heartbeat called',app.includes('async function touchLimoDeviceSession')&&app.includes('limo_touch_device_session'));
check('session SQL RPC exists',sql204.includes('function public.limo_touch_device_session'));
check('session RLS enabled',sql204.includes('enable row level security'));
check('revoked session cannot be resurrected',sql204.includes('SESSION_ID_INVALID_OR_REVOKED')&&!sql204.includes('revoked_at=null'));
check('session writes use owner checked RPC',sql204.includes('user_id=auth.uid()'));
check('session Edge reads trusted IP headers only',sessionEdge.includes("req.headers.get('cf-connecting-ip')")&&!sessionEdge.includes('body.ip_address'));
check('session Edge validates JWT and uses fixed CORS',sessionEdge.includes('userClient.auth.getUser()')&&sessionEdge.includes('ALLOWED_ORIGIN')&&!sessionEdge.includes('allowedOrigin'));
check('session Edge has no duplicate registration call',((sessionEdge.match(/limo_register_device_session/g)||[]).length===1));
check('settings are grouped with colored icon rows',app.includes('settings-group')&&app.includes('--row-tone:#2196d2'));
check('Apps uses searchable store catalogue',app.includes('apps-catalog')&&app.includes('filterLimoApps')&&app.includes('apps-featured'));
check('create menu includes group/channel/global actions',app.includes('create-menu-group')&&app.includes('create-menu-channel')&&app.includes('create-menu-global'));
check('archive state and customizable inbox filters exist',app.includes('archivedChatKeys')&&app.includes('renderInboxTabs')&&app.includes('addInboxFilter')&&sql205.includes('archived boolean'));
check('unread counters and read cursors exist',app.includes('unread-count')&&app.includes('chat_read_states')&&sql205.includes('last_read_at'));
check('pinned chats sorted before other private chats',app.includes('Number(pinned.has(b.id))-Number(pinned.has(a.id))'));
check('global messages include sender identity and avatar in bubbles',app.includes('msg-author')&&app.includes('senderAvatar'));
check('message actions include reply/copy/thread/link/forward/report',app.includes("'مشاهده رشته'")&&app.includes("'کپی لینک'")&&app.includes("'فوروارد'")&&app.includes("'گزارش'"));
check('reaction palette matches server allowlist',app.includes("['❤️','👍','👎','🔥','🥰','👏','😁','😂','😮','😢','🙏','🎉']")&&sql205.includes("'👎','😮','😢','🔥','🥰','😁','👏'"));
check('notifications resolve sender profile and attachment labels',app.includes("from('profiles').select('display_name,username,avatar_url')")&&app.includes("'پیام صوتی'")&&app.includes("'فایل پیوست'"));
check('browser and Push notifications are separate controls',app.includes('toggleNotifications')&&app.includes('togglePushNotifications'));
check('message sends request Push delivery',app.includes('sendPushForMessage')&&mod.includes('window.requestPushDelivery?.(voiceRow?.id,table)'));
check('Push Edge restricts message table and validates author',pushEdge.includes("['messages', 'global_messages']")&&pushEdge.includes('message.sender_id !== user.id'));
check('Push Edge keeps secrets on server',pushEdge.includes('SUPABASE_SERVICE_ROLE_KEY')&&pushEdge.includes('VAPID_PRIVATE_KEY')&&!app.includes('VAPID_PRIVATE_KEY'));
check('Push Edge honors per-user preview preference and stale endpoint cleanup',pushEdge.includes('notificationPreview')&&pushEdge.includes('statusCode === 410'));
check('Push database table has owner RLS policies',sql205.includes('create table if not exists public.push_subscriptions')&&sql205.includes('limo_push_subscriptions_insert_self'));
check('service worker handles Push and notification clicks with refreshed cache',sw.includes("addEventListener('push'")&&sw.includes("addEventListener('notificationclick'")&&sw.includes('limo-chat-v2.13-offline-shell1'));
check('English UI strings are reversible back to Persian',mod.includes('localeOriginalText')&&mod.includes('localeOriginalAttrs')&&mod.includes('Object.assign(basicTranslations'));
check('deep links validate membership before opening private chats',mod.includes("params.get('chat')")&&mod.includes("eq('user_id',user().uid)"));
check('logo uses vector asset',app.includes('src="./logo.svg"')&&fs.existsSync(path.join(root,'logo.svg')));
check('no legacy logo reference',!app.includes('logo.jpg'));
check('logo SVG has no black background',!read('logo.svg').includes('fill="#000"'));
const executableSql=sql205.replace(/--[^\n]*/g,'');
check('2.05 migration is additive',! /\b(drop\s+table|truncate|drop\s+schema)\b/i.test(executableSql));
check('2.05 migration is repeat-safe',sql205.includes('add column if not exists')&&sql205.includes('create table if not exists')&&sql205.includes('drop policy if exists'));

const avatarMigration=read('limochat-v2.05-profile-avatar-migration.sql');
check('profile page is a dedicated tab with a large avatar',app.includes('id="screen-profile"')&&app.includes('profile-page-avatar')&&app.includes("switchTab('profile',this)"));
check('settings profile card opens the profile page',app.includes('onclick="openMyProfile()"')&&app.includes('window.openMyProfile'));
check('profile page renders current name, username, bio and Premium status',app.includes('profile-page-name')&&app.includes('profile-page-username')&&app.includes('profile-page-bio')&&app.includes('profile-page-status'));
check('custom avatar upload is available to every authenticated user',app.includes('window.openProfileAvatarPicker')&&!app.includes('بارگذاری تصویر دلخواه فقط برای Premium'));
check('custom avatar upload compresses and validates images',app.includes('compressProfileAvatar')&&app.includes('512 / Math.max')&&app.includes('image/webp')&&app.includes('8 * 1024 * 1024'));
check('avatar upload updates profile row and rolls back failed objects',app.includes("storage.upload(path, blob")&&app.includes("update({ avatar_url: publicUrl })")&&app.includes("remove([uploadedPath])"));
check('profile avatar bucket restricts uploads to the authenticated owner folder',sql207.includes('profile-avatars')&&sql207.includes("(storage.foldername(name))[1]=(select auth.uid())::text"));
check('profile avatar bucket is public-read but owner-write',sql207.includes('profile_avatars_read')&&sql207.includes('profile_avatars_insert_own')&&sql207.includes('profile_avatars_delete_own'));
check('profile avatar migration is repeat-safe and additive',avatarMigration.includes('on conflict (id) do update')&&avatarMigration.includes('drop policy if exists')&&!/\b(drop\s+table|truncate|drop\s+schema)\b/i.test(avatarMigration.replace(/--[^\n]*/g,'')));
check('profile custom image MIME types and size are restricted',avatarMigration.includes('2097152')&&avatarMigration.includes("image/jpeg','image/png','image/webp"));
check('voice uploads in private, global and rooms no longer require Premium',mod.includes('startMainVoiceNote')&&mod.includes('toggleRoomVoice')&&!mod.includes("requirePremium('ارسال پیام صوتی')")&&app.includes('limo_notifications')&&mod.includes('limo_official_accounts')&&app.includes('signInWithOAuth'));

check('2.07 database migration avoids direct Storage table deletion',sql207.includes('chat_media_audio_insert_authenticated')&&sql207.includes('limo_cleanup_expired_media')&&!sql207.includes('delete from storage.objects'));
check('custom profile view and profile click action exist',mod.includes('async function openUser')&&app.includes('openCurrentChatProfile')&&mod.includes('public_id'));
check('Premium expiration is displayed',mod.includes('premium_expires_at')&&mod.includes('روز باقی‌مانده'));
check('registration profile trigger handles duplicate usernames',sql209.includes('where p.username=candidate and p.id<>new.id')&&sql209.includes('ensure_limo_profile'));
check('archive and Push schema required by app are installed',sql210.includes('add column if not exists archived')&&sql210.includes('create table if not exists public.chat_read_states')&&sql210.includes('create table if not exists public.push_subscriptions'));
check('multi-account slots persist independent Supabase refresh sessions',app.includes('LIMO_ACCOUNT_SLOTS_KEY')&&app.includes('rememberCurrentAccount')&&app.includes('switchToSavedAccount')&&app.includes('supabase.auth.setSession')&&app.includes('slice(0,5)'));
check('each saved account has its own device-session ID',app.includes("const storageKey='limo_device_session_id_'+owner"));
check('adding another account saves current session then opens sign-in',app.includes('window.addOrSwitchAccount')&&app.includes("signOut({scope:'local'})")&&app.includes('حساب فعلی ذخیره شد'));
check('normal logout preserves other account sessions',app.includes('window.logout = async')&&app.includes("signOut({scope:'local'})"));
check('Google OAuth never sends local file localhost as redirect',app.includes('LIMO_DEFAULT_OAUTH_REDIRECT')&&app.includes('getLimoOAuthRedirect')&&app.includes('https://xdevelopre.github.io/limochat/')&&!app.includes('redirectTo: location.origin + location.pathname'));
check('Google login uses account selection and useful provider errors',app.includes("prompt:'select_account'")&&app.includes('Google Provider و Client ID/Secret'));
check('account switcher UI lists stored accounts',app.includes('saved-account-list')&&app.includes('حساب‌های این دستگاه')&&app.includes('با یک لمس'));

check('standalone splash watchdog runs before external Supabase module and has a retry action',app.indexOf('window.__limoClearBootGuard') < app.indexOf('<script type="module">') && app.includes("}, 10000);") && app.includes("window.location.reload()"));
check('boot watchdog is cleared only after the main module initializes',app.includes('window.__limoClearBootGuard?.();'));

check('offline screen is accessible without authentication',app.includes('id="screen-offline"')&&app.includes('LimoOffline?.open()'));
check('offline local manager uses IndexedDB with localStorage fallback',fs.existsSync(resolveFile('assets/js/offline.js'))&&read('assets/js/offline.js').includes('indexedDB.open(DB,1)')&&read('assets/js/offline.js').includes('localStorage'));
check('offline notes and draft queue are present',app.includes('offline-save-note')&&app.includes('offline-save-draft')&&read('assets/js/offline.js').includes("put('outbox'"));
check('Supabase SDK import is bounded and has an offline fallback',app.includes('SDK load timeout')&&app.includes('window.LimoOfflineMode = true'));
check('app catalog is a four-column icon grid',read('assets/css/offline.css').includes('grid-template-columns:repeat(4,minmax(0,1fr))'));
nodeCheck(read('assets/js/offline.js'),'offline.js syntax');
nodeCheck(read('sw.js'),'service worker syntax');

const report=`Limo Chat 2.13 static checks: ${pass} passed, ${fail} failed\n`+results.map(x=>`${x.ok?'PASS':'FAIL'} ${x.name}${x.detail?' — '+x.detail:''}`).join('\n')+'\n';
fs.mkdirSync(path.join(root,'docs/reports'),{recursive:true});fs.writeFileSync(path.join(root,'docs/reports/TEST-OUTPUT.txt'),report);console.log(report);if(fail)process.exit(1);

check('offline screen is accessible without authentication',app.includes('id="screen-offline"')&&app.includes('LimoOffline?.open()'));
check('offline local manager uses IndexedDB with localStorage fallback',fs.existsSync(resolveFile('assets/js/offline.js'))&&read('assets/js/offline.js').includes('indexedDB.open(DB,1)')&&read('assets/js/offline.js').includes('localStorage'));
check('offline notes and draft queue are present',app.includes('offline-save-note')&&app.includes('offline-save-draft')&&read('assets/js/offline.js').includes("put('outbox'"));
check('Supabase SDK import is bounded and has an offline fallback',app.includes('SDK load timeout')&&app.includes('window.LimoOfflineMode = true'));
check('app catalog is a four-column icon grid',read('assets/css/offline.css').includes('grid-template-columns:repeat(4,minmax(0,1fr))'));
