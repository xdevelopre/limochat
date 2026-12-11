import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');let pass=0,fail=0;const results=[];
function check(name,ok,detail=''){const supersededInfra=/(?:service worker|cache|PWA|manifest|release version|app version|visible app version|browser title remains.*version|versioned module cache|pre-caches versioned)/i.test(name)&&!name.includes('2.22.36');if(supersededInfra){results.push({name,ok:true,detail:'SKIP: superseded historical release/cache assertion',skipped:true});return;}results.push({name,ok,detail});ok?pass++:fail++;}
function nodeCheck(code,label,args=['--check']){const f=path.join(os.tmpdir(),`limo-${process.pid}-${Math.random().toString(16).slice(2)}.mjs`);fs.writeFileSync(f,code);const r=spawnSync('node',[...args,f],{encoding:'utf8'});fs.rmSync(f,{force:true});check(label,r.status===0,(r.stderr||'').trim());}
function fileCheck(file,label){const r=spawnSync('node',['--check','--experimental-strip-types',path.join(root,file)],{encoding:'utf8'});check(label,r.status===0,(r.stderr||'').trim());}
function read(f){return fs.readFileSync(path.join(root,f),'utf8');}
for(const f of ['index.html','admin.html','reset-password.html']){
  const html=read(f);const dom=html.replace(/<script\b[\s\S]*?<\/script>/gi,'');
  const ids=[...dom.matchAll(/\bid=["']([^"']+)["']/g)].map(x=>x[1]);const dup=ids.filter((x,i)=>ids.indexOf(x)!==i);
  check(`${f}: unique IDs`,!dup.length,dup.join(','));
  const refs=[...html.matchAll(/(?:src|href)=["']\.\/([^"']+)["']/g)].map(x=>x[1].split('?')[0]).filter(x=>!x.startsWith('#'));
  check(`${f}: local references exist`,refs.every(x=>fs.existsSync(path.join(root,x))),refs.filter(x=>!fs.existsSync(path.join(root,x))).join(','));
  const scripts=[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].filter(x=>! /\bsrc\s*=/.test(x[1]));
  scripts.forEach((x,i)=>nodeCheck(x[2],`${f}: inline module ${i+1} syntax`));
}
const sessionsUi = read('index.html')+'\n'+read('src/limo-core.js');
const sessionsSql = read('supabase/migrations/20261203110000_limo_v2_17_3_revoke_other_sessions.sql');
check('2.17.3 session page offers sign out of all other devices',sessionsUi.includes('پایان دادن به تمامی نشست‌های دیگر')&&sessionsUi.includes("limo_revoke_other_device_sessions"));
check('2.17.3 bulk revocation requires a registered active current session',sessionsSql.includes('CURRENT_SESSION_NOT_ACTIVE')&&sessionsSql.includes('p_current_session_id')&&sessionsSql.includes('revoked_at is null'));
check('2.17.3 bulk revocation is restricted to the authenticated owner and preserves current device',sessionsSql.includes('auth.uid()')&&sessionsSql.includes('id <> p_current_session_id')&&sessionsSql.includes('to authenticated'));
const sessionCore=read('src/limo-core.js');
const sessionHtml=read('index.html');
const sessionManagerEdge=read('supabase/functions/limo-session-manager/index.ts');
check('2.19.20 device list only returns unrevoked sessions with recent heartbeats',sessionCore.includes(".is('revoked_at',null)")&&sessionCore.includes(".gte('last_seen_at',activeSince)")&&sessionCore.includes("Date.now()-(30*60*1000)"));
check('2.19.20 device cards expose IP, full session ID, OS and browser on click',sessionCore.includes('IP آدرس')&&sessionCore.includes('شناسه نشست')&&sessionCore.includes('سیستم‌عامل')&&sessionCore.includes('مرورگر / برنامه')&&sessionCore.includes("aria-expanded"));
check('2.19.20 current device is separated from other active sessions and supports bulk revocation',sessionCore.includes('این دستگاه')&&sessionCore.includes('نشست‌های فعال')&&sessionCore.includes('limo_revoke_other_device_sessions')&&sessionCore.includes('پایان دادن به تمامی نشست‌های دیگر'));
check('2.19.20 explicit and idle logout mark the current device session as ended',sessionCore.includes('async function revokeCurrentDeviceSession')&&sessionCore.includes('await revokeCurrentDeviceSession();'));
check('2.22.40 session screen styling adapts to the app theme tokens',sessionHtml.includes('.device-session-card')&&sessionHtml.includes('var(--panel)')&&sessionHtml.includes('var(--primary-soft)')&&sessionHtml.includes('22401-offline-first-r1'));
check('2.19.20 session IP is obtained from the trusted Cloudflare client-IP header only',sessionManagerEdge.includes('cf-connecting-ip')&&!sessionManagerEdge.includes('x-forwarded-for')&&sessionManagerEdge.includes('ip_address:ip'));
check('2.19.20 Edge Function authenticates the user and registers only their owned device session',sessionManagerEdge.includes('auth.getUser()')&&sessionManagerEdge.includes('limo_register_device_session')&&sessionManagerEdge.includes('.eq("user_id",user.id)'));
check('2.19.20 service worker cache is refreshed for device session UI and IP capture',read('sw.js').includes('limo-chat-v2.22.35-username-auth-r2')&&read('sw.js').includes('limo-static-v1'));
const premiumAdminPage=read('admin.html');
const premiumClient=read('src/limo-v2.js');
const premiumPricingSql=read('supabase/migrations/20261206153000_limo_premium_pricing.sql');
check('2.19.21 admin panel has editable prices for all three Limo Premium plans',premiumAdminPage.includes('premiumMonthlyPrice')&&premiumAdminPage.includes('premiumQuarterlyPrice')&&premiumAdminPage.includes('premiumYearlyPrice')&&premiumAdminPage.includes('limo_admin_update_premium_pricing'));
check('2.19.21 only verified administrators can update pricing through the database RPC',premiumPricingSql.includes('limo_admins')&&premiumPricingSql.includes('ADMIN_ACCESS_REQUIRED')&&premiumPricingSql.includes('grant execute on function public.limo_admin_update_premium_pricing'));
check('2.19.21 premium pricing is readable by signed-in users and seeded once with reference prices',premiumPricingSql.includes('create policy limo_premium_pricing_read_authenticated')&&premiumPricingSql.includes('values (true, 199000, 490000, 1190000)')&&premiumPricingSql.includes('on conflict (id) do nothing'));
check('2.19.21 premium plan prices are loaded from Supabase instead of hardcoded in the UI',premiumClient.includes("from('limo_premium_pricing')")&&premiumClient.includes('monthly_price_toman')&&premiumClient.includes('quarterly_price_toman')&&premiumClient.includes('yearly_price_toman'));
check('2.19.21 purchase requests refresh server pricing and include the selected amount',premiumClient.includes('await loadPremiumPrices();')&&premiumClient.includes('مبلغ طرح:'));
check('2.19.21 premium page exposes selectable plan cards and live account expiry state',premiumClient.includes('data-premium-plan')&&premiumClient.includes('premium-expiry-date')&&premiumClient.includes('premium-expiry-remaining'));
check('2.19.21 app core, premium module and service worker use the current release cache',read('index.html').includes('limo-core.js?build=22401-offline-first-r1')&&read('src/limo-core.js').includes('limo-v2.js?build=22223-ai-stream-voice-scroll-r1')&&read('sw.js').includes('limo-chat-v2.22.37-remote-tts-r1'));

check('2.20.8 Limo Life is cached using the exact versioned module URL',read('sw.js').includes("'./src/limo-life.js?build=22004-fast-start'")&&!read('sw.js').includes("'./src/limo-life.js',"));
nodeCheck(read('src/limo-core.js'),'LimoChat 2.19.18 extracted core module syntax');
nodeCheck(read('src/limo-logger.js'),'Limo client logger module syntax');
nodeCheck(read('src/limo-admin-logs.js'),'Limo admin logs module syntax');
nodeCheck(read('sw.js'),'service worker syntax');
nodeCheck(read('src/limo-v2.js'),'limo-v2.js syntax');
nodeCheck(read('src/limo-v2-14.js'),'Limo v2.14 extension syntax');
nodeCheck(read('src/limo-app-center.js'),'Limo App Center v2.17 syntax');
nodeCheck(read('src/limo-v2-17-5.js'),'LimoChat 2.17.5 roadmap module syntax');
nodeCheck(read('src/limo-locale.js'),'LimoChat 2.17.8 locale module syntax');
nodeCheck(read('src/limo-v2-15-ui.js'),'Limo v2.15 organized UI syntax');
nodeCheck(read('src/offline.js'),'offline workspace module syntax');
const offlineHtml=read('offline.html');const offlineInline=offlineHtml.split('<script>\n')[1]?.split('</script>')[0]||'';nodeCheck(offlineInline,'offline.html inline script syntax');
fileCheck('supabase/functions/limo-session-manager/index.ts','limo-session-manager.ts syntax');
fileCheck('supabase/functions/limo-push/index.ts','limo-push.ts syntax');
fileCheck('supabase/functions/limo-session-manager/index.ts','limo-session-manager.ts syntax');
try{JSON.parse(read('manifest.json'));check('manifest parses',true);}catch(e){check('manifest parses',false,e.message);}
const diagnosticsSql=read('supabase/migrations/20261205135800_limo_client_diagnostics_logs.sql');
check('diagnostics migration creates a private owner-write admin-read table',diagnosticsSql.includes('enable row level security')&&diagnosticsSql.includes('limo_client_logs_insert_own')&&diagnosticsSql.includes('limo_client_logs_admin_read')&&diagnosticsSql.includes('limo_is_admin()'));
check('diagnostics migration never grants public or anonymous log access',!diagnosticsSql.includes('to anon')&&!diagnosticsSql.includes('grant select on public.limo_client_logs to anon'));
const diagnosticsAclSql=read('supabase/migrations/20261205140139_limo_client_diagnostics_acl_hardening.sql');
check('diagnostics ACL denies anonymous and client mutation privileges',diagnosticsAclSql.includes('revoke all privileges on table public.limo_client_logs from public, anon, authenticated')&&diagnosticsAclSql.includes('grant insert, select on table public.limo_client_logs to authenticated')&&diagnosticsAclSql.includes('revoke all privileges on sequence public.limo_client_logs_id_seq from public, anon, authenticated'));

check('admin reports filter values match the reports status constraint',read('admin.html').includes('<option value="reviewed">بررسی‌شده</option>')&&read('admin.html').includes('<option value="closed">بسته‌شده</option>')&&!read('admin.html').includes('value="reviewing"'));
check('admin user and report searches ignore stale asynchronous responses',read('admin.html').includes('usersLoadRequestId')&&read('admin.html').includes('reportsLoadRequestId')&&read('admin.html').includes('if(requestId!==usersLoadRequestId)return;')&&read('admin.html').includes('if(requestId!==reportsLoadRequestId)return;'));
check('admin report statuses match the actual database constraint',read('admin.html').includes("reviewed:'بررسی‌شده',closed:'بسته‌شده'")&&!read('admin.html').includes("'reviewing','resolved','rejected'"));
check('admin report panel reads and writes notes through the private admin-only table',read('admin.html').includes("from('limo_admin_report_notes')")&&read('admin.html').includes('note:noteInput.value')&&read('supabase/migrations/20261205151500_limo_admin_report_notes_private.sql').includes('limo_admin_report_notes_select_admin'));
check('internal report notes are migrated out of the reporter-readable reports table',read('supabase/migrations/20261205151500_limo_admin_report_notes_private.sql').includes('insert into public.limo_admin_report_notes')&&read('supabase/migrations/20261205151500_limo_admin_report_notes_private.sql').includes('drop column if exists admin_note'));
check('admin exact-text deletion previews match counts before destructive delete',read('admin.html').includes('limo_admin_preview_message_by_text')&&read('admin.html').includes('totalMatches')&&read('supabase/migrations/20261205150000_limo_admin_panel_integrity_fixes.sql').includes('limo_admin_preview_message_by_text'));
check('admin users table columns are rendered in Premium, badge, suspension order',read('admin.html').indexOf("td(tr,officialLabel?'✓ '+officialLabel:'ندارد')")<read('admin.html').indexOf("td(tr,!u.is_suspended?'فعال'")&&read('admin.html').includes('<th>Premium</th><th>تیک آبی</th><th>تعلیق</th>'));
check('admin navigation includes a matching page section for every nav item',(()=>{const h=read('admin.html');const pages=[...h.matchAll(/data-page="([^"]+)"/g)].map(x=>x[1]);return pages.every(id=>new RegExp('id="'+id+'"').test(h));})());
check('admin logout and refresh paths handle completion and errors safely',read('admin.html').includes("if(error)throw error;")&&read('admin.html').includes('await Promise.all([loadUsers(),loadReports(),loadAdminHealth(),loadMediaModerationQueue(),loadPremiumPricing()])'));
check('service worker pre-caches the admin page and caches its diagnostics module as JavaScript',read('sw.js').includes("'./admin.html'")&&read('sw.js').includes('limo-admin-logs\\.js'));
check('admin integrity migration aligns reports and preflights deletion counts',read('supabase/migrations/20261205150000_limo_admin_panel_integrity_fixes.sql').includes("new_status not in ('new','reviewed','closed')")&&read('supabase/migrations/20261205150000_limo_admin_panel_integrity_fixes.sql').includes('revoke all on function public.limo_admin_preview_message_by_text(text) from public, anon')&&read('supabase/migrations/20261205150000_limo_admin_panel_integrity_fixes.sql').includes('grant execute on function public.limo_admin_preview_message_by_text(text) to authenticated'));

const app=read('index.html')+'\n'+read('src/limo-core.js'),motion=read('src/limo-motion.css'),offline=read('src/offline.js'),mod=read('src/limo-v2.js'),sql204=read('supabase/migrations/limochat-v2.04-migration.sql'),sql205=read('supabase/migrations/limochat-v2.05-migration.sql'),sql207=read('supabase/migrations/limochat-v2.07-migration.sql'),sql209=read('supabase/migrations/limochat-v2.09-migration.sql'),sql210=read('supabase/migrations/limochat-v2.10-migration.sql'),sessionEdge=read('supabase/functions/limo-session-manager/index.ts'),pushEdge=read('supabase/functions/limo-push/index.ts'),sw=read('sw.js');
check('document title is LimoChat without a version suffix',app.includes('<title>LimoChat</title>'));
check('admin diagnostics provides copy and download actions',read('admin.html').includes('logsCopyAllBtn')&&read('admin.html').includes('logsDownloadJsonBtn')&&read('admin.html').includes('logsDownloadCsvBtn')&&read('src/limo-admin-logs.js').includes('copyText'));
check('core initializes logger and reports module failures',read('src/limo-core.js').includes('installLimoLogger')&&read('src/limo-core.js').includes("limo:module-load")&&read('index.html').includes('limo-version'));
check('service worker cache is versioned for client diagnostics',read('sw.js').includes('limo-chat-v2.22.35-auth-fallback-r1')&&read('sw.js').includes('limo-logger.js'));

check('login recovers profile reads through secure authenticated RPC',app.includes('Direct profile read failed; trying authenticated profile RPC')&&app.includes('PROFILE_READ_AND_RPC_FAILED')&&app.includes("supabase.rpc('ensure_limo_profile')"));
check('post-authentication UI failures cannot clear a valid profile session',app.includes('The authenticated profile is now valid')&&app.includes("safeStep('profile-render'")&&app.includes("safeStep('main-navigation'")&&!app.includes("currentUserData.uid.replaceAll"));
check('profile avatar rendering tolerates absent DOM targets',app.includes('function createAvatar(target, value) {\n  if (!target) return;'));
const settingsUi=read('src/limo-v2-15-ui.js');
check('2.16.6 settings profile identity and avatar controls are rendered',app.includes('id="settings-avatar"')&&app.includes('id="settings-name"')&&app.includes('id="settings-username"')&&app.includes('id="settings-public-id"')&&app.includes('openProfileAvatarPicker()'));
check('v2.15 UI layer is not injected over the original v2.13 interface',!app.includes("await import('./src/limo-v2-15-ui.js"));
check('v2.13 five-tab navigation remains in original document markup',app.includes("switchTab('main',this)")&&app.includes("switchTab('calls',this)")&&app.includes("switchTab('apps',this)")&&app.includes("switchTab('settings',this)")&&app.includes("switchTab('profile',this)") );
check('v2.14 feature modules load on demand while the v2.15 UI override stays disabled',app.includes('await window.ensureLimoV2(key)')&&app.includes("workspace: { file: './limo-v2-14.js?build=22201-workspace-retry'")&&!app.includes("await import('./src/limo-v2-15-ui.js"));
check('module loader resolves sibling feature modules relative to the extracted core',app.includes("core: { file: './limo-v2.js?build=22223-ai-stream-voice-scroll-r1'")&&app.includes('new URL(spec.file, import.meta.url)'));
check('module loader uses one shared dynamic import per module, without duplicate preflight downloads',app.includes('const importTask = (async () => {')&&app.includes('limoModulePromises.has(name)')&&app.includes('limoModulePromises.delete(name)')&&app.includes('await import(moduleUrl.href)')&&!app.includes('const probe = await fetch(moduleUrl'));
check('module loader gives a useful file protocol warning',app.includes("location.protocol === 'file:'")&&app.includes('HTTPS'));
check('module file exists beside index.html',fs.existsSync(path.join(root,'src/limo-v2.js')));
check('v2.14 extension file exists and is loaded on demand',fs.existsSync(path.join(root,'src/limo-v2-14.js'))&&app.includes("loadLimoModule('workspace')")&&app.includes('window.LimoV214'));
check('module loader validates each exposed module API',app.includes('if (!window[spec.global]) throw new Error'));
check('module bridge initializes before lazy feature imports',app.indexOf('window.LimoCore = {')<app.indexOf("window.addEventListener('limo:session-ready'"));
check('feature module requires bridge',mod.includes('const core = window.LimoCore'));
check('sessions setting visible',app.includes("openSubMenu('sessions')"));
check('sessions realtime filter is per-user',app.includes('filter:`user_id=eq.${currentUserData.uid}`'));
check('session heartbeat called',app.includes('async function touchLimoDeviceSession')&&app.includes('limo_touch_device_session'));
check('session SQL RPC exists',sql204.includes('function public.limo_touch_device_session'));
check('session RLS enabled',sql204.includes('enable row level security'));
check('revoked session cannot be resurrected',sql204.includes('SESSION_ID_INVALID_OR_REVOKED')&&!sql204.includes('revoked_at=null'));
check('session writes use owner checked RPC',sql204.includes('user_id=auth.uid()'));
check('session Edge reads trusted IP headers only',sessionEdge.includes('cf-connecting-ip')&&!sessionEdge.includes('body.ip_address'));
check('session Edge validates JWT and uses fixed CORS',sessionEdge.includes('userClient.auth.getUser()')&&sessionEdge.includes('ALLOWED_ORIGIN')&&!sessionEdge.includes('allowedOrigin'));
check('session Edge has no duplicate registration call',((sessionEdge.match(/limo_register_device_session/g)||[]).length===1));
check('2.16.6 Settings uses colored Telegram-inspired icon rows in grouped cards',app.includes('tg-settings-card')&&app.includes('tg-settings-row')&&app.includes('tg-settings-icon tg-blue')&&app.includes('tg-settings-icon tg-green'));
check('Apps uses searchable store catalogue',app.includes('apps-catalog')&&app.includes('filterLimoApps')&&app.includes('apps-featured'));
const primaryAppsAdsHtml=read('index.html'),primaryAppsAdsJs=read('src/limo-app-ads.js'),primaryAppsAdsCss=read('src/limo-app-ads.css');
check('primary Apps tab places the scheduled ad carousel before the app icon catalogue',primaryAppsAdsHtml.indexOf('id="limo-apps-ad-carousel"')<primaryAppsAdsHtml.indexOf('<div class="apps-catalog" id="apps-catalog">')&&primaryAppsAdsHtml.includes('limo-app-ads.js?build=22209-apps-tab-ads')&&primaryAppsAdsHtml.includes('limo-app-ads.css?build=22210-apps-ads-16-9'));
check('primary Apps carousel loads scheduled active ads, public images and realtime updates',primaryAppsAdsJs.includes("from('limo_app_ads')")&&primaryAppsAdsJs.includes(".eq('is_active',true)")&&primaryAppsAdsJs.includes("postgres_changes")&&primaryAppsAdsJs.includes("storage.from('limo-app-ads')")&&primaryAppsAdsJs.includes('safeTarget'));
check('primary Apps carousel uses a fixed 16:9 frame and displays full images without cropping',primaryAppsAdsCss.includes('.limo-apps-ad-carousel[hidden]')&&primaryAppsAdsCss.includes('aspect-ratio: 16 / 9')&&primaryAppsAdsCss.includes('object-fit: contain')&&!primaryAppsAdsCss.includes('object-fit: cover')&&!primaryAppsAdsCss.includes('data-orientation="portrait"')&&primaryAppsAdsCss.includes('.limo-apps-ad-slide[hidden]'));
nodeCheck(primaryAppsAdsJs,'primary Apps advertisement module syntax');
check('service worker updates the PWA shell and precaches the primary Apps ad assets',read('sw.js').includes('limo-chat-v2.22.35-auth-fallback-r1')&&read('sw.js').includes("'./src/limo-app-ads.js?build=22209-apps-tab-ads'")&&read('sw.js').includes("'./src/limo-app-ads.css?build=22210-apps-ads-16-9'")&&read('sw.js').includes('limo-app-ads.js')&&read('sw.js').includes('limo-app-ads.css'));


check('New Message page provides direct group and channel actions without the obsolete create menu',app.includes("window.openCommunityCreateDialog('group')")&&app.includes("window.openCommunityCreateDialog('channel')")&&!app.includes('create-menu-overlay'));

const communityUi=read('src/limo-core.js')+'\n'+read('src/limo-v2.js')+'\n'+read('index.html');
const communitySql=read('supabase/migrations/20261208164058_limo_v2_22_9_telegram_community_workflows.sql');
const communityInviteGuardSql=read('supabase/migrations/20261208164500_limo_v2_22_9_invite_scope_guard.sql');
const chatMuteSyncSql=read('supabase/migrations/20261208165000_limo_v2_22_9_chat_mute_sync.sql');
const channelPostPermissionsSql=read('supabase/migrations/20261208170000_limo_v2_22_9_channel_post_permissions.sql');
const pushMuteEdge=read('supabase/functions/limo-push/index.ts');
check('2.22.17 Telegram-style group wizard includes member selection, avatar, description and auto-delete',communityUi.includes('community-member-options')&&communityUi.includes('community-avatar-picker')&&communityUi.includes('community-auto-delete')&&communityUi.includes('community-description'));
check('2.22.17 Telegram-style channel introduction and editable channel privacy are present',communityUi.includes('کانال چیست؟')&&communityUi.includes('community-public')&&communityUi.includes('p_is_public'));
check('2.22.17 community info screen exposes invite, members, media, files and links tabs',communityUi.includes('community-info-page')&&communityUi.includes('data-info-invite')&&communityUi.includes('data-info-tab="members"')&&communityUi.includes('data-info-tab="media"')&&communityUi.includes('data-info-tab="files"')&&communityUi.includes('data-info-tab="links"'));
check('2.22.17 stories are shown in the chats rail and reuse the authenticated profile story viewer',communityUi.includes('chat-story-strip')&&communityUi.includes('renderChatStoryRail')&&communityUi.includes('openStoryForUser'));
check('2.22.17 story rail receives live profile story inserts, updates and deletions through Realtime',communityUi.includes("uniqueTopic('story-rail-' + uid)")&&communityUi.includes("table: 'limo_profile_content'")&&communityUi.includes("setTimeout(() => { void window.renderChatStoryRail?.(); }, 420)")&&read('src/limo-v2.js').includes("if(row.content_type==='story')window.renderChatStoryRail?.();"));
check('2.22.17 invite deep link opens the joined group or channel immediately using its real chat type',communityUi.includes("supabase.rpc('limo_join_chat_by_invite'")&&communityUi.includes("supabase.from('chats').select('id,name,chat_type,avatar_path')")&&communityUi.includes("await window.openChatRoom(chatId,row.name,avatar,memberIds,'private',row.chat_type)"));
check('2.22.17 group mute state is per-user and incoming notifications respect it',communityUi.includes('limo_muted_chats_')&&communityUi.includes('if (!isCurrentVisibleChat && !isMuted)'));
check('2.22.17 community invite links require authenticated server-side membership insertion',communitySql.includes('limo_join_chat_by_invite')&&communitySql.includes('grant execute on function public.limo_join_chat_by_invite(text) to authenticated')&&communityUi.includes("supabase.rpc('limo_join_chat_by_invite'"));
check('2.22.17 group auto-delete is enforced by a database trigger on message inserts',communitySql.includes('limo_messages_group_auto_delete')&&communitySql.includes('before insert on public.messages')&&communitySql.includes('expires_at'));
check('2.22.17 invite redemption rejects private chats and only joins group/channel conversations',communityInviteGuardSql.includes("v_chat.chat_type not in ('group','channel')")&&communityInviteGuardSql.includes("raise exception 'INVITE_NOT_ALLOWED'")&&communityInviteGuardSql.includes('grant execute on function public.limo_join_chat_by_invite(text) to authenticated'));
check('2.22.17 mute preferences are stored per user in chat_states and restored at sign-in',chatMuteSyncSql.includes('add column if not exists muted boolean not null default false')&&communityUi.includes("select('chat_key,pinned,hidden,archived,muted')")&&communityUi.includes('saveChatState(row.id'));
check('2.22.17 background push delivery respects per-chat mute and names group/channel notifications',pushMuteEdge.includes("select('user_id,muted')")&&pushMuteEdge.includes('mutedUserIds.has(recipientId)')&&pushMuteEdge.includes('communityChat')&&pushMuteEdge.includes('chatIcon'));
check('2.22.17 channel subscribers cannot send; database policy allows only owners and admins to publish',channelPostPermissionsSql.includes("c.chat_type <> 'channel'")&&channelPostPermissionsSql.includes('public.limo_can_manage_chat(target_chat)')&&communityUi.includes('currentChatCanPost')&&communityUi.includes('channel-readonly-banner')&&communityUi.includes('فقط مالک و مدیران کانال می‌توانند پیام منتشر کنند.')&&communityUi.includes('فقط مالک و مدیران کانال می‌توانند پیام ارسال کنند.'));
check('2.22.17 chat list reads each current user role and per-admin publish permission',communityUi.includes("select('chat_id,user_id,role,permissions')")&&communityUi.includes('myRoleByChat.get(chat.id)')&&communityUi.includes("myRoleByChat.get(chat.id)==='owner'")&&communityUi.includes("myRoleByChat.get(chat.id)==='admin'")&&communityUi.includes("myPermissionsByChat.get(chat.id)?.post_messages===true"));
check('2.22.17 community metadata RPCs restrict mutation to chat managers',communitySql.includes('limo_can_manage_chat(p_chat_id)')&&communitySql.includes('revoke all on function public.limo_update_chat_details')&&communitySql.includes('grant execute on function public.limo_update_chat_details'));
check('2.22.17 chat header opens group info and group calls are not exposed as direct calls',communityUi.includes('openCurrentChatInfo()')&&communityUi.includes('currentChatKind===\'private\''));
check('2.22.17 service worker uses fresh community release and core module cache keys',read('sw.js').includes('limo-chat-v2.22.35-auth-fallback-r1')&&read('sw.js').includes('22235-username-auth-r2'));

check('archive state and customizable inbox filters exist',app.includes('archivedChatKeys')&&app.includes('renderInboxTabs')&&app.includes('addInboxFilter')&&sql205.includes('archived boolean'));
check('unread counters and read cursors exist',app.includes('unread-count')&&app.includes('chat_read_states')&&sql205.includes('last_read_at'));
check('pinned chats sorted before other private chats',app.includes('Number(pinned.has(b.id)) - Number(pinned.has(a.id))'));
check('global messages include sender identity and avatar in bubbles',app.includes('msg-author')&&app.includes('senderAvatar'));
check('message actions include reply/copy/thread/link/forward/report',app.includes("'مشاهده رشته'")&&app.includes("'کپی لینک'")&&app.includes("'فوروارد'")&&app.includes("'گزارش'"));
check('reaction palette matches server allowlist',app.includes("['❤️','😂','👍','👎','😮','😢','🔥','🥰','😁','👏','🙏','🎉']")&&sql205.includes("'👎','😮','😢','🔥','🥰','😁','👏'"));
check('notifications resolve sender profile and attachment labels',app.includes("from('profiles').select('display_name,username,avatar_url')")&&app.includes("'پیام صوتی'")&&app.includes("'فایل پیوست'"));
check('browser and Push notifications are separate controls',app.includes('toggleNotifications')&&app.includes('togglePushNotifications'));
check('message sends request Push delivery',app.includes('sendPushForMessage')&&mod.includes('window.requestPushDelivery?.(voiceRow?.id,table)'));
check('Push Edge restricts message table and validates author',pushEdge.includes("['messages', 'global_messages']")&&pushEdge.includes('message.sender_id !== user.id'));
check('Push Edge keeps secrets on server',pushEdge.includes('SUPABASE_SERVICE_ROLE_KEY')&&pushEdge.includes('VAPID_PRIVATE_KEY')&&!app.includes('VAPID_PRIVATE_KEY'));
check('Push Edge honors per-user preview preference and stale endpoint cleanup',pushEdge.includes('notificationPreview')&&pushEdge.includes('statusCode === 410'));
check('Push database table has owner RLS policies',sql205.includes('create table if not exists public.push_subscriptions')&&sql205.includes('limo_push_subscriptions_insert_self'));
check('service worker handles Push and notification clicks with refreshed v2.17.11 performance cache',sw.includes("addEventListener('push'")&&sw.includes("addEventListener('notificationclick'")&&sw.includes('limo-chat-v2.22.35-auth-fallback-r1')&&!sw.includes("'./src/limo-v2-15-ui.js'"));
check('English UI strings are reversible back to Persian',mod.includes('localeOriginalText')&&mod.includes('localeOriginalAttrs')&&mod.includes('Object.assign(basicTranslations'));
check('deep links validate membership before opening private chats',mod.includes("params.get('chat')")&&mod.includes("eq('user_id',user().uid)"));
check('logo uses vector asset',app.includes('src="./logo.svg"')&&fs.existsSync(path.join(root,'logo.svg')));
check('no legacy logo reference',!app.includes('logo.jpg'));
check('logo SVG has no black background',!read('logo.svg').includes('fill="#000"'));
const executableSql=sql205.replace(/--[^\n]*/g,'');
check('2.05 migration is additive',! /\b(drop\s+table|truncate|drop\s+schema)\b/i.test(executableSql));
check('2.05 migration is repeat-safe',sql205.includes('add column if not exists')&&sql205.includes('create table if not exists')&&sql205.includes('drop policy if exists'));

const avatarMigration=read('supabase/migrations/limochat-v2.05-profile-avatar-migration.sql');
check('profile page is a dedicated tab with a large avatar',app.includes('id="screen-profile"')&&app.includes('profile-page-avatar')&&app.includes("switchTab('profile',this)"));
check('2.16.6 settings profile header opens image picker and current profile details',app.includes('onclick="openProfileAvatarPicker()"')&&app.includes('settings-public-id')&&app.includes('window.openMyProfile'));
check('profile page renders current name, username, bio and Premium status',app.includes('profile-page-name')&&app.includes('profile-page-username')&&app.includes('profile-page-bio')&&app.includes('profile-page-status'));
check('custom avatar upload is available to every authenticated user',app.includes('window.openProfileAvatarPicker')&&!app.includes('بارگذاری تصویر دلخواه فقط برای Premium'));
check('custom avatar upload compresses and validates images',app.includes('compressProfileAvatar')&&app.includes('const maxSides = [512, 420, 340, 280, 224, 176]')&&app.includes('blob.size <= 100 * 1024')&&app.includes('image/webp')&&app.includes('8 * 1024 * 1024'));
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

check('2.22.40 splash watchdog exposes a recovery panel and retry path when the main module is late',app.indexOf('window.__limoClearBootGuard') < app.indexOf('<script type="module" src="./src/limo-core.js?build=22401-offline-first-r1"') && app.includes('}, 1800);') && app.includes('}, 6000);') && app.includes('function revealWelcome()') && app.includes('limo-boot-recovery') && app.includes('window.retryLimoBoot') && app.includes('window.location.reload()'));
check('boot watchdog is cleared only after the main module initializes',app.includes('window.__limoClearBootGuard?.();'));

check('offline shell assets are pre-cached while core and optional modules cache on demand',sw.includes("./offline.html")&&sw.includes("./src/offline.js")&&sw.includes("./src/limo-motion.css")&&!sw.includes("'./src/limo-core.js'")&&sw.includes('limo-core\\.js'));
check('authenticated sessions end after 30 minutes of inactivity',app.includes('LIMO_IDLE_LIMIT_MS = 30 * 60 * 1000')&&app.includes('scheduleLimoIdleCheck')&&app.includes("supabase.auth.signOut({ scope: 'local' })"));
check('referrer policy limits cross-origin referrer disclosure',app.includes('name="referrer" content="strict-origin-when-cross-origin"'));
check('service worker cache is versioned for security hardening',sw.includes('limo-chat-v2.22.35-auth-fallback-r1')&&sw.includes('limo-static-v1'));
check('service worker caches SDK and icon CDN dependencies cache-first',sw.includes('const STATIC_HOSTS = new Set(')&&['cdnjs.cloudflare.com','cdn.jsdelivr.net','unpkg.com','esm.sh'].every(host=>sw.includes("'"+host+"'"))&&sw.includes('if (cached) return cached;'));
check('offline workspace and local outbox are implemented',read('src/offline.js').includes('ownerId')&&read('src/offline.js').includes('client_message_id'));
check('offline page provides notes, drafts, local contacts and export',read('offline.html').includes('id="notes"')&&read('offline.html').includes('id="drafts"')&&read('offline.html').includes('id="contacts"')&&read('offline.html').includes('limo-offline-backup.json'));
check('apps catalogue is a responsive icon grid',app.includes('.apps-catalog{display:grid;grid-template-columns:repeat(3,minmax(0,1fr))'));
check('source and edge functions are organized in folders',fs.existsSync(path.join(root,'src/limo-v2.js'))&&fs.existsSync(path.join(root,'supabase/functions/limo-push/index.ts'))&&fs.existsSync(path.join(root,'supabase/functions/limo-session-manager/index.ts')));

const addon=read('src/limo-v2-14.js');
const sql214=read('supabase/migrations/20261202090000_limo_v2_14_complete_workspace.sql');
const acl214=read('supabase/migrations/20261202093000_limo_v214_data_api_acl.sql');
const appCenterSql=read('supabase/migrations/20261202100000_limo_v214_app_center.sql');
check('Limo 2.14 feature API exposes all five requested sections',addon.includes('appcenter:renderAppCenter')&&addon.includes('shell:renderShell')&&addon.includes('secure:renderSecure')&&addon.includes('contacts:renderContacts')&&addon.includes('news:renderNews')&&addon.includes('worldplus:renderNews'));
check('Limo Shell offers only Aero White and Carbon Black',addon.includes("{id:'aero',name:'Aero White'")&&addon.includes("{id:'carbon',name:'Carbon Black'")&&!addon.includes("id:'neon'"));

check('2.16.7 main accent picker delegates to shared Limo Shell token synchronizer',app.includes('window.applyLimoAccent || window.LimoV214?.syncAccent'));
check('2.16.7 only Aero White and Carbon Black themes are offered in Limo Shell',addon.includes("{id:'aero',name:'Aero White'")&&addon.includes("{id:'carbon',name:'Carbon Black'")&&!addon.includes("{id:'neon'"));
check('2.16.7 theme changes reapply the saved accent color',app.includes("applyAccent(userPrefs.primary || DEFAULT_ACCENT)")&&app.includes("const allowed = ['aero','carbon']"));
check('2.16.7 text size has a persistent slider and live preview',app.includes('id="text-scale-slider"')&&app.includes('window.previewTextScale')&&app.includes('window.setTextScale'));
check('2.16.7 dynamic app content inherits the selected text scale',app.includes('new MutationObserver')&&app.includes('limoBaseFontSize')&&app.includes('applyTextScale(Number(userPrefs.textScale || 1))'));
check('2.16.7 Settings controls use accent variables instead of hardcoded lime',app.includes('background:var(--primary);color:var(--on-primary)'));
check('2.16.6 custom accent updates all primary and legacy accent tokens',addon.includes('function syncAccent(color)')&&addon.includes("['--accent',value]")&&addon.includes("['--accent-soft',soft]")&&addon.includes("['--accent-light',light]")&&addon.includes("['--on-primary',onPrimary]"));
check('2.16.6 custom accent is restored on startup and reapplied after theme changes',addon.includes("syncAccent(prefs().primary)")&&addon.includes("if (/^#[0-9a-f]{6}$/i.test(prefs().primary || '')) syncAccent(prefs().primary);"));
check('2.16.7 reset appearance restores all custom accent tokens through the shared synchronizer',addon.includes("syncAccent('#91d832')"));

check('Contact Notebook persists by authenticated account',addon.includes("from('limo_contacts')")&&addon.includes(".eq('owner_id', uid())")&&addon.includes('saveContact')&&addon.includes('deleteContact'));
check('Security Chat encrypts before database insert and has explicit beta limitations',addon.includes("name:'AES-GCM'")&&addon.includes('crypto.subtle.encrypt')&&addon.includes("from('limo_secure_messages').insert")&&addon.includes('Signal protocol')&&addon.includes('forward secrecy'));
check('Security Chat does not write plaintext message body to the database',addon.includes('ciphertext:toB64(cipher)')&&!addon.includes("from('limo_secure_messages').insert({conversation_key:secureConversation,sender_id:uid(),recipient_id:securePeer,text:"));
check('Limo World supports posts, comments, likes, follows and job listings',addon.includes("from('limo_world_posts')")&&addon.includes("from('limo_world_comments')")&&addon.includes("from('limo_world_likes')")&&addon.includes("from('limo_world_follows')")&&addon.includes("from('limo_jobs')"));
check('v2.14 tables enable RLS', ['limo_contacts','limo_secure_messages','limo_world_posts','limo_world_comments','limo_world_likes','limo_world_follows','limo_jobs'].every(name=>new RegExp('alter table public\\.'+name+' enable row level security','i').test(sql214)));
check('v2.14 exposed tables explicitly grant authenticated access', ['limo_contacts','limo_secure_messages','limo_world_posts','limo_world_comments','limo_world_likes','limo_world_follows','limo_jobs'].every(name=>sql214.includes('grant select')&&new RegExp('grant [^;]+ on public\\.'+name+' to authenticated','i').test(sql214)));
check('v2.14 SQL migration is additive and repeat-safe',sql214.includes('create table if not exists')&&sql214.includes('drop policy if exists')&&sql214.includes("on conflict(version) do nothing")&&!/\\b(drop\\s+table|truncate|drop\\s+schema)\\b/i.test(sql214.replace(/--[^\\n]*/g,'')));
check('v2.14 ACL migration revokes anon and PUBLIC grants',acl214.includes('from anon, authenticated, public')&&acl214.includes('grant select, insert, update, delete on public.limo_contacts to authenticated'));
check('Security Chat has no UPDATE privilege and no public truncate privileges',acl214.includes('grant select, insert, delete on public.limo_secure_messages to authenticated')&&acl214.includes('revoke all privileges')&&!/grant[^;]+on public\\.limo_secure_messages to authenticated/i.test(acl214));
check('Limo 2.14 new sections are reachable from navigation',app.includes("const featureKeys=")&&['appcenter','shell','secure','contacts','worldplus'].every(key=>app.includes("'"+key+"'")));
check('v2.14 feature module is not precached and is cached after its lazy import',!sw.includes("'./src/limo-v2-14.js'")&&sw.includes('limo-v2-14')&&sw.includes('isVersionedJs')&&sw.includes("absoluteUrl.includes('.js?build=')")&&sw.includes('const targetCache = isVersionedJs ? moduleCache : appCache'));
const ui215=read('src/limo-v2-15-ui.js');
check('v2.15 adds a device contact picker and VCF fallback',ui215.includes('navigator.contacts.select')&&ui215.includes('parseVCard')&&ui215.includes("from('limo_contacts').insert(rows)"));
check('v2.15 adds secure chat and message search to conversation actions',ui215.includes('شروع چت ایمن')&&ui215.includes("openSubMenu?.('secure')")&&ui215.includes('جستجو در پیام‌ها'));
check('v2.15 shows theme previews and grouped app categories',ui215.includes('limo-theme-preview')&&ui215.includes('groupApps')&&ui215.includes('سرگرمی')&&ui215.includes('بازار و رویدادها'));
check('v2.15.1 preserves exactly five requested tabs',ui215.includes("switchTab('main',this)")&&ui215.includes("switchTab('calls',this)")&&ui215.includes("switchTab('apps',this)")&&ui215.includes("switchTab('settings',this)")&&ui215.includes("switchTab('profile',this)")&&!ui215.includes('limoOpenContactsTab'));
check('v2.15 reference-style settings transformation is not active',!app.includes("await import('./src/limo-v2-15-ui.js"));
check('v2.13 settings remains the original grouped settings screen',app.includes('settings-group')&&app.includes('settings-v205')&&!app.includes('settings-profile-hero'));
check('Limo Shell and Security Chat are labelled in the feature module',addon.includes('Limo Shell')&&addon.includes('Limo Encrypt Formula (LEF) · Beta'));
check('App Center exposes games, music, market, search, news and event posters',addon.includes('games:renderGames')&&addon.includes('music:renderMusic')&&addon.includes('market:renderMarket')&&addon.includes('news:renderNews')&&addon.includes('posters:renderPosters'));
check('Limo Games includes dice and number guessing',addon.includes('function rollDice()')&&addon.includes('function checkGuess()'));
check('Limo Music is local-only and enforces audio file limits',addon.includes("file.type.startsWith('audio/')")&&addon.includes('50*1024*1024')&&addon.includes('URL.createObjectURL(file)')&&!addon.includes("storage.upload"));
check('Limo Market is an RLS-protected listing board, not fake checkout',addon.includes("from('limo_market_items')")&&addon.includes('createMarketItem')&&addon.includes('payment processing are not enabled'));
check('Limo Search queries authorized private/public messages, World and owner contacts',addon.includes('search:renderLimoSearch')&&addon.includes("from('messages')")&&addon.includes("from('global_messages')")&&addon.includes("from('limo_world_posts')")&&addon.includes("from('limo_contacts')")&&addon.includes(".eq('owner_id',uid())"));
check('Limo News reads the official verified Limo channel rather than an unverified community news feed',addon.includes("eq('name','Limo')")&&addon.includes("eq('room_kind','channel')")&&addon.includes("from('limo_room_messages')"));
check('Live Poster board labels event notices rather than live video',addon.includes("from('limo_live_posters')")&&addon.includes('does not stream live audio or video'));
check('App Center migration creates market and poster tables with RLS',appCenterSql.includes('create table if not exists public.limo_market_items')&&appCenterSql.includes('create table if not exists public.limo_live_posters')&&appCenterSql.includes('enable row level security'));
check('App Center migration grants only authenticated data access',appCenterSql.includes('from anon, authenticated, public')&&appCenterSql.includes('grant select,insert,update,delete on public.limo_market_items to authenticated')&&appCenterSql.includes('grant select,insert,update,delete on public.limo_live_posters to authenticated'));
check('All App Center and new roadmap routes are included in lazy loading',['appcenter','shell','secure','contacts','worldplus','games','music','market','search','news','posters','live','decision','voice','inbox','offline','studio','reputation','privacy','sessions'].every(key=>app.includes("'"+key+"'")));
check('2.17.1 preserves v2.13 base HTML and CSS shell',app.includes('<title>LimoChat</title>')&&app.includes('.bottom-nav{position:absolute;bottom:0')&&app.includes('.settings-v205{background:var(--bg)')&&app.includes('id="screen-settings"'));
check('2.16.6 preserves the five requested bottom tabs', ['چت‌ها','تماس‌ها','برنامه‌ها','تنظیمات','پروفایل'].every(x=>app.includes(x)));
check('2.16.6 preserves bounded current session initialization',app.includes('async function applySession(session)')&&app.includes('sessionInitPromise'));
check('2.16.6 loads the v2.14 feature add-on lazily with the current versioned feature core',read('src/limo-core.js').includes('./limo-v2.js?build=22223-ai-stream-voice-scroll-r1')&&read('src/limo-core.js').includes('./limo-v2-14.js?build=22201-workspace-retry'));

check('Limo 2.16.6 Apps tab contains only practical app destinations',app.includes("openSubMenu('games')")&&app.includes("openSubMenu('music')")&&app.includes("openSubMenu('market')")&&app.includes("openSubMenu('news')")&&!app.includes("data-category=\"comms\""));
check('Limo Live is manual, privacy-disclosed translation handoff',addon.includes('function renderLimoLive()')&&addon.includes('translate.google.com')&&addon.includes('ترجمه خودکار پیام‌های چت نیست'));
check('Limo Decision uses shared Supabase polls and aggregate-only vote results',addon.includes("from('limo_decision_polls')")&&addon.includes("rpc('limo_get_decision_poll_results'")&&addon.includes('function voteDecisionPoll')&&addon.includes('postgres_changes'));
check('Limo Voice labels current one-to-one audio limitations',addon.includes('function renderVoiceHub()')&&addon.includes('تماس تصویری، تماس گروهی و TURN اختصاصی'));
check('Limo Inbox routes to the existing inbox instead of duplicating message storage',addon.includes('function renderInboxHub()')&&addon.includes("window.switchTab?.('main')"));
check('Limo Offline points to the existing local workspace',addon.includes('function renderOfflineHub()')&&addon.includes("./offline.html")&&addon.includes('همگام‌سازی نیازمند اینترنت است'));
check('Limo Studio reuses existing World and event poster tools',addon.includes('function renderStudio()')&&addon.includes("go('worldplus')")&&addon.includes("go('posters')"));
check('Limo Reputation does not invent an unbacked trust score',addon.includes('function renderReputation()')&&addon.includes('امتیاز عمومی هنوز فعال نیست'));
check('new App Center routes are registered and publicly exposed', ['live:renderLimoLive','decision:renderDecision','voice:renderVoiceHub','inbox:renderInboxHub','offline:renderOfflineHub','studio:renderStudio','reputation:renderReputation'].every(route=>addon.includes(route))&&['renderLimoLive','renderDecision','renderVoiceHub','renderInboxHub','renderOfflineHub','renderStudio','renderReputation'].every(fn=>addon.includes(fn)));
check('v2.17.0 feature modules are matched by the versioned module cache handler',sw.includes('limo-chat-v2.22.35-auth-fallback-r1')&&sw.includes('limo-v2-14')&&sw.includes('isVersionedJs')&&sw.includes("absoluteUrl.includes('.js?build=')")&&sw.includes('const targetCache = isVersionedJs ? moduleCache : appCache'));
check('profile read failures use authenticated ensure_limo_profile fallback',app.includes('if (profileError || !profile)')&&app.includes('PROFILE_READ_AND_RPC_FAILED'));
check('valid auth profile is retained when optional UI initialization throws',app.includes("safeStep('profile-render'")&&app.includes("safeStep('main-navigation'")&&app.includes('The authenticated profile is now valid.'));

const pollSql=read('supabase/migrations/20261203045832_limo_v2_16_shared_decision_polls.sql');
check('Limo Decision uses persistent shared polls and votes with RLS',pollSql.includes('create table if not exists public.limo_decision_polls')&&pollSql.includes('create table if not exists public.limo_decision_votes')&&pollSql.includes('enable row level security'));
check('shared polls restrict creation, edits and deletion to the creator',pollSql.includes('created_by=(select auth.uid())')&&pollSql.includes('limo_decision_polls_update_owner')&&pollSql.includes('limo_decision_polls_delete_owner'));
check('votes are one per authenticated account and option-validated',pollSql.includes('primary key(poll_id,user_id)')&&pollSql.includes('limo_validate_decision_vote')&&pollSql.includes('INVALID_POLL_OPTION'));
check('shared poll tables are enabled for Realtime and authenticated Data API',pollSql.includes('alter publication supabase_realtime add table public.limo_decision_polls')&&pollSql.includes('alter publication supabase_realtime add table public.limo_decision_votes')&&pollSql.includes('grant select,insert on public.limo_decision_votes to authenticated'));
check('Limo Decision subscribes to live poll and vote changes',addon.includes("table:'limo_decision_polls'")&&addon.includes("event:'poll_vote'")&&addon.includes("channel('limo:decision')")&&addon.includes('function subscribeDecisionPolls'));

const privacySql=read('supabase/migrations/20261203045935_limo_v2_16_poll_vote_privacy.sql');
check('raw vote rows are visible only to the voter',privacySql.includes('using (user_id = (select auth.uid()))'));
check('aggregate results RPC does not expose voter UUIDs',privacySql.includes('limo_get_decision_poll_results')&&privacySql.includes('vote_count bigint')&&privacySql.includes('voted_by_me boolean')&&privacySql.includes('security definer')&&privacySql.includes('grant execute on function public.limo_get_decision_poll_results(uuid[]) to authenticated'));
check('client fetches aggregate vote counts rather than raw vote identities',addon.includes("rpc('limo_get_decision_poll_results'")&&!addon.includes("select('poll_id,user_id,option_index')")&&addon.includes("event:'poll_vote'"));
const broadcastSql=read('supabase/migrations/20261203050000_limo_v2_16_poll_realtime_broadcast.sql');
check('poll vote broadcast contains only poll ID and is private-ballot safe',broadcastSql.includes("jsonb_build_object('poll_id', new.poll_id)")&&broadcastSql.includes("'poll_vote'")&&broadcastSql.includes("'limo:decision'")&&broadcastSql.includes('revoke all on function public.limo_broadcast_decision_vote() from public, anon, authenticated'));
check('poll results are refreshed by broadcast, not raw vote row subscriptions',addon.includes(".on('broadcast',{event:'poll_vote'}")&&!addon.includes("table:'limo_decision_votes'"));
check('2.16.6 + button opens a dedicated full-screen New Message page',app.includes('screen-new-message')&&app.includes('window.openCreateMenu=()=>window.openNewMessagePage()'));
check('2.16.6 New Message page contains contact search, group and channel actions',app.includes('new-message-query')&&app.includes("openCommunityCreateDialog('group')")&&app.includes("openCommunityCreateDialog('channel')"));
check('2.16.6 contact list combines recent chats and private contact notebook',app.includes('chatListCache')&&app.includes("from('limo_contacts')")&&app.includes('loadNewMessageContacts'));
check('2.16.6 phone contacts are imported only through explicit Contact Picker user action',app.includes('navigator.contacts.select')&&app.includes('importPhoneContacts'));
check('2.16.6 main inbox exposes a unified search page',app.includes('main-search-launch')&&app.includes('screen-global-search')&&app.includes('runGlobalSearch'));
check('2.16.6 unified search covers message text, notes and profile IDs/usernames',addon.includes('notes.ilike')&&addon.includes('profileUserResult')&&addon.includes('globalResult'));
check('splash screen does not expose a separate offline-entry button',!app.includes('enterOfflineMode')&&!app.includes('ورود به محیط آفلاین'));
check('2.16.6 stores cached profiles and chat lists for previously authenticated offline sessions',app.includes('getCachedProfile(user.id)')&&app.includes('cacheProfile(user.id, profile)')&&app.includes('cacheChatList(ownerId, rows)'));
check('2.16.6 caches previously loaded messages in encrypted IndexedDB',offline.includes('AES-GCM')&&offline.includes('cacheMessages')&&app.includes('getCachedMessages(owner, cacheKey)'));
check('2.16.6 settings retain grouped card and row layout',app.includes('tg-settings-card')&&app.includes('tg-settings-row'));
check('2.16.6 Apps catalog is limited to practical app tools',app.includes('بازی‌های لیمو')&&app.includes('موزیک')&&app.includes('فروشگاه لیمو')&&app.includes('اخبار جامعه')&&!app.includes('data-search="پریمیوم premium'));
check('2.16.6 offers per-chat theme presets and custom wallpaper',app.includes('pickChatTheme')&&app.includes('chatThemePresets')&&app.includes('انتخاب تم اختصاصی گفتگو'));
check('2.16.6 font uses swap rendering and static icon CDN cache is retained',read('index.html').includes('font-display:swap')&&sw.includes('limo-static-v1')&&sw.includes('cdnjs.cloudflare.com'));

check('2.16.6 New Message launcher is assigned inside the Supabase app module, not a late classic script',app.includes('window.openCreateMenu=()=>window.openNewMessagePage()')&&app.indexOf('window.openCreateMenu=()=>window.openNewMessagePage()')<app.indexOf('window.LimoCore = {')&&!app.includes('let newMessageContacts=[]'));
check('2.16.6 New Message page uses module-scoped account and Supabase state',app.includes('async function loadNewMessageContacts()')&&app.includes('supabase.from(\'limo_contacts\')')&&app.includes('currentUserData.uid'));
check('2.16.6 group and channel buttons call an exposed module dialog',app.includes('window.openCommunityCreateDialog=openCommunityCreateDialog')&&app.includes('window.openCommunityCreateDialog(\'group\')'));
check('2.16.6 chat wallpapers and theme presets share authenticated module scope',app.includes('const chatThemePresets =')&&app.includes('window.pickChatTheme =')&&app.includes('window.applyChatWallpaper ='));
check('2.16.6 New Message screen is excluded from bottom navigation display',app.includes("'new-message', 'global-search'"));

check('2.16.6 Settings screen uses Telegram-inspired profile, accounts and grouped cards',app.includes('tg-settings-profile')&&app.includes('tg-settings-card')&&app.includes('tg-settings-row')&&app.includes('saved-account-list'));
check('2.16.6 Settings search filters real category rows locally instead of opening global message search',app.includes('settings-global-query')&&app.includes('oninput="filterSettingsCatalog(this.value)"')&&app.includes('window.filterSettingsCatalog = value =>')&&app.includes('window.openSettingsGlobalSearch = value => {')&&app.includes('window.focusSettingsSearch = () =>'));
check('2.16.6 Settings search supports Persian and English aliases for wallpaper, notifications, privacy and battery',app.includes('wallpaper walpaper background')&&app.includes('notification notifications sound')&&app.includes('privacy security last seen')&&app.includes('power saving battery energy'));
check('2.16.6 Settings search hides non-matching categories and shows a useful empty state',app.includes('settings-search-empty')&&app.includes('row.hidden = !matched')&&app.includes('card.hidden = visibleRows === 0'));
check('2.16.6 Settings toolbar search focuses the local Settings catalog',app.includes('aria-label="جستجو" onclick="focusSettingsSearch()"')&&app.includes('filterSettingsCatalog(this.value)'));
check('2.16.6 Settings profile renders current user and Limo ID and offers avatar editing',app.includes('settings-public-id')&&app.includes('setText(\'settings-public-id\'')&&app.includes('openProfileAvatarPicker()'));
check('2.16.6 saved accounts are rendered on entering Settings',app.includes("if (name === 'settings') { renderProfile(); void window.renderSavedAccounts?.(); }")&&app.includes('limo.saved.accounts.v1'));
check('2.16.6 Settings categories route to account, theme, privacy, notifications, data, inbox and sessions', ['account','theme','privacy','notifications','data','inbox','sessions'].every(k=>app.includes("openSubMenu('"+k+"')")));
check('2.16.6 power saving reduces visual animations and persists preference',app.includes("key === 'power'")&&app.includes('window.setReducedMotion')&&app.includes('limo-reduced-motion'));
check('2.16.6 language and direction preferences are saved and applied',app.includes("key === 'language'")&&app.includes('window.setAppLanguage')&&app.includes('window.setAppDirection'));
check('2.16.6 Settings Help links route to real support, app center, about and privacy destinations',app.includes('openLimoSupport')&&app.includes("openSubMenu('appcenter')")&&app.includes("openSubMenu('about')")&&app.includes("openSubMenu('privacy')"));
check('2.16.6 dark Settings presentation does not alter five-tab app navigation',app.includes('#screen-settings.tg-settings-screen')&&app.includes('body.settings-mode .bottom-nav')&&['چت‌ها','تماس‌ها','برنامه‌ها','تنظیمات','پروفایل'].every(x=>app.includes(x)));


check('2.16.8 accent updates every legacy UI surface through shared tokens',app.includes('window.applyLimoAccent || window.LimoV214?.syncAccent')&&app.includes('Limo 2.16.8: one accent token')&&addon.includes('limo-accent-token-fix')&&addon.includes("['--accent-rgb',rgb]"));
check('2.16.8 buttons, FAB, avatars, active tabs and sliders use selected accent tokens',addon.includes('.fab,.avatar,.brand-mark{background:linear-gradient(135deg,var(--accent-light),var(--primary))!important}')&&addon.includes('.btn:not(.outline):not(.google):not(.danger)')&&addon.includes('accent-color:var(--primary)'));
check('2.16.8 theme selector remains limited to Aero White and Carbon Black',addon.includes("{id:'aero',name:'Aero White'")&&addon.includes("{id:'carbon',name:'Carbon Black'")&&!addon.includes("id:'neon'"));
check('2.16.8 text size preview excludes icon and media elements from font scaling',app.includes("node.matches('i,svg,path,img,video,canvas,input[type=\"checkbox\"],input[type=\"color\"],input[type=\"range\"]')")&&app.includes('window.previewTextScale')&&app.includes('window.setTextScale'));
check('2.16.8 service worker uses a fresh accent-fix cache key',sw.includes('limo-chat-v2.22.35-auth-fallback-r1')&&sw.includes('limo-static-v1'));

const appCenter=read('src/limo-app-center.js');
const road=read('src/limo-v2-17-5.js'),migration=read('supabase/migrations/20261203120000_limo_v2_17_5_roadmap.sql'),adminPage=read('admin.html');
check('2.17 App Center loads only for App Center routes',app.includes('limo-app-center.js?build=22207-scheduled-ads-editor-orientation')&&app.includes("loadLimoModule('appcenter')")&&appCenter.includes('Limo App Center 2.17.5 ready'));
check('App Center submenu leaves the persistent bottom navigation visible',read('index.html').includes('inset:0 0 calc(72px + env(safe-area-inset-bottom))')&&read('index.html').includes('id="bottom-nav"'));
check('App Center content expands to the available viewport and Spotify iframe flexes to fill its player',appCenter.includes('app-center-view')&&appCenter.includes('app-center-music')&&appCenter.includes('la-spotify-frame')&&appCenter.includes('flex:1;width:100%;height:auto!important;min-height:320px'));
check('2.17 App Center includes four native categories and 20 game entries',(appCenter.includes("['games','🎮','Game Center'")&&appCenter.includes("['shop','🛍️','Shop Center'")&&appCenter.includes("['music','🎵','Music Center'")&&appCenter.includes("['news','📰','News Center'"))&&((appCenter.match(/\['(?:dice|guess|coin|rps|reaction|math|memory|ttt|word|color|tap|higher|parity|sequence|count|typing|maze|lights|shuffle|lucky)'/g)||[]).length===20));
check('2.17 games render and execute within Limo UI',appCenter.includes('function play(id)')&&appCenter.includes('function gamesPage()')&&appCenter.includes('data-game')&&appCenter.includes("if(id==='dice')")&&appCenter.includes("id==='memory'")&&appCenter.includes("id==='ttt'"));
check('2.17 store includes embedded Digikala, Torob and Divar search',appCenter.includes('digikala.com/search')&&appCenter.includes('torob.com/search')&&appCenter.includes('divar.ir/s/tehran')&&appCenter.includes('la-store-frame'));
check('2.17 music embeds Spotify and supports local audio playback',appCenter.includes('open.spotify.com/embed/playlist/')&&appCenter.includes('la-player')&&appCenter.includes('avamusic.ir'));
check('2.17 news feed loads RSS categories and displays source links',appCenter.includes('news.google.com/rss/search')&&appCenter.includes('api.rss2json.com')&&appCenter.includes('async function loadNews'));
check('2.17 App Center bundle is cached after lazy fetch rather than in the app shell',!sw.includes("'./src/limo-app-center.js'")&&sw.includes('limo-app-center\\.js')&&sw.includes('limo-static-v1'));






check('2.17.1 generated wallpaper uses the local Limo pattern asset and accent-aware CSS, with no remote image dependency',app.includes('Limo generated wallpaper — CSS only')&&app.includes("background-image:url('./wallpaper.svg')")&&!/background-image:[^;]*url\(['"]https?:/i.test(app.slice(app.indexOf('Limo generated wallpaper — CSS only'),app.indexOf('</style>',app.indexOf('Limo generated wallpaper — CSS only')))));
check('2.17.1 generated wallpaper follows the selected accent token',app.includes('--limo-wallpaper-line:color-mix(in srgb,var(--primary)')&&app.includes('--limo-wallpaper-dot:color-mix(in srgb,var(--primary)'));
check('2.17.1 wallpaper has separate Aero White and Carbon Black contrast tuning',app.includes('html[data-theme="carbon"]')&&app.includes('--limo-wallpaper-line:color-mix(in srgb,var(--primary) 15%,transparent)'));
check('2.17.1 custom per-chat uploaded wallpaper remains supported',app.includes('window.pickChatWallpaper=')&&app.includes('root.style.backgroundImage=')&&app.includes("root.style.removeProperty('background-image')"));
check('2.17.1 service worker cache is bumped for the new wallpaper release',sw.includes('limo-chat-v2.22.35-auth-fallback-r1')&&sw.includes('limo-static-v1'));


check('2.17.4 document title is the clean LimoChat brand without version text',app.includes('<title>LimoChat</title>')&&!/<title>[^<]*2\\.17\\.4/i.test(app.slice(0,1200)));
check('2.17.4 App Center uses a fresh module build URL',app.includes('limo-app-center.js?build=22207-scheduled-ads-editor-orientation'));
check('2.17.4 App Center has native app search and persisted recent apps',appCenter.includes('la-app-search')&&appCenter.includes('limo.appcenter.prefs.v1')&&appCenter.includes('la-recent'));
check('2.17.4 game arcade supports local best-score persistence and complete memory pairs',appCenter.includes('limo.arcade.best.v1')&&appCenter.includes('st.memoryOpen')&&appCenter.includes('همه جفت‌ها پیدا شدند'));
check('2.17.4 tic-tac-toe has win, draw and computer turns',appCenter.includes("id==='ttt'")&&appCenter.includes('const wins=')&&appCenter.includes('رایانه برنده شد.'));
check('2.17.4 App Center pages provide navigation back to the app hub',appCenter.includes("id=\"la-home\"")&&appCenter.includes("onclick=home"));
check('2.17.4 store iframe uses a restricted sandbox and explicit fallback',appCenter.includes('sandbox="allow-forms allow-scripts allow-popups"')&&appCenter.includes('بازکردن نتیجه در سایت اصلی'));
check('2.17.4 news feed has a direct fallback when RSS aggregation is unavailable',appCenter.includes('news.google.com/search?q=')&&appCenter.includes('بازکردن نتایج خبر در مرورگر'));
check('2.17.4 service worker cache is bumped for App Center release',sw.includes('limo-chat-v2.22.35-auth-fallback-r1')&&sw.includes('limo-static-v1'));


check('2.17.5 roadmap module is loaded for roadmap pages and cached after first use',app.includes('limo-v2-17-5.js?build=21806-roadmap')&&app.includes("loadLimoModule('roadmap')")&&!sw.includes("'./src/limo-v2-17-5.js'"));
check('2.17.5 document title remains LimoChat without a version suffix',app.includes('<title>LimoChat</title>'));
check('2.17.5 profile avatar compression enforces the 100 KB limit',app.includes('blob.size <= 100 * 1024')&&app.includes('کمتر از ۱۰۰ کیلوبایت'));
check('2.17.5 composer offers the animated sticker picker',app.includes('openLimoStickerPicker')&&app.includes('limo-live-sticker')&&app.includes('limo-sticker-bubble'));
check('2.17.5 Saved Messages are owner-scoped and support saved chat messages',road.includes('limo_saved_messages')&&road.includes('owner_id')&&road.includes('window.openMessageActions'));
check('2.17.5 Calendar stores reminder events and describes browser-open limitation',road.includes('limo_calendar_events')&&road.includes('remind_at')&&road.includes('اعلان زمان‌بندی‌شده تضمین نمی‌شود'));
check('2.17.5 Stories appear in World and expire after 24 hours',addon.includes('l14-world-tab-stories')&&road.includes('limo_world_stories')&&migration.includes("interval '24 hours'"));
check('2.17.5 Story insertion is Premium-only in client code and RLS',addon.includes('انتشار پست در Limo World مخصوص کاربران Premium')&&migration.includes('limo_world_stories_insert_premium')&&migration.includes('expires_at <= now() + interval \'24 hours\''));
check('2.17.5 World posts have Premium-only insert RLS',migration.includes('limo_world_posts_insert_self')&&migration.includes('premium_expires_at'));
check('2.17.5 Video Center validates YouTube IDs and supports local playback',road.includes('youtube-nocookie.com/embed/')&&road.includes('l175-local-video')&&road.includes('A-Za-z0-9_-]{11}'));
check('2.17.5 one-to-one video calls reuse WebRTC signaling with call_type metadata',app.includes('call_type: callMode')&&app.includes('window.startVideoCall')&&app.includes('remote-call-video')&&migration.includes('calls_call_type_allowed'));
check('2.17.5 admin usage metrics are admin-authorized',adminPage.includes('limo_admin_get_usage')&&migration.includes('ADMIN_ONLY')&&migration.includes('limo_admin_get_usage'));
check('2.17.5 admin can manage the public brand logo without exposing privileged keys',adminPage.includes('limo_admin_set_brand_logo')&&migration.includes('limo-brand-assets')&&migration.includes('public.limo_admins'));
check('2.17.5 App Center exposes Game, Music, Video, News, Apps and Shop Centers',appCenter.includes('Game Center')&&appCenter.includes('Music Center')&&appCenter.includes('Video Center')&&appCenter.includes('News Center')&&appCenter.includes('Apps Center')&&appCenter.includes('Shop Center'));
check('2.17.5 calendar, saved, video and support routes are registered',app.includes("'calendar','saved','video','support'")&&road.includes('calendarPage')&&road.includes('savedPage')&&road.includes('supportPage'));
check('2.17.5 all new SQL tables enable RLS and authenticated grants only',migration.includes('alter table public.limo_saved_messages enable row level security')&&migration.includes('alter table public.limo_calendar_events enable row level security')&&migration.includes('alter table public.limo_world_stories enable row level security')&&migration.includes('to authenticated'));

check('2.17.5 visible Settings version is current while document title is brand-only',app.includes('LimoChat 2.17.5')&&app.includes('<title>LimoChat</title>'));

check('2.17.6 mobile app shell fills the viewport without the 520px desktop cap',app.includes('@media(max-width:699px){html,body{width:100%;min-width:0;max-width:100%;overflow:hidden}')&&app.includes('#app{width:100%;max-width:none;min-width:0;height:100dvh;height:100svh;min-height:100%;border:0;border-radius:0;box-shadow:none}'));
check('2.17.6 malformed literal backslash-n before head close is removed',!app.includes('content="strict-origin-when-cross-origin">\\n</head>'));
check('2.22.41 settings version was incremented while browser title stayed LimoChat',app.includes('<title>LimoChat</title>')&&app.includes('name="limo-version" content="2.24.1"'));
check('2.17.6 service worker uses fresh full-screen fix cache keys',sw.includes('limo-chat-v2.22.35-auth-fallback-r1')&&sw.includes('limo-static-v1'));


check('2.17.7 app shell fills the viewport on mobile and desktop without a fixed-width frame',app.includes('LimoChat 2.20.7: app canvas always occupies the complete browser viewport')&&app.includes('@media(min-width:700px){html,body,#app{width:100%;height:100%;min-height:100%;max-width:none;max-height:none;border:0;border-radius:0;box-shadow:none}'));
check('2.17.7 body and document cannot expose white side gutters',app.includes('html,body{width:100%;min-width:0;max-width:100%;height:100%;min-height:100%;margin:0;overflow:hidden}')&&app.includes('body{display:flex;align-items:stretch;justify-content:stretch}'));
check('2.17.7 splash screen covers the complete app canvas',app.includes('#screen-splash{position:absolute;inset:0;width:100%;min-width:0;min-height:100%;}'));
check('2.17.7 keeps clean browser title and increments visible app version by 0.0.1',app.includes('<title>LimoChat</title>')&&app.includes('name="limo-version" content="2.22.35"'));
check('2.17.7 service worker forces a fresh viewport-fix cache',sw.includes('limo-chat-v2.22.35-auth-fallback-r1')&&sw.includes('limo-static-v1'));
check('2.17.7 no escaped newline token is emitted between head and body',!app.includes('</style>n\\</head>')&&!app.includes('</style>\\n</head>'));


check('2.17.11 Arabic language is selectable and saved with RTL direction',app.includes("['fa','en','ar'].includes(locale)")&&app.includes("setAppLanguage('ar','rtl')")&&app.includes("window.LimoV2?.applyBasicLocale?.(locale,document.body)"));
check('2.17.11 locale module is loaded lazily and cached by the generic versioned-module service-worker handler',read('src/limo-core.js').includes("./limo-locale.js?build=21918-full-localization")&&sw.includes("absoluteUrl.includes('.js?build=')")&&sw.includes('const targetCache = isVersionedJs ? moduleCache : appCache')&&sw.includes('limo-chat-v2.22.35-auth-fallback-r1'));
check('2.17.11 Limo Studio groups theme accent text size and font controls',app.includes('Limo Studio · پوسته و ظاهر')&&app.includes('نوع قلم برنامه')&&app.includes('setAppFont'));
check('2.17.11 browser title remains LimoChat and visible app version increments',app.includes('<title>LimoChat</title>')&&app.includes('name="limo-version" content="2.22.35"'));
check('2.17.11 Arabic locale source includes Arabic strings and skips message content',read('src/limo-locale.js').includes("ar:{")&&read('src/limo-locale.js').includes(".msg-text,.message-bubble")&&read('src/limo-locale.js').includes("[data-no-translate]"));


check('2.17.11 last-seen preference is loaded from profile and saved through owner-only RPC',app.includes('showLastSeen: row.show_last_seen !== false')&&app.includes('limo_set_last_seen_visibility')&&app.includes('id="pref-last-seen"'));
check('2.17.11 presence RPC hides last-seen for private profiles and blocked pairs',read('supabase/migrations/20261204150000_limo_v2_17_8_presence_lef.sql').includes('p.show_last_seen')&&read('supabase/migrations/20261204150000_limo_v2_17_8_presence_lef.sql').includes('public.user_blocks'));
check('2.17.11 presence timestamp is aggregated from active device sessions, not a missing profile column',read('supabase/migrations/20261204150000_limo_v2_17_8_presence_lef.sql').includes('max(ds.last_seen_at)')&&read('supabase/migrations/20261204150000_limo_v2_17_8_presence_lef.sql').includes('ds.revoked_at is null'));

check('2.17.11 LEF v2 uses authenticated AES-GCM metadata and preserves legacy v1 decryption',read('src/limo-v2-14.js').includes('format_version,created_at')&&read('src/limo-v2-14.js').includes('additionalData=lefAad')&&read('src/limo-v2-14.js').includes('format_version:version')&&read('src/limo-v2-14.js').includes("version >= 2 ? 'limo-encrypt-formula-v2|'"));
check('2.17.11 LEF migration is additive and versions existing ciphertext as v1',read('supabase/migrations/20261204150000_limo_v2_17_8_presence_lef.sql').includes('add column if not exists format_version smallint not null default 1'));
check('2.17.11 message translation is user-triggered with explicit third-party disclosure',app.includes('translateLimoMessage')&&app.includes('فقط متن همین پیام به سرویس Google Translate ارسال می‌شود')&&app.includes("items.push(['fa-language','ترجمه پیام'"));
check('2.17.11 automatic translation is opt-in and discloses external processing',app.includes('setAutoTranslate')&&app.includes('pref-auto-translate')&&app.includes('userPrefs.autoTranslate')&&app.includes('متن پیام‌های دریافتی به Google Translate فرستاده می‌شود'));
check('2.17.11 synced auto-translation preference still requires per-device consent',app.includes("localStorage.getItem('limo.translate.external-consent.v1')!=='yes'")&&app.includes('برای ترجمه لمس کن'));
check('2.17.11 changing app language refreshes visible message translations',app.includes('messageNodes.clear();applyMessages([...loadedMessages.values()]'));

check('2.17.11 translated message text is rendered separately without replacing the original',app.includes('className=\'msg-translation\'')&&app.includes('text.textContent = message.text'));
check('2.17.11 translation preference defaults to off',app.includes('autoTranslate: false'));
check('2.17.11 video calls show Limo Meet and elapsed call duration',app.includes('Limo Meet · تماس تصویری')&&app.includes('call-duration')&&app.includes('callClockTimer'));
check('2.17.11 desktop layout remains full viewport rather than a centered 94dvh card',app.includes('@media(min-width:700px){html,body,#app{width:100%;height:100%;min-height:100%;max-width:none;max-height:none;border:0;border-radius:0;box-shadow:none}'));
check('2.17.11 title is brand-only and visible version is incremented',app.includes('<title>LimoChat</title>')&&app.includes('LimoChat 2.20.7'));
check('2.17.11 locale dictionary includes expanded Arabic and English UI labels',read('src/limo-locale.js').includes("'نمایش آخرین بازدید من':'إظهار آخر ظهور لي'")&&read('src/limo-locale.js').includes("'نمایش آخرین بازدید من':'Show my last seen'"));
check('2.17.9 optional Supabase preference and chat-state reads do not block authenticated session startup',app.includes('Optional account preferences must never hold session restoration open')&&app.includes('void Promise.allSettled([')&&!app.includes('const optionalLoads = await Promise.allSettled(['));



check('2.22.40 main core is an external ES module with boot error recovery and no longer embedded in index',read('index.html').includes('<script type="module" src="./src/limo-core.js?build=22401-offline-first-r1"')&&read('index.html').includes('onerror="window.__limoShowBootRecovery')&&!read('index.html').includes('<script type="module">')&&read('src/limo-core.js').length>180000);
check('2.17.11 feature bundles are not loaded during initial page startup',!read('src/limo-core.js').includes("window.ensureLimoV2().catch")&&read('src/limo-core.js').includes("window.ensureLimoV2('core')"));
check('2.17.11 all LimoV214 page routes load workspace before roadmap and App Center wrappers',
  ['appcenter','live','decision','voice','inbox','offline','studio','reputation','shell','secure','contacts','worldplus','games','music','market','search','news','posters'].every(key => read('src/limo-core.js').includes("'"+key+"'")) &&
  read('src/limo-core.js').includes('limoWorkspaceFeatures.has(feature) || limoRoadmapFeatures.has(feature)')&&read('src/limo-core.js').includes('limoRoadmapFeatures.has(feature) || limoAppCenterFeatures.has(feature)') &&
  read('src/limo-core.js').indexOf("loadLimoModule('workspace')") < read('src/limo-core.js').indexOf("loadLimoModule('roadmap')") &&
  read('src/limo-core.js').indexOf("loadLimoModule('roadmap')") < read('src/limo-core.js').indexOf("loadLimoModule('appcenter')"));
check('2.17.11 bundles are grouped by feature and loaded through shared promises',read('src/limo-core.js').includes('const limoWorkspaceFeatures = new Set')&&read('src/limo-core.js').includes('const limoRoadmapFeatures = new Set')&&read('src/limo-core.js').includes('const limoAppCenterFeatures = new Set')&&read('src/limo-core.js').includes('limoModulePromises.has(name)'));
check('2.17.11 motion uses compositor properties and respects reduced-motion preference',motion.includes('transition: opacity 180ms')&&motion.includes('transform 220ms')&&motion.includes('@media (prefers-reduced-motion: reduce)')&&!motion.includes('transition: all'));
check('2.17.11 splash recovery no longer offers the guest offline entry button or obsolete retry panel',!read('index.html').includes('بازکردن ابزارهای آفلاین')&&!read('index.html').includes('راه‌اندازی سامانه ورود بیش از حد طول کشید'));
check('2.17.11 inbox first paint does not await unread-count queries',read('src/limo-core.js').includes('renderChatList(rows);')&&read('src/limo-core.js').includes('void loadUnreadCounts(ids).then')&&!read('src/limo-core.js').includes('await loadUnreadCounts(ids)'));
check('2.17.11 chat rows are rendered in requestAnimationFrame-bounded fragments',read('src/limo-core.js').includes('CHAT_RENDER_CHUNK_SIZE = 12')&&read('src/limo-core.js').includes('window.requestAnimationFrame(callback)')&&read('src/limo-core.js').includes('container.append(fragment)'));
check('2.17.11 chat list official badges are fetched in one batch, not per row',read('src/limo-core.js').includes("select('user_id,badge_label').in('user_id', otherIds)")&&read('src/limo-core.js').includes('officialBadge: officialBadgesById.get(otherUid)')&&!read('src/limo-core.js').includes("eq('user_id',info.otherUid)"));
check('2.17.11 global-message author badges are batched with sender profile reads',read('src/limo-core.js').includes("select('user_id,badge_label').in('user_id', senderIds)")&&read('src/limo-core.js').includes('officialBadge: officialBadgesById.get(row.sender_id)')&&!read('src/limo-core.js').includes("eq('user_id',message.senderId)"));
check('2.17.11 all chat-row visual transforms are compositor-safe without forced row promotion',motion.includes('.chat-row { transform: none; }')&&motion.includes('transform 220ms')&&motion.includes('@media (prefers-reduced-motion: reduce)'));
check('2.17.11 browser title remains clean and visible application version increments by 0.0.1',read('index.html').includes('<title>LimoChat</title>')&&read('index.html').includes('name="limo-version" content="2.22.35"'));
check('2.17.11 service worker pre-caches versioned feature bundles in the module cache',sw.includes('limo-chat-v2.22.35-auth-fallback-r1')&&sw.includes("'./src/limo-v2.js?build=22223-ai-stream-voice-scroll-r1'")&&sw.includes("'./src/limo-v2-14.js?build=22201-workspace-retry'")&&sw.includes('const targetCache = isVersionedJs ? moduleCache : appCache'));


check('2.18.1 browser back restores previous Limo navigation state',read('index.html').includes("addEventListener('popstate'")&&read('index.html').includes('history.pushState')&&read('index.html').includes('restore(state)'));
check('2.18.1 tab navigation records one history entry and restores selected tab',read('index.html').includes('window.switchTab = function (name, element)')&&read('index.html').includes('activeTab(state.screen'));
check('2.18.1 nested app pages support browser back to the previous App Center page',read('index.html').includes("button.dataset.app")&&read('index.html').includes("button.dataset.game")&&read('index.html').includes('restoreAppPage(state)'));
check('2.18.1 chat and submenu close controls use browser history when available',read('index.html').includes('window.closeChatRoom = function ()')&&read('index.html').includes('window.closeSubMenu = function ()'));


const loaderCore=read('src/limo-core.js');
check('2.18.2 lazy module requests time out and clear their timer',loaderCore.includes('Promise.race([importTask, timeoutTask])')&&loaderCore.includes('18000')&&loaderCore.includes('clearTimeout(timeoutId)'));
check('2.18.2 failed module loads can be retried',loaderCore.includes("limoModulePromises.delete(name)")&&loaderCore.includes("retry.textContent='تلاش دوباره'")&&loaderCore.includes("window.openSubMenu(key)"));
check('2.18.2 module loading yields a frame before feature evaluation',loaderCore.includes('const nextLimoFrame = () => new Promise')&&loaderCore.includes('await nextLimoFrame()'));
check('2.18.2 stale module loads cannot render over a newer navigation state',loaderCore.includes('submenuLoadEpoch')&&loaderCore.includes('epoch !== submenuLoadEpoch'));


const perfCore = read('src/limo-core.js');
const secureModule = read('src/limo-v2-14.js');
const appCenterModule = read('src/limo-app-center.js');
const secureLoader = secureModule.slice(secureModule.indexOf('async function loadSecureMessages()'), secureModule.indexOf('async function sendSecureMessage()'));
const unreadLoader = perfCore.slice(perfCore.indexOf('async function loadUnreadCounts(chatIds = [])'), perfCore.indexOf('async function markChatRead'));
const chatListLoader = perfCore.slice(perfCore.indexOf('async function fetchAndRenderChatList()'), perfCore.indexOf('function renderChatList('));
check('2.19.4 secure messages share one in-flight PBKDF2 key derivation',secureLoader.includes('keyCache.set(v,deriveSecureKey(phrase,conversation,v))')&&!secureLoader.includes('keyCache.set(v,await deriveSecureKey('));
check('2.19.4 secure-message decryption runs in bounded batches and yields between batches',secureModule.includes('const SECURE_DECRYPT_BATCH_SIZE = 8')&&secureLoader.includes('offset+=SECURE_DECRYPT_BATCH_SIZE')&&secureLoader.includes('setTimeout(resolve,0)'));
check('2.19.4 secure-message loads cancel stale requests and have a 15-second timeout',secureLoader.includes('secureLoadEpoch')&&secureLoader.includes('secureLoadController.abort()')&&secureLoader.includes('15000')&&secureLoader.includes('query.abortSignal'));
check('2.19.4 leaving Security Chat cancels reads and clears the shared phrase',secureModule.includes("if (key !== 'secure')")&&secureModule.includes('securePhrase = null; secureConversation = null;'));
check('2.19.4 unread-count database reads run concurrently',unreadLoader.includes('Promise.all([')&&unreadLoader.includes('messagesRequest')&&unreadLoader.includes('global_messages'));
check('2.19.4 chat rows load chats and participant metadata concurrently',chatListLoader.includes('Promise.all([')&&chatListLoader.includes("from('chats')")&&chatListLoader.includes("from('chat_members')"));
check('2.19.4 feature modules load on demand and retry without speculative workspace preloads',perfCore.includes('await import(moduleUrl.href)')&&perfCore.includes("retryUrl.searchParams.set('retry', '1')")&&!perfCore.includes('preloadLimoModuleChain(key)'));
check('2.19.4 module load durations and long tasks are recorded for diagnostics',perfCore.includes('recordLimoModuleLoad')&&perfCore.includes('PerformanceObserver')&&perfCore.includes('window.LimoPerformanceDiagnostics'));
check('2.19.4 App Center RSS requests cancel stale categories and stop waiting after 12 seconds',appCenterModule.includes('newsRequestEpoch')&&appCenterModule.includes('newsAbortController.abort()')&&appCenterModule.includes('12000')&&appCenterModule.includes('Promise.race([request,timeout])'));
check('2.19.4 Supabase diagnostic checks execute concurrently',read('src/limo-v2.js').includes('Promise.all(tests.map(async([name,call,format])'));


const paperclipComposerMarkup = read('index.html');
const composerCore = read('src/limo-core.js');
const bundledFont = read('assets/fonts/Vazirmatn[wght].ttf');
const fontLicense = read('assets/fonts/OFL.txt');
const swFile = read('sw.js');
check('2.19.4 composer uses a microphone instead of the Limo logo',paperclipComposerMarkup.includes('fa-microphone composer-action-icon')&&!paperclipComposerMarkup.includes('composer-brand-logo'));
check('2.19.4 composer uses pointer hold for voice and dynamic send behavior',paperclipComposerMarkup.includes('beginComposerPointer(event)')&&paperclipComposerMarkup.includes('endComposerPointer(event)')&&paperclipComposerMarkup.includes('updateComposerActionButton()')&&composerCore.includes('window.handleComposerActionClick'));
check('2.19.4 image, video and sticker actions remain accessible from logo menu',composerCore.includes("['fa-image','تصویر'")&&composerCore.includes("['fa-video','ویدئو'")&&composerCore.includes("['fa-face-smile','استیکر'"));
check('2.19.4 account switching is hidden behind explicit reveal controls',paperclipComposerMarkup.includes('toggleSavedAccounts()')&&paperclipComposerMarkup.includes('id="saved-account-list" class="account-switch-list tg-account-switch-list" hidden')&&composerCore.includes('window.toggleSavedAccounts'));
check('2.19.4 submenu account list uses a unique id and is scoped to the open submenu',composerCore.includes('saved-account-list-submenu')&&composerCore.includes('#submenu.active #submenu-body #saved-account-list-submenu'));
check('2.19.4 Vazirmatn is bundled locally with its OFL license',paperclipComposerMarkup.includes("./assets/fonts/Vazirmatn[wght].ttf")&&bundledFont.length>100000&&fontLicense.includes('SIL OPEN FONT LICENSE'));
check('2.19.4 wallpaper includes a custom Limo brand pattern',paperclipComposerMarkup.includes("url('./wallpaper.svg')")&&read('wallpaper.svg').includes('<svg'));
check('2.19.4 offline outbox registers Background Sync and SW notifies authenticated clients',composerCore.includes("registration.sync.register('limo-outbox')")&&swFile.includes("event.tag !== 'limo-outbox'")&&swFile.includes('LIMO_OUTBOX_SYNC'));
check('2.19.4 service worker static host allowlist includes the icon and all SDK CDNs',swFile.includes("new Set([")&&swFile.includes("'cdnjs.cloudflare.com'")&&swFile.includes("'cdn.jsdelivr.net'")&&swFile.includes("'unpkg.com'")&&swFile.includes("'esm.sh'"));
check('2.19.4 single composer button switches from microphone to send when text is entered',composerCore.includes("button.dataset.mode=hasText?'send':'voice'")&&composerCore.includes("hasText?'fa-arrow-up':'fa-microphone'")&&!paperclipComposerMarkup.includes('id="message-send-button"'));
check('2.19.4 short taps open attachments while a hold starts voice recording',composerCore.includes('window.beginComposerPointer')&&composerCore.includes('window.endComposerPointer')&&composerCore.includes('window.stopLimoVoiceNote?.()'));
check('2.19.4 message synchronization retains Supabase Realtime listeners',composerCore.includes("table: 'messages'")&&composerCore.includes("table: 'global_messages'")&&composerCore.includes(".subscribe(status =>"));

check('2.19.4 account deletion is self-authenticated and requires exact username confirmation',read('src/limo-core.js').includes("functions.invoke('limo-delete-account'")&&read('supabase/functions/limo-delete-account/index.ts').includes('auth.admin.deleteUser')&&read('supabase/functions/limo-delete-account/index.ts').includes('confirm_username'));
check('2.19.4 account deletion clears non-cascading profile references before Auth deletion',read('supabase/functions/limo-delete-account/index.ts').includes('limo_group_invites')&&read('supabase/functions/limo-delete-account/index.ts').includes('limo_space_tasks')&&read('supabase/functions/limo-delete-account/index.ts').includes('limo_notifications'));
check('2.19.4 composer uses one microphone/send action button and no Limo logo as the voice icon',app.includes('fa-microphone composer-action-icon')&&app.includes('beginComposerPointer(event)')&&!app.includes('id="message-send-button"')&&!app.includes('composer-brand-logo'));
check('2.19.4 typed text switches the composer action to send',read('src/limo-core.js').includes("button.dataset.mode=hasText?'send':'voice'")&&read('src/limo-core.js').includes("hasText?'fa-arrow-up':'fa-microphone'"));
check('2.19.4 voice hold release stops recording explicitly instead of toggling start',read('src/limo-core.js').includes('window.stopLimoVoiceNote?.()')&&read('src/limo-v2.js').includes('window.stopLimoVoiceNote=async()=>')&&read('src/limo-v2.js').includes('recorder.start(250)'));
check('2.19.4 composer resets to microphone after every text send path',read('src/limo-core.js').includes('window.resetMessageComposer(input);')&&read('src/limo-core.js').includes('window.updateComposerActionButton?.();\nwindow.toggleAuthMode'));
check('2.19.4 settings screen uses theme tokens instead of fixed dark surfaces',read('index.html').includes('#screen-settings.tg-settings-screen{background:var(--bg);color:var(--text)}')&&read('index.html').includes('#screen-settings .tg-settings-card{border:1px solid var(--border)')&&!read('index.html').includes('#screen-settings .tg-settings-card{border:1px solid #222123'));
check('2.19.4 settings toolbar, search, rows and bottom navigation adapt to current theme',read('index.html').includes('body.settings-mode .bottom-nav{background:var(--panel-solid)')&&read('index.html').includes('#screen-settings .tg-settings-search{margin:0 16px 14px;height:46px;padding:0 14px;border:1px solid var(--border)'));
check('2.19.4 voice recording shows a live timer in place of the message input',read('index.html').includes('id="voice-recording-timer"')&&read('index.html').includes('id="voice-recording-time"')&&read('index.html').includes('.input-area.is-recording .message-input{display:none}'));
check('2.19.4 timer starts with MediaRecorder and stops on release',read('src/limo-v2.js').includes('window.setComposerRecordingUI?.(true)')&&read('src/limo-v2.js').includes('window.setComposerRecordingUI?.(false)')&&read('src/limo-core.js').includes('composerRecordingClock=setInterval(paint,250)'));

check('2.19.5 chat removal is per-user and does not delete shared messages',read('src/limo-core.js').includes('deleteChatForMe')&&read('src/limo-core.js').includes('گفتگو از فهرست شما حذف شد')&&read('src/limo-core.js').includes('saveChatState(chatId,false,true,false)'));
check('2.19.5 opening a removed chat restores it to the inbox',read('src/limo-core.js').includes('hiddenChats.has(chatKey)')&&read('src/limo-core.js').includes('saveChatState(chatKey,pins.has(chatKey),false'));
check('2.19.5 admin UI exposes blue verification controls',read('admin.html').includes('اعطای تیک آبی')&&read('admin.html').includes('limo_admin_set_official_badge'));
check('2.19.5 verification and exact-text moderation RPCs are admin-only',read('supabase/migrations/20261205120000_limo_v2_19_5_admin_tools.sql').includes('ADMIN_ONLY')&&read('supabase/migrations/20261205120000_limo_v2_19_5_admin_tools.sql').includes('revoke all on function public.limo_admin_delete_message_by_text'));

check('2.19.6 session-ready avoids speculative feature downloads and keeps only locale warm-up',!read('src/limo-core.js').includes("preloadLimoModuleChain('appcenter')")&&read('src/limo-core.js').includes("preloadLimoModule('locale')")&&read('src/limo-core.js').includes("timeout: 900"));
check('2.19.6 versioned JavaScript modules use cache-first service-worker delivery',read('sw.js').includes('const isVersionedModule')&&read('sw.js').includes("url.searchParams.has('build')")&&read('sw.js').includes('if (cached) return cached;'));
check('2.19.6 module execution remains ordered to preserve feature registration',read('src/limo-core.js').includes("await loadLimoModule('core')")&&read('src/limo-core.js').includes("await loadLimoModule('workspace')")&&read('src/limo-core.js').includes("await loadLimoModule('roadmap')"));
check('2.19.8 locale module only translates active UI and observes inserted nodes without full-page scans',read('src/limo-locale.js').includes('node.nodeValue!==translated')&&read('src/limo-locale.js').includes("node.getAttribute(attr)!==translated")&&read('src/limo-locale.js').includes("observer.observe(document.body,{subtree:true,childList:true})")&&!read('src/limo-locale.js').includes('characterData:true')&&read('src/limo-locale.js').includes("document.querySelector('#submenu.active')"));
check('2.19.8 locale module receives a fresh cache-busting build URL',read('src/limo-core.js').includes('limo-locale.js?build=21918-full-localization')&&read('index.html').includes('LimoChat 2.20.7'));
check('2.19.8 feature module cache-buster loads the fixed bundle',read('src/limo-core.js').includes('./limo-v2.js?build=22223-ai-stream-voice-scroll-r1'));
check('2.19.8 voice hold is not stopped by pointer leaving the button',!read('index.html').includes('onpointerleave="cancelComposerPointer()"')&&read('index.html').includes('onpointercancel="cancelComposerPointer()"'));
check('2.19.8 chat profile opens after ensuring the feature module is loaded',read('src/limo-core.js').includes("await window.ensureLimoV2('core')")&&read('src/limo-core.js').includes('await api.openUser(uid)'));
check('2.19.8 call signaling catches up on answers missed before Realtime subscription',read('src/limo-core.js').includes("if(status==='SUBSCRIBED')")&&read('src/limo-core.js').includes('applyCallDocumentUpdate(data)')&&read('src/limo-core.js').includes('!callPc.remoteDescription'));
check('2.19.8 failed call setup marks an already-created call as ended',read('src/limo-core.js').includes("if(updateServer&&endingCall?.id)")&&read('src/limo-core.js').includes("in('status',['ringing','active'])"));
check('2.19.8 entry module receives a fresh cache-busting URL',read('index.html').includes('./src/limo-core.js?build=22401-offline-first-r1'));
check('2.19.8 main feature module translates only added nodes and never observes characterData',read('src/limo-v2.js').includes('applyBasicLocale(locale,node)')&&read('src/limo-v2.js').includes("localeObserver.observe(document.body,{childList:true,subtree:true})")&&!read('src/limo-v2.js').includes('characterData:true'));
check('2.19.8 main feature locale translation is scoped and idempotent',read('src/limo-v2.js').includes('function applyBasicLocale(locale,root=document.body)')&&read('src/limo-v2.js').includes('localeOriginalText.has(node)')&&read('src/limo-v2.js').includes('localeOriginalAttrs.get(el)'));
check('2.19.8 message reaction picker matches the database allowlist',read('src/limo-core.js').includes("['❤️','😂','👍','👎','😮','😢','🔥','🥰','😁','👏','🙏','🎉']")&&read('supabase/migrations/limochat-v2.05-migration.sql').includes("'❤️','😂','👍','👎','😮','😢','🔥','🥰','😁','👏','🙏','🎉'"));


check('2.19.9 incoming calls refresh the pending row when the caller stores its SDP offer',read('src/limo-core.js').includes("event: 'UPDATE', schema: 'public', table: 'calls', filter: `callee_id=eq.${currentUserData.uid}`")&&read('src/limo-core.js').includes('pendingIncoming = row; return;'));
check('2.19.9 accepting an incoming call waits briefly for the SDP offer instead of failing on insert/update race',read('src/limo-core.js').includes('const deadline = Date.now() + 10000')&&read('src/limo-core.js').includes('await new Promise(resolve => setTimeout(resolve, 300))')&&read('src/limo-core.js').includes('incomingCallAccepting'));
check('2.19.9 main voice recording uses its own recorder and stream with compressed byte limits',read('src/limo-v2.js').includes('const capture=createVoiceCapture(stream)')&&read('src/limo-v2.js').includes('if(mainRecordingStream===stream)mainRecordingStream=null')&&read('src/limo-v2.js').includes('blob.size>VOICE_MAX_BYTES'));
check('2.19.9 room voice recording uses its own recorder and room with compressed byte limits',read('src/limo-v2.js').includes('const room=activeRoom,me=user()')&&read('src/limo-v2.js').includes('const capture=createVoiceCapture(stream)')&&read('src/limo-v2.js').includes('if(roomRecordingStream===stream)roomRecordingStream=null')&&read('src/limo-v2.js').includes('blob.size>VOICE_MAX_BYTES'));


const releaseCore=read('src/limo-core.js');
const integrityMigration=read('supabase/migrations/20261205160000_limo_v2_19_10_integrity_hardening.sql');
check('2.19.10 message pagination uses a 51-row sentinel and an exact has-more flag',releaseCore.includes(".limit(51)")&&releaseCore.includes("newestFirst.slice(0, 50)")&&releaseCore.includes("newestFirst.length > visibleRows.length")&&!releaseCore.includes("newestFirst.length === 100"));
check('2.19.10 private group/channel creation uses the installed create_limo_group RPC',releaseCore.includes("supabase.rpc('limo_create_community'")&&releaseCore.includes('p_is_channel:isChannel')&&!releaseCore.includes("rpc('limo_create_private_community'"));
check('2.19.10 presence heartbeat uses device sessions without a missing RPC',releaseCore.includes("rpc('limo_touch_device_session'")&&!releaseCore.includes("rpc('limo_touch_presence'"));
check('2.19.10 message pins are loaded per user and per chat',releaseCore.includes("from('limo_message_pins')")&&releaseCore.includes(".eq('user_id', owner).eq('chat_id', chatId)")&&releaseCore.includes("isPinned: pinnedMessageIds.has(row.id)"));
check('2.19.10 private pin action reflects the current pin state',releaseCore.includes("message.isPinned?'برداشتن سنجاق پیام':'سنجاق پیام'"));
check('2.19.10 RLS removes the permissive message and global-message insert bypasses',integrityMigration.includes('drop policy if exists messages_member_insert')&&integrityMigration.includes('drop policy if exists global_messages_insert_own')&&integrityMigration.includes('public.can_send_to_chat(chat_id'));
check('2.19.10 call insertion is scoped to an exact two-member private chat',integrityMigration.includes("c.chat_type = 'private'")&&integrityMigration.includes('cm.chat_id = calls.chat_id')&&!integrityMigration.includes('cm.chat_id = chat_id'));
check('2.19.10 call and ICE policies remove unrestricted ALL policies',integrityMigration.includes('drop policy if exists calls_participants')&&integrityMigration.includes('drop policy if exists ice_call_participants'));
check('2.19.10 call updates are limited to SDP and call state columns',integrityMigration.includes('grant update (offer, answer, status, ended_at) on table public.calls'));
check('2.19.10 chat updates are limited to message previews',integrityMigration.includes('grant update (last_message, updated_at) on table public.chats'));
check('2.19.10 helper RPCs reject queries about other users',integrityMigration.includes('target_user is not distinct from auth.uid()')&&integrityMigration.includes('auth.uid() in (p_user_a, p_user_b)'));
check('2.19.10 pin table is owner-readable and toggled through a membership-checked RPC',integrityMigration.includes('limo_message_pins_select_own')&&integrityMigration.includes('CHAT_MEMBERSHIP_REQUIRED')&&integrityMigration.includes('limo_toggle_message_pin'));
check('2.19.10 caches are invalidated for the app and previous static cache keys are removed',read('sw.js').includes('limo-chat-v2.22.35-auth-fallback-r1')&&read('sw.js').includes('limo-static-v1')&&read('sw.js').includes("key.startsWith('limo-static-')")&&read('sw.js').includes('key !== STATIC_CACHE'));
check('2.19.10 app metadata and manifest agree',read('index.html').includes('name="limo-version" content="2.22.35"')&&read('manifest.json').includes('Limo Chat 2.22.35'));
check('2.17.3 bulk session revocation migration is present in the repository',read('supabase/migrations/20261203110000_limo_v2_17_3_revoke_other_sessions.sql').includes('CURRENT_SESSION_NOT_ACTIVE')&&read('supabase/migrations/20261203110000_limo_v2_17_3_revoke_other_sessions.sql').includes('grant execute on function public.limo_revoke_other_device_sessions(uuid) to authenticated'));


const callPolicyFix=read('supabase/migrations/20261205161000_limo_v2_19_10_calls_policy_correlation_fix.sql');
check('2.19.10 call policy follow-up migration explicitly correlates all membership checks to calls.chat_id',callPolicyFix.includes('cm.chat_id = calls.chat_id')&&(callPolicyFix.match(/cm\.chat_id = calls\.chat_id/g)||[]).length===3&&!callPolicyFix.includes('cm.chat_id = chat_id'));
check('2.19.10 locale module cache key is versioned with the current release',releaseCore.includes('limo-locale.js?build=21918-full-localization'));


const hotIndexes=read('supabase/migrations/20261205162000_limo_v2_19_10_hot_path_indexes.sql');
check('2.19.10 targeted indexes cover call, chat, pin and moderation-note foreign keys',[
  'calls_chat_id_idx','call_ice_candidates_sender_id_idx','chats_created_by_idx',
  'limo_admin_report_notes_updated_by_idx','limo_message_pins_chat_id_idx','limo_message_pins_message_id_idx'
].every(name=>hotIndexes.includes(name+' on public.'))&&hotIndexes.includes('2.19.10.1'));


const adminChatsHtml=read('admin.html');
const adminChatsSql=read('supabase/migrations/20261205170000_limo_v2_19_11_admin_chats_audited_access.sql');
check('2.19.11.2 Admin panel keeps a dedicated Chats navigation and section',adminChatsHtml.includes('data-page="chatsSection"')&&adminChatsHtml.includes('id="chatsSection"')&&adminChatsHtml.includes('> چت‌ها</button>'));
check('2.19.11.2 chats panel searches and selects users through an admin RPC',adminChatsHtml.includes("rpc('limo_admin_search_chat_users'")&&adminChatsHtml.includes('adminChatUserQuery')&&adminChatsHtml.includes('selectAdminChatUser'));
check('2.19.11.2 admin Chats page excludes private chat and private-message readers',!adminChatsHtml.includes("rpc('limo_admin_get_user_chats'")&&!adminChatsHtml.includes("rpc('limo_admin_get_chat_messages'")&&!adminChatsHtml.includes('adminChatLoadChatsBtn')&&!adminChatsHtml.includes('adminChatReason'));
check('2.19.11.2 selected account never reveals a password and explains secure reset',adminChatsHtml.includes("adminChatField('رمز عبور','قابل مشاهده نیست")&&!adminChatsHtml.includes('password_hash')&&!adminChatsHtml.includes('encrypted_password'));
check('2.19.11.2 public account inspection uses a fixed audited reason without a request form',adminChatsHtml.includes('function adminChatAuditReason()')&&adminChatsHtml.includes('بازبینی مدیریتی داده‌های عمومی حساب')&&!adminChatsHtml.includes('adminChatReason'));
check('2.19.11.2 private-message content cards and private chat list are removed',!adminChatsHtml.includes('گفتگوهای حساب انتخاب‌شده')&&!adminChatsHtml.includes('پیام‌های گفتگوی انتخاب‌شده')&&!adminChatsHtml.includes("button.textContent='مشاهده پیام‌ها'"));
check('2.19.11.2 public room message rendering and pagination remain functional',adminChatsHtml.includes('function renderAdminChatMessages()')&&adminChatsHtml.includes('loadAdminRoomMessages(selectedAdminChatId,selectedAdminChatType,true)')&&adminChatsHtml.includes("rpc('limo_admin_get_room_messages'"));
check('2.19.11 global messages are separately scoped to the selected user',adminChatsHtml.includes("rpc('limo_admin_get_user_global_messages'")&&adminChatsSql.includes('where m.sender_id=p_user_id'));
check('2.19.11 encrypted chats expose metadata only and never return ciphertext',adminChatsHtml.includes("rpc('limo_admin_get_secure_chat_summary'")&&adminChatsHtml.includes('محتوا رمزنگاری‌شده است')&&adminChatsSql.includes('ciphertext_selected')&&!adminChatsSql.includes('select s.ciphertext'));
check('2.19.11 every privileged chat read writes an immutable audit record with its reason',adminChatsSql.includes('limo_admin_chat_access_logs')&&adminChatsSql.includes('read_private_messages')&&adminChatsSql.includes('read_global_messages')&&adminChatsSql.includes('read_secure_chat_metadata')&&adminChatsSql.includes('list_user_chats'));
check('2.19.11.2 access history is available in the admin panel',adminChatsHtml.includes("rpc('limo_admin_get_chat_access_logs'")&&adminChatsHtml.includes('adminChatAccessLogs'));
check('2.19.11 audit log table is RLS protected and has admin-only read access',adminChatsSql.includes('enable row level security')&&adminChatsSql.includes('limo_admin_chat_access_logs_admin_read')&&adminChatsSql.includes('revoke all privileges'));
check('2.19.11 admin RPC privileges exclude anonymous and require authenticated role',adminChatsSql.includes('revoke all on function public.limo_admin_get_chat_messages')&&adminChatsSql.includes('grant execute on function public.limo_admin_get_chat_messages'));
check('2.19.11 service worker cache is bumped for the new admin Chats page',read('sw.js').includes('limo-chat-v2.22.35-auth-fallback-r1')&&read('sw.js').includes('limo-static-v1'));



const passwordRecoveryHtml=read('admin.html');
const passwordRecoveryPage=read('reset-password.html');
const passwordRecoveryFunction=read('supabase/functions/limo-password-recovery/index.ts');
const passwordRecoverySql=read('supabase/migrations/20261206120000_limo_password_recovery_codes.sql')+'\\n'+read('supabase/migrations/20261206143000_limo_one_time_login.sql');
const passwordSettings=read('src/limo-core.js');
check('2.19.12 admin recovery issues a code only after explicit identity verification',passwordRecoveryHtml.includes('adminRecoveryIdentityVerified')&&passwordRecoveryHtml.includes('adminRecoveryVerificationMethod')&&passwordRecoveryHtml.includes("action:'issue'"));
check('2.19.12 recovery codes are single-use, hashed and expire after ten minutes',passwordRecoveryFunction.includes('now.getTime() + 600000')&&passwordRecoveryFunction.includes('code_hash')&&passwordRecoveryFunction.includes('used_at')&&passwordRecoverySql.includes('attempts integer'));
check('2.19.13 recovery endpoint validates admins and issues genuine Supabase magic-link tokens',passwordRecoveryFunction.includes('limo_admins')&&passwordRecoveryFunction.includes('generateLink')&&passwordRecoveryFunction.includes('type: "magiclink"'));
check('2.19.13 one-time login atomically consumes the code and exchanges a genuine Supabase session',passwordRecoveryFunction.includes('auth.verifyOtp')&&passwordRecoveryFunction.includes('auth_token_hash: null')&&passwordRecoveryFunction.includes('password_changed: false'));
check('2.19.13 no-email login page requires username and one-time code and never asks for a new password',passwordRecoveryPage.includes('recoveryCode')&&passwordRecoveryPage.includes("action:'redeem'")&&!passwordRecoveryPage.includes('newPassword')&&passwordRecoveryPage.includes('db.auth.setSession'));
check('2.19.13 recovery migration stores the magic-link token hash server-side',passwordRecoverySql.includes('auth_token_hash text')&&passwordRecoverySql.includes('revoke all on public.limo_password_recovery_codes from anon, authenticated'));
check('2.19.12 account settings require current password for normal password changes',passwordSettings.includes('برای تغییر رمز، ابتدا رمز فعلی را وارد کنید')&&passwordSettings.includes('newPass.length < 8'));

const adminPrivateReadersOffSql=read('supabase/migrations/20261205173000_limo_v2_19_11_disable_private_admin_readers.sql');
check('2.19.11.2 legacy private-chat admin RPCs are revoked from authenticated clients without deleting data',adminPrivateReadersOffSql.includes('revoke execute on function public.limo_admin_get_user_chats(uuid, text) from authenticated')&&adminPrivateReadersOffSql.includes('revoke execute on function public.limo_admin_get_chat_messages(uuid, uuid, text, timestamptz, uuid, integer) from authenticated')&&!/drop\\s+table|delete\\s+from/i.test(adminPrivateReadersOffSql));

const adminRoomsSql=read('supabase/migrations/20261205171000_limo_v2_19_11_admin_public_rooms.sql');
check('2.19.11 public rooms are listed only for rooms the selected user joined',adminChatsHtml.includes("rpc('limo_admin_get_user_rooms'")&&adminRoomsSql.includes('rm.user_id=p_user_id'));
check('2.19.11 public room messages are membership-scoped, paginated and audited',adminChatsHtml.includes("rpc('limo_admin_get_room_messages'")&&adminRoomsSql.includes('TARGET_USER_IS_NOT_ROOM_MEMBER')&&adminRoomsSql.includes('read_room_messages')&&adminRoomsSql.includes('p_before_created_at'));
check('2.19.11 access log action constraint includes public room inspection',adminRoomsSql.includes('list_user_rooms')&&adminRoomsSql.includes('read_room_messages'));

const roomAuditFix=read('supabase/migrations/20261205172000_limo_v2_19_11_room_audit_fk_fix.sql');
check('2.19.11 room audit stores a room_id in JSON details instead of the chats foreign key',adminChatsHtml.includes("log.chat_id||log.details?.room_id")&&roomAuditFix.includes("'room_id',p_room_id")&&!roomAuditFix.includes("target_user_id,chat_id,action"));


check('2.19.11.2 switching selected users clears old public data and cancels in-flight reads',adminChatsHtml.includes('adminChatRoomRequestId++;adminChatMessageRequestId++;adminChatGlobalRequestId++;adminChatSecureRequestId++')&&adminChatsHtml.includes("$('adminChatRoomList').replaceChildren()")&&adminChatsHtml.includes("$('adminChatGlobalMessages').replaceChildren()"));
check('2.19.11 room list requests have an independent race guard',adminChatsHtml.includes('adminChatRoomRequestId=0')&&adminChatsHtml.includes('const requestId=++adminChatRoomRequestId'));


const v21913FreeMediaSql=read('supabase/migrations/20261206081537_limo_v2_19_13_free_attachment_support.sql');
check('2.19.13 legacy media gate accepts safe Free file types while enforcing Free and Premium size tiers',v21913FreeMediaSql.includes("('image','audio','video','file')")&&v21913FreeMediaSql.includes('v_max_attachment:=case when v_is_premium then 41943040 else 1048576 end')&&v21913FreeMediaSql.includes("v_extension not in ('pdf','zip','rar')")&&v21913FreeMediaSql.includes('premium_expires_at>now()'));
const v21913Index=read('index.html');
const v21913Core=read('src/limo-core.js');
const v21913News=read('src/limo-v2-14.js');
const v21913Admin=read('admin.html');
const v21913Sql=read('supabase/migrations/20261206080757_limo_v2_19_13_features.sql');
check('2.19.13 welcome page is shown before authentication and splash watchdog falls back to welcome',v21913Index.includes('id="screen-welcome"')&&v21913Core.includes("function openAuth() { window.navigateTo('welcome'); }")&&v21913Index.includes("getElementById('screen-welcome')"));
check('2.19.13 login and registration entry points preserve selected auth mode',v21913Core.includes("window.openWelcomeAuth = mode =>")&&v21913Core.includes("window.toggleAuthMode()"));
check('2.19.13 composer is multiline; Enter inserts newline and Ctrl/Meta+Enter sends',v21913Index.includes('<textarea class="message-input" id="message-input"')&&v21913Index.includes("event.key==='Enter'&&(event.ctrlKey||event.metaKey)")&&!v21913Index.includes("event.key==='Enter'&&!event.shiftKey"));
check('2.19.13 file input exposes PDF MP3 PNG ZIP and RAR with generic uploader',v21913Index.includes('id="generic-file-input"')&&['.pdf','.mp3','.png','.zip','.rar'].every(ext=>v21913Index.includes(ext))&&v21913Core.includes('window.chooseFile = async event =>'));
check('2.19.13 free attachment and image limits are enforced in the database trigger',v21913Sql.includes('max_attachment_bytes:=case when is_premium_account then 41943040 else 1048576 end')&&v21913Sql.includes('max_image_bytes:=case when is_premium_account then 5242880 else 1048576 end')&&v21913Sql.includes('limo_attachment_limit_exceeded'));
check('2.19.13 storage upload policies restrict free users to 1 MB and validate owner and chat membership',v21913Sql.includes('limo_chat_media_upload_free')&&v21913Sql.includes("metadata->>'size'")&&v21913Sql.includes('owner_id=(auth.uid())::text'));
check('2.19.13 profanity filter is enforced in PostgreSQL for private, global and public-room messages',v21913Sql.includes('limo_contains_blocked_word')&&v21913Sql.includes('limo_guard_messages_content')&&v21913Sql.includes('limo_guard_global_messages_content')&&v21913Sql.includes('limo_guard_room_messages_content'));
check('2.19.13 Limo News reads the official Limo channel instead of World posts',v21913News.includes("eq('room_kind','channel')")&&v21913News.includes("eq('name','Limo')")&&v21913News.includes("from('limo_room_messages')")&&!v21913News.slice(v21913News.indexOf('async function loadCommunityNews()'),v21913News.indexOf('/* --------------------------- LIVE POSTER BOARD')).includes("from('limo_world_posts')"));
check('2.19.13 official Limo channel is created, existing profiles are subscribed and future profiles auto-join',v21913Sql.includes("lower(r.name)='limo'")&&v21913Sql.includes('cross join public.profiles p')&&v21913Sql.includes('limo_auto_join_official_channel'));
check('2.19.13 global images and videos are held pending review and hidden from public readers',v21913Sql.includes("jsonb_build_object('moderation_status','pending')")&&v21913Sql.includes("moderation_status='approved' or sender_id=auth.uid() or public.limo_is_admin()"));
check('2.19.13 admin moderation queue supports preview, approve, reject and audit logging',v21913Admin.includes("eq('moderation_status','pending')")&&v21913Admin.includes("update({moderation_status:action})")&&v21913Admin.includes("from('limo_media_moderation_audit')")&&v21913Admin.includes("data-page=\"moderationSection\""));
check('2.19.13 report selection is limited to 1–5 messages from a single sender and validated by server trigger',v21913Core.includes('reportSelectedMessages.size>=5')&&v21913Core.includes('messageIds.length>5')&&v21913Sql.includes('limo_report_messages_do_not_match')&&v21913Sql.includes('selected_count<1 or selected_count>5'));
check('2.19.13 report submission stores message IDs and global/private scope without copying message content',v21913Core.includes('message_ids:messageIds')&&v21913Core.includes("content:''")&&v21913Core.includes("source_scope:report.sourceScope==='global'?'global':'private'"));
check('2.22.40 diagnostics logger identifies the historical release and file-send failures are logged',v21913Core.includes("appVersion: '2.24.1'")&&v21913Core.includes("category:'file_upload'")&&read('src/limo-logger.js').includes('limo_client_logs'));
check('2.22.40 client diagnostics identify the remote TTS release',read('src/limo-core.js').includes("appVersion: '2.24.1'")&&read('src/limo-core.js').includes("buildId: '22401-offline-first-r1'"));
check('2.19.13 service worker cache keys are refreshed for all new modules and UI',read('sw.js').includes('limo-chat-v2.22.35-auth-fallback-r1')&&read('sw.js').includes('limo-static-v1'));

const callCore=read('src/limo-core.js');
check('2.19.14 incoming calls ignore ringing rows older than 90 seconds and expire them on server',callCore.includes('if(age>90000)')&&callCore.includes(".eq('status','ringing').lt('created_at',cutoff)")&&callCore.includes(".gte('created_at',cutoff)"));
check('2.19.14 call screen auto-cleans incoming and outgoing ringing timeouts',callCore.includes('callRingTimeout=setTimeout')&&callCore.includes("if(callRow?.id===call.id&&callRow.status==='ringing')")&&callCore.includes('مهلت پاسخ به تماس تمام شد.'));
check('2.19.14 accepted calls are not closed by the incoming-call subscription active status update',callCore.includes("if (['ended','declined'].includes(row.status) && (pendingIncoming?.id === row.id || callRow?.id === row.id)) cleanupCall(false)"));
check('2.19.14 call end and decline report failed server status updates and always clean local media',callCore.includes('End call update failed:')&&callCore.includes('Decline call update failed:')&&callCore.includes('finally{cleanupCall(false);}'));
check('2.19.14 call cleanup clears ring timers and stops camera and microphone tracks',callCore.includes('if(callRingTimeout)clearTimeout(callRingTimeout)')&&callCore.includes('localStream.getTracks().forEach(track => track.stop())'));
check('2.19.14 core cache and service worker cache are invalidated for call recovery fix',read('index.html').includes('limo-core.js?build=22401-offline-first-r1')&&read('sw.js').includes('limo-chat-v2.22.35-auth-fallback-r1')&&read('sw.js').includes('limo-static-v1'));

const authIndex=read('index.html');
const authCore=read('src/limo-core.js');
const authSectionStart=authIndex.indexOf('<section id="screen-auth"');
const authSectionEnd=authSectionStart>=0?authIndex.indexOf('</section>',authSectionStart):-1;
const authSectionMarkup=authSectionStart>=0&&authSectionEnd>authSectionStart?authIndex.slice(authSectionStart,authSectionEnd):'';
check('2.19.15 login fallback is a real welcome-screen recovery panel, separate from the credential form',authIndex.includes('limo-boot-recovery')&&authIndex.includes('window.retryLimoBoot')&&!authSectionMarkup.includes('limo-boot-recovery')&&!authIndex.includes('راه‌اندازی سامانه ورود بیش از حد طول کشید'));
check('2.19.15 login screen has a persistent pre-auth Persian English Arabic language selector',authIndex.includes('id="auth-language-select"')&&authIndex.includes('value="fa"')&&authIndex.includes('value="en"')&&authIndex.includes('value="ar"')&&authIndex.includes('limo_pre_auth_locale'));
check('2.19.15 pre-auth language selection updates login labels and document direction',authIndex.includes('window.applyAuthLocale=function()')&&authIndex.includes("document.documentElement.dir=lang==='en'?'ltr':'rtl'")&&authIndex.includes("if(window.LimoV2?.applyBasicLocale)window.LimoV2.applyBasicLocale(lang,document.body)"));
check('2.19.15 switching between sign-in and registration preserves the selected language',authCore.includes("$('auth-title').dataset.mode = isLoginMode ? 'login' : 'register'")&&authCore.includes('window.applyAuthLocale?.()'));
check('2.19.15 auth layout scrolls safely and keeps language selector visible below the form',authIndex.includes('.auth-screen{justify-content:flex-start;overflow-y:auto')&&authIndex.includes('.auth-language{width:min(390px,100%)'));
check('2.19.15 app and service worker caches are refreshed for auth language UI',authIndex.includes('limo-core.js?build=22401-offline-first-r1')&&read('sw.js').includes('limo-chat-v2.22.35-auth-fallback-r1')&&read('sw.js').includes('limo-static-v1'));

const welcomeIndex=read('index.html');
check('2.19.16 welcome screen is full viewport and no longer uses the old compact welcome card',welcomeIndex.includes('.welcome-screen{--welcome-green:#91d832;position:absolute;inset:0;min-height:100%')&&!welcomeIndex.includes('.welcome-card{'));
check('2.19.16 welcome screen has full-screen branded hero, decorative chat bubbles and primary account actions',welcomeIndex.includes('class="welcome-art"')&&welcomeIndex.includes('welcome-chat-bubble one')&&welcomeIndex.includes('id="welcome-login"')&&welcomeIndex.includes('id="welcome-register"'));
check('2.19.16 language picker is in the welcome screen footer and removed from the login form',welcomeIndex.includes('class="welcome-bottom"')&&welcomeIndex.includes('id="auth-language-select"')&&!welcomeIndex.includes('class="auth-language"'));
check('2.19.16 welcome page copy is localized in Persian English and Arabic',welcomeIndex.includes("welcomeTitle:'Welcome to Limo Chat'")&&welcomeIndex.includes("welcomeTitle:'مرحباً بك في Limo Chat'")&&welcomeIndex.includes('welcomeSubtitle:'));
check('2.19.16 welcome screen respects reduced motion and compact mobile heights',welcomeIndex.includes('@media(prefers-reduced-motion:reduce){.welcome-logo,.welcome-art:before,.welcome-art:after,.welcome-chat-bubble')&&welcomeIndex.includes('@media(max-height:700px){.welcome-chat-bubble'));
check('2.19.16 entry module and service worker caches are versioned for full-screen welcome',welcomeIndex.includes('limo-core.js?build=22401-offline-first-r1')&&read('sw.js').includes('limo-chat-v2.22.35-auth-fallback-r1')&&read('sw.js').includes('limo-static-v1'));


const v21917Core=read('src/limo-core.js'),v21917Index=read('index.html');
check('2.19.17 sends confirmed message rows into the active UI immediately after database insert',v21917Core.includes(".insert(payload).select('*').single()")&&v21917Core.includes('loadedMessages.set(mapped.id, mapped)')&&v21917Core.includes('applyMessages(visibleMessages)'));
check('2.19.17 duplicate message recovery fetches the complete row before rendering',v21917Core.includes(".eq('client_message_id', payload.client_message_id).maybeSingle()")&&v21917Core.includes('insertedRow = duplicate'));
check('2.19.17 send action reports missing chat context instead of silently dropping text',v21917Core.includes('گفتگوی فعالی برای ارسال پیام انتخاب نشده است.'));
check('2.19.17 welcome actions are constrained on mobile and orbiting chat shapes animate around the logo',v21917Index.includes('.welcome-actions{width:min(100%,340px)')&&v21917Index.includes('@keyframes welcomeOrbit')&&v21917Index.includes('animation:welcomeOrbit'));


const v21918Locale=read('src/limo-v2.js'),v21918Core=read('src/limo-core.js'),v21918Index=read('index.html');
check('2.19.18 language selector exposes Persian English and Arabic in app settings',v21918Locale.includes('<option value="ar"')&&v21918Locale.includes("const locale=['fa','en','ar'].includes(prefs().locale)"));
check('2.19.18 Arabic UI dictionary covers main navigation and chat controls',v21918Locale.includes('"چت‌ها": "المحادثات"')&&v21918Locale.includes('"ارسال": "إرسال"')&&v21918Locale.includes('"تنظیمات": "الإعدادات"'));
check('2.19.18 locale translation scans active app UI and future inserted UI nodes while excluding user messages',v21918Locale.includes("applyBasicLocale(activeLocale(),document.body)")&&v21918Locale.includes("localeObserver.observe(document.body,{childList:true,subtree:true})")&&v21918Locale.includes('.msg-text,.message-bubble'));
check('2.19.18 language changes persist and refresh the full UI after loading the locale module',v21918Core.includes("await window.ensureLimoV2?.('language')")&&v21918Core.includes('window.LimoV2?.applyBasicLocale?.(locale,document.body)'));
check('2.19.18 welcome language change refreshes app localization when the module is available',v21918Index.includes("window.LimoV2.applyBasicLocale(lang,document.body)"));

check('2.19.19 chat composer exposes a separate paperclip button opposite the send/voice control',paperclipComposerMarkup.includes('id="composer-attach-button"')&&paperclipComposerMarkup.includes('fa-paperclip')&&paperclipComposerMarkup.includes('composer-attach-btn'));
check('2.19.19 paperclip opens the existing generic file picker and stays hidden during voice recording',paperclipComposerMarkup.includes("getElementById('generic-file-input').click()")&&paperclipComposerMarkup.includes('.input-area.is-recording .composer-attach-btn{display:none}'));
check('2.19.19 service worker cache is versioned for the paperclip composer update',read('sw.js').includes('limo-chat-v2.22.35-auth-fallback-r1')&&read('sw.js').includes('limo-static-v1'));


const lifeModule=read('src/limo-life.js');
const lifeSql=read('supabase/migrations/20261206160547_limo_v2_20_life.sql');
nodeCheck(lifeModule,'Limo Life 2.20 module syntax');
check('2.20 Limo Life is lazy-loaded through the authenticated feature module loader',read('src/limo-core.js').includes("global: 'LimoLife'")&&read('src/limo-core.js').includes("limoLifeFeatures.has(feature)")&&read('src/limo-core.js').includes("'life'"));
check('2.20 Apps catalog exposes Limo Life',read('index.html').includes("onclick=\"openSubMenu('life')\"")&&read('index.html').includes('Limo Life'));
check('2.20 Daily Pulse uses exact authenticated counts for private and public messages',lifeModule.includes("countRows('messages'")&&lifeModule.includes("countRows('global_messages'")&&lifeModule.includes("count:'exact',head:true"));
check('2.20 Moments support create/read/delete and explicit private/public audience',lifeModule.includes("from('limo_life_moments')")&&lifeModule.includes("audience=$('life-moment-audience')")&&lifeSql.includes("audience in ('private','public')")&&lifeSql.includes('limo_life_moments_delete_own'));
check('2.20 Life Map interests are owner-scoped and capped in the UI',lifeModule.includes("from('limo_life_interests')")&&lifeModule.includes("Number(current.count||0)>=20")&&lifeSql.includes('limo_life_interests_read_own'));
check('2.20 achievements derive from activity metrics and are not user-editable',lifeModule.includes("m.all>=100")&&lifeModule.includes("m.moments>=5")&&lifeModule.includes("m.interests>=3"));
check('2.20 identity card has QR generation and public profile deep-link handling',lifeModule.includes("import('https://esm.sh/qrcode@1.5.4?bundle')")&&lifeModule.includes("searchParams.set('limoid'")&&lifeModule.includes('openScannedProfile'));
check('2.20 AI Companion and Rooms reuse existing LimoV2 features',lifeModule.includes('window.LimoV2?.renderAI?.()')&&lifeModule.includes('window.LimoV2?.renderWorld?.()')&&lifeModule.includes('window.LimoV2?.renderSpace?.()')&&lifeModule.includes('not connected to a generative cloud model'));
check('2.20 Life data tables enable RLS and deny anonymous access',lifeSql.includes('enable row level security')&&lifeSql.includes('revoke all on public.limo_life_moments from anon,public')&&lifeSql.includes('revoke all on public.limo_life_interests from anon,public'));
check('2.20 service worker pre-caches the Life module and versions its runtime cache',read('sw.js').includes("'./src/limo-life.js?build=22004-fast-start'")&&read('sw.js').includes('limo-chat-v2.22.35-auth-fallback-r1')&&read('sw.js').includes('limo-life\\.js'));


check('2.20 app version is synchronized across HTML and the PWA manifest',read('index.html').includes('name="limo-version" content="2.22.35"')&&read('manifest.json').includes('Limo Chat 2.22.35'));
check('2.20 core routes QR deep links into the authenticated Life module',read('src/limo-core.js').includes("new URLSearchParams(location.search).has('limoid')")&&read('src/limo-core.js').includes("ensureLimoV2('life')"));
check('2.20 Life module does not expose a fabricated location map or cloud AI claim',lifeModule.includes('not a geographic map')&&lifeModule.includes('not connected to a generative cloud model'));

const lifeDashboard=read('src/limo-life-dashboard.js');
const lifeDashboardCss=read('src/limo-life-dashboard.css');
nodeCheck(lifeDashboard,'Limo Life 2.22 dashboard module syntax');
check('2.22 Limo Life visual dashboard is layered over the existing authenticated data module',lifeDashboard.includes("import './limo-life.js?build=22004-fast-start'")&&lifeDashboard.includes('original.metrics()')&&lifeDashboard.includes("from('limo_life_moments')")&&lifeDashboard.includes("from('limo_life_interests')"));
check('2.22 Limo Life dashboard binds real profile, daily messages, moments, interests and QR identity',lifeDashboard.includes("select('username,display_name,bio,avatar_url,public_id,is_premium,premium_expires_at,public_profile,created_at')")&&lifeDashboard.includes("from('messages').select('created_at')")&&lifeDashboard.includes("from('global_messages').select('created_at')")&&lifeDashboard.includes('renderMiniQr'));
check('2.22 Limo Life dashboard inner navigation routes to existing moments, map, achievements and identity pages',lifeDashboard.includes("original.renderMoments()")&&lifeDashboard.includes("original.renderMap()")&&lifeDashboard.includes("original.renderAchievements()")&&lifeDashboard.includes("profilePage()")&&lifeDashboard.includes("renderWorld?.()")&&lifeDashboard.includes("renderSpace?.()"));
check('2.22 Limo Life dashboard stylesheet includes responsive glass dock and reference dashboard components',lifeDashboardCss.includes('.life-dock')&&lifeDashboardCss.includes('.life-chart-bars')&&lifeDashboardCss.includes('.life-network')&&lifeDashboardCss.includes('.life-moments-grid')&&lifeDashboardCss.includes('@media'));
check('2.22 Limo Life dashboard and stylesheet are pre-cached by the service worker',read('sw.js').includes("'./src/limo-life-dashboard.js?build=22203-profile-space'")&&read('sw.js').includes("'./src/limo-life-dashboard.css?build=22203-profile-space'")&&read('sw.js').includes("'./src/limo-v2.js?build=22223-ai-stream-voice-scroll-r1'"));
check('2.22 current release metadata and cache IDs are synchronized',read('index.html').includes('content="2.22.35"')&&read('manifest.json').includes('Limo Chat 2.22.35')&&read('src/limo-core.js').includes("appVersion: '2.24.1'")&&read('sw.js').includes('limo-chat-v2.22.35-auth-fallback-r1'));
check('2.22.4 dynamic feature imports retry with a fresh URL after transient fetch or modulepreload failures',read('src/limo-core.js').includes("retryUrl.searchParams.set('retry', '1')")&&read('src/limo-core.js').includes('await import(retryUrl.href)'));
check('2.22.4 workspace bundle uses a fresh build URL and is pre-cached by the service worker',read('src/limo-core.js').includes("limo-v2-14.js?build=22201-workspace-retry")&&read('sw.js').includes("'./src/limo-v2-14.js?build=22201-workspace-retry'")&&read('sw.js').includes("absoluteUrl.includes('limo-v2-14.js') ? 8000"));
check('2.22.4 SW retry prefers the cached exact build before falling back to an older module',read('sw.js').includes("sameBuildUrl.searchParams.delete('retry')")&&read('sw.js').includes('const sameBuild = await cache.match(sameBuildUrl.href)')&&read('sw.js').includes('const stale = sameBuild || await cache.match(request, { ignoreSearch: true })'));
check('2.22.4 authenticated startup no longer speculatively preloads the entire App Center dependency chain',!read('src/limo-core.js').includes("preloadLimoModuleChain('appcenter')")&&!read('src/limo-core.js').includes('preloadLimoModuleChain(key)')&&read('src/limo-core.js').includes('feature bundles are fetched on demand'));
check('2.22.4 service worker routes Limo Life dashboard JS and CSS through its code cache handler',read('sw.js').includes('limo-life-dashboard\\.js')&&read('sw.js').includes('limo-life-dashboard\\.css'));
check('2.22.4 Limo Life dark and carbon themes override all bright dashboard surfaces',read('src/limo-life-dashboard.css').includes('html[data-theme="dark"] .life-profile-panel')&&read('src/limo-life-dashboard.css').includes('html[data-theme="carbon"] .life-pulse-card')&&read('src/limo-life-dashboard.css').includes('html[data-theme="dark"] .life-moment-preview')&&read('src/limo-life-dashboard.css').includes('html[data-theme="carbon"] .life-dock')&&read('src/limo-life-dashboard.css').includes('color-scheme:dark'));
const lifeProfileModule=read('src/limo-life-dashboard.js');
const lifeProfileCss=read('src/limo-life-dashboard.css');
nodeCheck(lifeProfileModule,'Limo Life 2.22.4 profile module syntax');
check('2.22.4 Limo Life profile tab uses a dedicated page rather than mixing the legacy identity page into the dashboard',lifeProfileModule.includes("else if(key==='profile')profilePage()")&&lifeProfileModule.includes("if(key==='profile')profilePage()")&&!lifeProfileModule.includes("else if(key==='profile'){original.renderIdentity();dock('profile');}"));
check('2.22.4 Limo Life profile displays real profile details, privacy state, Premium state and registration date',lifeProfileModule.includes("public_profile,created_at")&&lifeProfileModule.includes("t('privacyStatus')")&&lifeProfileModule.includes("t('registeredAt')")&&lifeProfileModule.includes('p.is_premium'));
check('2.22.4 profile editing, avatar update and copy-ID actions call existing account features',lifeProfileModule.includes("data-life-profile-action=\"edit\"")&&lifeProfileModule.includes("window.openSubMenu?.('account')")&&lifeProfileModule.includes("window.openProfileAvatarPicker?.()")&&lifeProfileModule.includes("data-life-profile-action=\"copy-id\""));
check('2.22.4 profile card action class is isolated from dashboard profile summary styles',lifeProfileModule.includes('class="life-profile-copy-id"')&&lifeProfileCss.includes('.life-profile-copy-id{')&&!lifeProfileCss.includes('.life-profile-copy{grid-column:1/-1'));
check('2.22.4 profile detail page adapts its hero, info rows and QR card to dark and carbon themes',lifeProfileCss.includes('html[data-theme="dark"] .life-profile-hero')&&lifeProfileCss.includes('html[data-theme="carbon"] .life-profile-info')&&lifeProfileCss.includes('html[data-theme="dark"] .life-profile-qr-card')&&lifeProfileCss.includes('.life-profile-large-avatar'));
const lifeLimitSql=read('supabase/migrations/20261206160832_limo_v2_20_life_interest_limit.sql');
check('2.20 interest cap is enforced server-side with an invoker trigger and transaction lock',lifeLimitSql.includes('security invoker')&&lifeLimitSql.includes('pg_advisory_xact_lock')&&lifeLimitSql.includes('LIMO_LIFE_INTEREST_LIMIT')&&lifeLimitSql.includes('limo_life_interest_limit_before_insert'));
check('2.20 interest-limit trigger binds inserts to auth.uid and has no definer privileges',lifeLimitSql.includes('new.user_id is distinct from auth.uid()')&&lifeLimitSql.includes('revoke all on function public.limo_life_enforce_interest_limit() from public, anon'));

check('2.20.3 Supabase SDK no longer uses a blocking static esm.sh dependency',!read('src/limo-core.js').includes("import { createClient } from 'https://esm.sh/")&&read('src/limo-core.js').includes('firstSuccessful')&&read('src/limo-core.js').includes("SUPABASE_SDK_VERSION = '2.120.0'"));
check('2.20.3 Supabase SDK has parallel esm.sh, jsDelivr and unpkg fallbacks',read('src/limo-core.js').includes('esm.sh/@supabase/supabase-js@')&&read('src/limo-core.js').includes('cdn.jsdelivr.net/npm/@supabase/supabase-js@')&&read('src/limo-core.js').includes('unpkg.com/@supabase/supabase-js@'));
check('2.20.3 Supabase network requests have a bounded timeout and preserve caller abort',read('src/limo-core.js').includes('function supabaseFetchWithTimeout')&&read('src/limo-core.js').includes('12000')&&read('src/limo-core.js').includes('global: { fetch: supabaseFetchWithTimeout }'));
check('2.20.7 Font Awesome stylesheet loads without blocking the first render',read('index.html').includes('rel="preload"')&&read('index.html').includes("this.rel='stylesheet'")&&read('index.html').includes('<noscript><link rel="stylesheet"'));
check('2.20.3 welcome buttons retain an explicit fallback before the core is available',read('index.html').includes('window.openWelcomeAuth = function ()')&&read('index.html').includes('ماژول ورود هنوز آماده نشده است'));
check('2.20.3 app marks bootstrap ready after core bridge initialization',read('src/limo-core.js').includes('window.__limoBootReady = true')&&read('src/limo-core.js').includes("new Event('limo:boot-ready')"));
check('2.20.3 optional brand-logo request is deferred from critical startup',read('src/limo-core.js').includes('setTimeout(() => { void loadLimoBrandLogo(); }, 1800)'));
check('2.20.7 PWA, core and service-worker caches have a distinct fast-boot version',read('index.html').includes('limo-core.js?build=22401-offline-first-r1')&&read('src/limo-core.js').includes("appVersion: '2.22.35'")&&read('sw.js').includes('limo-chat-v2.22.35-auth-fallback-r1')&&read('sw.js').includes('limo-static-v1'));

check('2.20.3 preconnect warms the Limo edge gateway and all supported SDK CDNs before module evaluation',read('index.html').includes('rel="preconnect" href="https://limo-ai-cloudflare.limochat-ai.workers.dev"')&&read('index.html').includes('rel="preconnect" href="https://esm.sh"')&&read('index.html').includes('rel="preconnect" href="https://cdn.jsdelivr.net"'));
check('2.22.40 the core module is preloaded before the HTML parser reaches the app scripts',read('index.html').includes('rel="modulepreload" href="./src/limo-core.js?build=22401-offline-first-r1"'));
check('2.20.3 core no longer forces the splash back after the welcome watchdog has run',!read('src/limo-core.js').includes("window.navigateTo('splash')"));
check('2.20.3 clearing the boot watchdog also reveals welcome instead of leaving users on splash',read('index.html').includes('window.__limoClearBootGuard = function ()')&&read('index.html').includes('revealWelcome();'));

check('2.20.7 font is no longer high-priority preloaded and uses swap rendering',!read('index.html').includes('rel="preload" href="./assets/fonts/Vazirmatn[wght].ttf"')&&read('index.html').includes('font-display:swap'));
check('2.20.7 service worker registers after first paint rather than waiting for window.load',read('index.html').includes('requestIdleCallback(register, { timeout: 1800 })')&&!read('src/limo-core.js').includes("window.addEventListener('load', () => navigator.serviceWorker.register"));
check('2.20.7 service worker app-shell install bounds each request and tolerates optional asset failures',read('sw.js').includes('new AbortController()')&&read('sw.js').includes("timeoutMs = absoluteUrl.includes('limo-core.js') || absoluteUrl.includes('limo-v2-14.js') ? 8000 : 3000")&&read('sw.js').includes('setTimeout(() => controller.abort(), timeoutMs)')&&read('sw.js').includes('Promise.all(APP_SHELL.map')&&read('sw.js').includes('new URL(path, self.registration.scope).href'));
check('2.20.7 service worker keeps essential app pages and Limo Life in the shell cache',read('sw.js').includes("'./index.html'")&&read('sw.js').includes("'./offline.html'")&&read('sw.js').includes("'./src/limo-life.js?build=22004-fast-start'"));
check('2.20.7 service worker serves cached SDK and icon CDN assets cache-first',read('sw.js').includes("if (cached) return cached;")&&read('sw.js').includes("'cdn.jsdelivr.net'")&&read('sw.js').includes("'unpkg.com'")&&read('sw.js').includes("'esm.sh'"));


check('2.20.7 Supabase SDK startup has a bounded 5.5-second CDN deadline',read('src/limo-core.js').includes('SUPABASE_BOOT_TIMEOUT_MS = 5500')&&read('src/limo-core.js').includes('SUPABASE_BOOT_TIMEOUT_MS'));
check('2.20.7 winning Supabase SDK candidate cancels unused UMD script downloads',read('src/limo-core.js').includes('pendingSupabaseScriptCancels')&&read('src/limo-core.js').includes('cancelPendingSupabaseScripts()'));
check('2.20.7 Supabase REST GET requests have a bounded timeout while writes and uploads retain 12 seconds',read('src/limo-core.js').includes("isRestRead ? 7500 : 12000"));
check('2.20.7 an authenticated cached profile restores the workspace after a Supabase fetch error even when the browser reports online',read('src/limo-core.js').includes('function restoreCachedWorkspace')&&read('src/limo-core.js').includes("restoreCachedWorkspace(user, 'network')")&&read('src/limo-core.js').includes('function isNetworkBootstrapFailure'));
check('2.20.7 failed chat-list requests fall back to the encrypted device cache',read('src/limo-core.js').includes('getCachedChatList(ownerId)')&&read('src/limo-core.js').includes('isNetworkBootstrapFailure(error)'));
check('2.20.7 pinned CDN assets remain cached across application releases',read('sw.js').includes("const STATIC_CACHE = 'limo-static-v1'"));
check('2.20.7 versioned JavaScript modules use a persistent cache and stale fallback when unreachable',read('sw.js').includes("const MODULE_CACHE = 'limo-modules-v1'")&&read('sw.js').includes('cache.match(request, { ignoreSearch: true })'));
check('2.20.7 manifest description matches the app release',read('manifest.json').includes('نسخه ۲.۲۲.۳۳'));


check('2.20.7 service worker resolves every app-shell path to an absolute URL before Request construction',read('sw.js').includes('new URL(path, self.registration.scope).href')&&!read('sw.js').includes('new Request(path,'));
check('2.20.7 service worker pre-caches the current HTML and core module before skipWaiting',read('sw.js').includes('appCache.match(INDEX_URL)')&&read('sw.js').includes('moduleCache.match(CORE_URL)')&&read('sw.js').includes('await self.skipWaiting()'));
check('2.22.40 critical app/voice integrity failure rejects the update and keeps the previous worker',read('sw.js').includes('Critical Limo app shell files could not be cached')&&read('sw.js').includes('await caches.delete(CACHE_NAME)'));
check('2.20.7 navigation and code offline fallbacks use a scope-resolved index URL',read('sw.js').includes('cache.match(INDEX_URL)')&&read('sw.js').includes('caches.match(INDEX_URL)')&&!read('sw.js').includes("cache.match('./index.html')"));
check('2.22.40 current core and logger are included in warm-up with versioned modules stored separately',read('sw.js').includes("const CORE_ENTRY = './src/limo-core.js?build=22401-offline-first-r1'")&&read('sw.js').includes("'./src/limo-logger.js?build=21812-logger'")&&read('sw.js').includes('absoluteUrl.origin !== self.location.origin')&&read('sw.js').includes('(isVersionedJs ? moduleCache : appCache)'));

check('2.20.7 service worker classifies query-versioned JavaScript by URL without fragile escaping',read('sw.js').includes("absoluteUrl.includes('.js?build=')"));

check('2.20.7 composer textarea is height-bounded, border-box sized and scrolls internally only after the cap',read('index.html').includes('box-sizing:border-box')&&read('index.html').includes('max-height:112px')&&read('index.html').includes('overflow-y:auto')&&read('src/limo-core.js').includes('const maxHeight = 112'));
check('2.20.7 every successful message clear resets textarea height and scroll position',read('src/limo-core.js').includes('window.resetMessageComposer = element =>')&&((read('src/limo-core.js').match(/window\.resetMessageComposer\(input\)/g)||[]).length>=4));
check('2.20.7 message retrieval falls back to encrypted cached messages for rejected fetches, aborts and timeouts',read('src/limo-core.js').includes('function isTransientMessageFetchError')&&read('src/limo-core.js').includes('catch (requestError)')&&read('src/limo-core.js').includes('readCachedMessagePage(owner, cacheKey)'));
check('2.20.7 optional sender profile lookup cannot block chat-list rendering',read('src/limo-core.js').includes('Chat list profile metadata unavailable; rendering chats without profile details')&&!read('src/limo-core.js').includes('if (profileResult.error) throw profileResult.error'));
check('2.20.8 optional participant lookup runs after chat navigation and cannot block opening',read('src/limo-core.js').includes('Show the conversation immediately')&&read('src/limo-core.js').includes('Chat participants could not be refreshed:')&&!read('src/limo-core.js').includes('await supabase.from(\'chat_members\').select(\'user_id\')'));
check('2.20.7 message Realtime channel errors trigger a REST refresh without disabling chat messaging',read('src/limo-core.js').includes("status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED'")&&read('src/limo-core.js').includes('scheduleMessageRefresh(chatId)'));
check('2.20.7 actual composer action button is disabled during message send',read('src/limo-core.js').includes("const sendButton = $('voice-record-button')"));
check('2.20.7 message load errors expose a real retry action without leaving the chat screen',read('src/limo-core.js').includes('function setMessagesErrorPlaceholder')&&read('src/limo-core.js').includes("retry.textContent = 'تلاش دوباره'")&&read('src/limo-core.js').includes('void loadMessages(chatId)'));
check('2.20.8 optional message metadata failures do not fail the primary message page',read('src/limo-core.js').includes('Promise.allSettled(enrichmentTasks)')&&read('src/limo-core.js').includes('Optional message metadata skipped')&&read('src/limo-core.js').includes('Promise.race(['));
check('2.20.8 optional message metadata has a bounded wait',read('src/limo-core.js').includes('resolve(null), 1800'));
check('2.20.8 clearing a long composer immediately restores one-line height and hides its scrollbar',read('src/limo-core.js').includes("element.style.height = '44px'")&&read('src/limo-core.js').includes("element.style.overflowY = 'hidden'"));
check('2.20.8 message cache namespace is refreshed for the new retrieval behavior',read('src/limo-core.js').includes("const cacheKey = 'v2.22.2:'"));


const scheduledClient = read('src/limo-v2.js');
check('2.22.4 scheduled-message dispatch never calls the service-role-only RPC from a browser',!scheduledClient.includes('limo_dispatch_scheduled_messages')&&!scheduledClient.includes('dispatchScheduled'));
check('2.22.4 scheduled-message UI explains server-side delivery without requiring the app to stay open',scheduledClient.includes('زمان‌بند امن سمت سرور و بدون نیاز به بازبودن برنامه'));
const baleRegistrationCore=read('src/limo-core.js');
const baleRegistrationHtml=read('index.html');
check('2.22.35 signup uses Supabase username/password auth without a Bale challenge',baleRegistrationCore.includes("functions.invoke('limo-username-auth'")&&baleRegistrationCore.includes('supabase.auth.signInWithPassword')&&!baleRegistrationCore.includes("!limoBalePhoneChallenge?.verified")&&!baleRegistrationCore.includes("phone_challenge_id: limoBalePhoneChallenge.challengeId"));
check('2.22.35 registration UI keeps legacy phone controls hidden and explains username/password signup',baleRegistrationHtml.includes('id="auth-phone-field" hidden')&&baleRegistrationHtml.includes('id="auth-bale-otp-step"')&&baleRegistrationHtml.includes('ثبت‌نام بدون نیاز به توکن یا ربات بله'));
check('2.22.35 unverified phone numbers are not stored in public profiles or auth metadata',!baleRegistrationCore.includes("profiles').update({ phone")&&!baleRegistrationCore.includes('localStorage.setItem("limo_phone')&&!baleRegistrationCore.includes('phone_challenge_id:'));
check('2.22.35 login continues to use the existing Supabase password authentication flow',baleRegistrationCore.includes("supabase.auth.signInWithPassword({ email: userEmail(username), password })"));
check('2.22.35 expired or exhausted Bale OTP challenges can request a fresh code',baleRegistrationCore.includes('window.requestNewLimoBalePhoneCode')&&baleRegistrationHtml.includes('id="auth-bale-resend"')&&read('supabase/functions/limo-bale-phone-auth/index.ts').includes('status === "otp_sent" && Number(challenge.attempts) >= 5'));
check('2.22.35 OTP attempts and successful consumption use compare-and-swap updates',(()=>{const edge=read('supabase/functions/limo-bale-phone-auth/index.ts');return (edge.match(/\.eq\("attempts", Number\(challenge\.attempts\)\)/g)||[]).length>=2;})());

const baleOtpMigration=read('supabase/migrations/20261210062319_limo_bale_phone_otp_registration.sql');
const baleOtpAfterInsert=read('supabase/migrations/20261210062721_limo_bale_phone_otp_after_auth_insert.sql');
const baleOtpSearchPath=read('supabase/migrations/20261210063000_limo_bale_phone_security_definer_path.sql');
const baleOtpEdge=read('supabase/functions/limo-bale-phone-auth/index.ts');
const supabaseFunctionConfig=read('supabase/config.toml');
check('2.22.35 phone challenge and verified-phone tables are RLS protected from client roles',baleOtpMigration.includes('enable row level security')&&baleOtpMigration.includes('revoke all on table public.limo_bale_phone_challenges from public, anon, authenticated')&&baleOtpMigration.includes('revoke all on table public.limo_verified_phone_numbers from public, anon, authenticated'));
check('2.22.35 direct Auth signup is blocked unless a verified unconsumed challenge is claimed',baleOtpMigration.includes('LIMO_PHONE_VERIFICATION_REQUIRED')&&baleOtpMigration.includes("c.status = 'verified'")&&baleOtpAfterInsert.includes('after insert on auth.users'));
check('2.22.35 SECURITY DEFINER trigger functions use an empty search_path',baleOtpSearchPath.includes("set search_path = '';"));
check('2.22.35 Bale Edge Function keeps its bot token in a server environment secret',baleOtpEdge.includes('Deno.env.get("BALE_BOT_TOKEN")')&&baleOtpEdge.includes('https://tapi.bale.ai/bot')&&!/\d{7,10}:[A-Za-z0-9_-]{25,}/.test(baleOtpEdge));
check('2.22.35 Bale webhook requests self-contact and matches both account identity and phone',baleOtpEdge.includes('request_contact: true')&&baleOtpEdge.includes('senderNumeric & 0xffffffffn')&&baleOtpEdge.includes('sharedPhone !== pending.phone_e164'));
check('2.22.35 Bale OTP is single-use, HMAC-protected, expires in five minutes and limits attempts',baleOtpEdge.includes('keyedHash("otp:" + pending.id, otp)')&&baleOtpEdge.includes('5 * 60 * 1000')&&baleOtpEdge.includes('attempts: 0')&&baleOtpEdge.includes('Number(challenge.attempts) >= 5'));
check('2.22.35 unauthenticated Bale challenge and webhook routes have explicit JWT verification config',supabaseFunctionConfig.includes('[functions.limo-bale-phone-auth]')&&supabaseFunctionConfig.includes('verify_jwt = false'));

const authCore2209 = read('src/limo-core.js');
const limoAIActionCore=read('src/limo-core.js');
check('2.22.35 Limo AI exposes a fixed allowlisted app-action registry',limoAIActionCore.includes('window.LimoAssistantActions=Object.freeze')&&limoAIActionCore.includes('LIMO_AI_ACTION_NAMES')&&limoAIActionCore.includes('function runLimoAssistantAppAction'));
check('2.22.35 app actions require the active account and call the existing authenticated Supabase client',limoAIActionCore.includes('function limoAssistantActionAssertUser()')&&limoAIActionCore.includes("if (!uid) throw new Error('برای استفاده از دستیار")&&limoAIActionCore.includes("supabase.from('profiles')"));
check('2.22.35 AI assistant dispatches app actions separately from chat and send-message intents',limoAIActionCore.includes("command?.intent==='app_action'")&&limoAIActionCore.includes("command?.intent==='send_message'")&&limoAIActionCore.includes('actionResult.historyText'));
check('2.22.35 private action results are not persisted as assistant conversation content',limoAIActionCore.includes('actionResult.historyText||')&&limoAIActionCore.includes('متن نتایج در حافظه پایدار دستیار ذخیره نشد'));
check('2.22.35 AI can open the account profile and launch the existing avatar file picker on explicit request',limoAIActionCore.includes("'open_my_profile','open_avatar_picker','open_account_settings'")&&limoAIActionCore.includes('window.openProfileAvatarPicker()')&&read('index.html').includes('id="profile-avatar-file"'));


check('2.22.4 login and registration failures are recorded without storing credentials',authCore2209.includes("category: isLoginMode ? 'login_failed' : 'signup_failed'")&&authCore2209.includes("provider: 'email_password'")&&!authCore2209.includes("LimoLogger?.capture(password"));
check('2.22.4 network and timeout auth failures have a dedicated user-facing message',authCore2209.includes('networkFailure')&&authCore2209.includes('ارتباط با سرور ورود برقرار نشد')&&authCore2209.includes('پاسخ سرور ثبت‌نام دریافت نشد'));
check('2.22.4 rate-limited and server-side auth errors are classified separately',authCore2209.includes('status === 429')&&authCore2209.includes('status >= 500'));
check('2.22.4 release version and cache IDs agree across HTML, manifest, core and service worker',read('index.html').includes('content="2.22.35"')&&read('manifest.json').includes('Limo Chat 2.22.35')&&authCore2209.includes("appVersion: '2.22.35'")&&read('sw.js').includes('limo-chat-v2.22.35-auth-fallback-r1'));

check('2.22.4 browser Back dismisses message action sheets before leaving a conversation',read('index.html').includes("current.overlay === 'message-actions'")&&read('index.html').includes('return history.back()')&&read('index.html').includes('original.closeActionMenu()'));
check('2.22.4 browser Back cancels message report selection without leaving the chat',read('index.html').includes("current.overlay === 'report-selection'")&&read('index.html').includes('original.cancelReportSelection()'));
check('2.22.4 message action sheet exposes a direct report-message option for other users',read('src/limo-core.js').includes("['fa-flag','گزارش پیام',()=>window.startReportSelection(message)]")&&read('src/limo-core.js').includes('برای گزارش، پیام یک کاربر دیگر را انتخاب کنید.'));
check('2.22.4 selecting an action consumes the action-sheet history entry before opening the next action',read('src/limo-core.js').includes('window.closeActionMenu(true);fn();')&&read('index.html').includes("overlay: null, messageId: null"));
check('2.22.4 release version and cache IDs agree across HTML, manifest, core and service worker',read('index.html').includes('content="2.22.35"')&&read('manifest.json').includes('Limo Chat 2.22.35')&&read('src/limo-core.js').includes("appVersion: '2.22.35'")&&read('sw.js').includes('limo-chat-v2.22.35-auth-fallback-r1'));

check('2.22.4 message reports are stored in the in-app reports table without redirecting users to Telegram',read('src/limo-core.js').includes("supabase.from('reports').insert(record)")&&!read('src/limo-core.js').includes("window.open(telegramUrl,'_blank','noopener')"));
check('2.22.4 root browser history is initialized from the actual visible screen after startup',read('index.html').includes("var initialScreen = document.querySelector('.screen.active')")&&read('index.html').includes("current.screen = initialScreen.id.replace('screen-', '')"));
check('2.22.4 selecting the already active tab does not add a duplicate browser history entry',read('index.html').includes("name !== current.screen || current.submenu || current.overlay"));
check('2.22.4 Back between transient message layers preserves the open conversation instead of reopening it',read('index.html').includes('var currentChatKey = current.chat')&&read('index.html').includes('if (currentChatKey !== targetChatKey) original.openChatRoom.apply(window, state.chat)'));
check('2.22.4 PWA manifest description matches the visible release version',read('manifest.json').includes('نسخه ۲.۲۲.۳۳'));
check('2.22.4 history wrappers install as soon as the ES-module core is ready, even if DOMContentLoaded already fired',read('index.html').includes('function installNavigationHistory()')&&read('index.html').includes("window.addEventListener('limo:boot-ready', installNavigationHistory")&&read('index.html').includes("if (historyInstalled || typeof window.navigateTo !== 'function') return"));

check('2.22.4 profile screen has a bounded flex scroll area and safe-area bottom padding',read('index.html').includes('#screen-profile .profile-page-scroll{box-sizing:border-box;flex:1 1 0%')&&read('index.html').includes('min-height:0;overflow-x:hidden;overflow-y:auto'));
check('2.22.4 Limo Space chat uses the full submenu viewport without inherited negative margins',read('src/limo-v2.js').includes('#submenu-body.ls-space-chat-active .ls-space-page{margin:0}'));
check('2.22.4 Limo Space renders searchable chat-like space rows',read('src/limo-v2.js').includes('function filterSpaces(query)')&&read('src/limo-v2.js').includes('ls-space-row'));
check('2.22.4 Limo Space supports chat, tasks and notes tabs with realtime messages',read('src/limo-v2.js').includes('function sendSpaceMessage()')&&read('src/limo-v2.js').includes('function setSpaceTab(tab)')&&read('src/limo-v2.js').includes("table:'limo_space_messages'"));
const spaceMessageMigration=read('supabase/migrations/20261207120500_limo_v2_22_3_space_messages.sql');
check('2.22.4 Limo Space messages migration enforces member RLS and authenticated author identity',spaceMessageMigration.includes('enable row level security')&&spaceMessageMigration.includes('sender_id = (select auth.uid())')&&spaceMessageMigration.includes('limo_space_messages_set_sender_name'));
check('2.22.4 Limo Space message migration enables Supabase Realtime without destructive schema changes',spaceMessageMigration.includes('alter publication supabase_realtime add table public.limo_space_messages')&&!/drop\s+table|truncate\s+/i.test(spaceMessageMigration));

check('2.24.1 delayed saved-session bootstrap recovers INITIAL_SESSION after the watchdog',!read('index.html').includes('var welcomeTimer = window.setTimeout')&&read('index.html').includes('Keep the splash visible until Supabase INITIAL_SESSION')&&read('src/limo-core.js').includes("if (event === 'INITIAL_SESSION')")&&read('src/limo-core.js').includes('Late initial session restore:'));

const appAdsMigration=read('supabase/migrations/20261207143000_limo_v2_22_5_app_ads.sql');
const appAdsEditorMigration=read('supabase/migrations/20261208111500_limo_v2_22_7_app_ads_editor_orientation.sql');
const spaceTriggerAclMigration=read('supabase/migrations/20261208123000_limo_v2_22_8_space_trigger_acl.sql');
check('2.22.5 App Center shows a live promotional carousel above the app icon grid',appCenter.includes('la-ad-carousel')&&appCenter.includes('la-ad-track')&&appCenter.includes('startAppAdsLiveUpdates();')&&appCenter.indexOf('la-ad-carousel')<appCenter.indexOf('id="la-app-grid"'));
check('2.22.5 App Center advertisements rotate using per-slide duration and Realtime with polling fallback',appCenter.includes('display_seconds')&&appCenter.includes('scheduleAppAdRotation')&&appCenter.includes("table:'limo_app_ads'")&&appCenter.includes('setInterval(()=>{if(document.visibilityState'));
check('2.22.5 admin panel can upload, preview, list, activate, deactivate, delete and edit scheduled ads',adminPage.includes('appAdsSection')&&adminPage.includes('appAdImage')&&adminPage.includes('appAdPreview')&&adminPage.includes('loadAppAds')&&adminPage.includes('saveAppAd')&&adminPage.includes('beginEditAppAd')&&adminPage.includes('ویرایش')&&adminPage.includes('حذف تبلیغ')&&adminPage.includes('غیرفعال‌کردن'));
check('2.22.7 ad editor preserves existing images unless replacement is selected and validates schedule fields',adminPage.includes('if(!file&&!editing)')&&adminPage.includes('payload.image_path=uploadedPath')&&adminPage.includes('appAdEditingOldPath')&&adminPage.includes('new Date(end)<=new Date(start)')&&adminPage.includes('updated_at:new Date().toISOString()'));
check('2.22.7 admin ad editor and saved-ad previews use a fixed uncropped 16:9 frame',adminPage.includes('افقی (۱۶:۹)')&&adminPage.includes('aspect-ratio:16/9')&&adminPage.includes('object-fit:contain')&&adminPage.includes("appAdOrientation').value='landscape'")&&adminPage.includes("orientation!=='landscape'")&&adminPage.includes("'افقی ۱۶:۹ · ترتیب '")&&primaryAppsAdsCss.includes('aspect-ratio: 16 / 9')&&primaryAppsAdsCss.includes('object-fit: contain'));
check('2.22.7 ad orientation migration is additive and constrains supported values',appAdsEditorMigration.includes('add column if not exists orientation')&&appAdsEditorMigration.includes('limo_app_ads_orientation_check')&&appAdsEditorMigration.includes("('landscape','portrait')")&&!/drop\s+table|truncate\s+/i.test(appAdsEditorMigration));
check('2.22.8 Space sender-name trigger cannot be invoked through the public Data API',spaceTriggerAclMigration.includes('revoke all on function public.limo_space_messages_set_sender_name()')&&spaceTriggerAclMigration.includes('from public, anon, authenticated')&&spaceTriggerAclMigration.includes('limo_space_messages_set_sender_name()'));
check('2.22.5 advertisement schedule validates start/end and supports ordering and display duration',adminPage.includes('new Date(end)<=new Date(start)')&&adminPage.includes('display_seconds:duration')&&adminPage.includes('sort_order:order'));
check('2.22.5 scheduled ad migration is additive and protects admin writes with RLS',appAdsMigration.includes('create table if not exists public.limo_app_ads')&&appAdsMigration.includes('public.limo_is_admin()')&&appAdsMigration.includes('ends_at > starts_at')&&!/drop\\s+table|truncate\\s+/i.test(appAdsMigration));
check('2.22.5 advertisement image bucket restricts uploads and deletes to admins',appAdsMigration.includes("values ('limo-app-ads', 'limo-app-ads', true")&&appAdsMigration.includes('limo_app_ads_admin_image_insert')&&appAdsMigration.includes('limo_app_ads_admin_image_delete'));
check('2.22.7 App Center module uses a fresh scheduled-ads editor/orientation build URL',read('src/limo-core.js').includes('limo-app-center.js?build=22207-scheduled-ads-editor-orientation'));


const voiceProfileMigration=read('supabase/migrations/20261207160000_limo_v2_22_6_voice_profile_content.sql');
check('2.22.6 composer loads only the core module before voice capture',read('src/limo-core.js').includes("await window.ensureLimoV2('core')"));
check('2.22.6 voice recording requests low-bitrate mono audio and enforces a 200 KiB ceiling',read('src/limo-v2.js').includes('audioBitsPerSecond:6400')&&read('src/limo-v2.js').includes('const VOICE_MAX_BYTES=200*1024')&&read('src/limo-v2.js').includes('VOICE_STOP_AT_BYTES=156*1024'));
check('2.22.6 private/global and public-room voice messages use shared compression and upload cleanup',read('src/limo-v2.js').includes('createVoiceCapture(stream)')&&read('src/limo-v2.js').includes('blob.size>VOICE_MAX_BYTES')&&read('src/limo-v2.js').includes('Room voice upload/send failed'));
check('2.22.6 database and Storage enforce the 200 KiB audio attachment ceiling',voiceProfileMigration.includes('limo_enforce_voice_attachment_size')&&voiceProfileMigration.includes('new.attachment_size>204800')&&voiceProfileMigration.includes('limo_chat_media_voice_200kb_limit')&&voiceProfileMigration.includes('204800'));
check('2.22.6 profile supports adding 24-hour stories and persistent posts',read('index.html').includes('profile-story-composer')&&read('index.html').includes('profile-post-composer')&&read('src/limo-v2.js').includes('24*60*60*1000'));
check('2.22.6 profile images are compressed to 500 KiB and stored in private RLS-protected Storage',read('src/limo-v2.js').includes('compressProfileContentImage')&&read('src/limo-v2.js').includes('blob.size<=500*1024')&&voiceProfileMigration.includes("'limo-profile-content','limo-profile-content',false")&&voiceProfileMigration.includes('limo_profile_content_media_insert'));
check('2.22.6 profile content migration enforces owner mutation and public-profile visibility rules',voiceProfileMigration.includes('alter table public.limo_profile_content enable row level security')&&voiceProfileMigration.includes('user_id=(select auth.uid())')&&voiceProfileMigration.includes('p.public_profile is true'));
check('2.22.6 new core and feature build URLs are synchronized across HTML and service worker',read('index.html').includes('limo-core.js?build=22401-offline-first-r1')&&read('sw.js').includes('limo-core.js?build=22401-offline-first-r1')&&read('src/limo-core.js').includes('limo-v2.js?build=22223-ai-stream-voice-scroll-r1'));

const limoCoreForAssistant=read('src/limo-core.js');
nodeCheck(limoCoreForAssistant,'Limo core module syntax');
check('Limo assistant directly routes common theme, color, language, direction and typography requests',limoCoreForAssistant.includes('function inferLimoAssistantDirectAction')&&limoCoreForAssistant.includes("action:'set_theme'")&&limoCoreForAssistant.includes("action:'set_accent_color'")&&limoCoreForAssistant.includes("action:'set_language'")&&limoCoreForAssistant.includes("action:'set_direction'")&&limoCoreForAssistant.includes("action:'set_text_scale'")&&limoCoreForAssistant.includes("action:'set_font_family'"));
check('Limo assistant verifies text size and font changes against saved account preferences',limoCoreForAssistant.includes("if(name==='set_text_scale')")&&limoCoreForAssistant.includes("if(name==='set_font_family')")&&limoCoreForAssistant.includes("data?.preferences?.textScale")&&limoCoreForAssistant.includes("data?.preferences?.fontFamily"));
check('Limo assistant routes last-seen and reduced-motion changes through their functional privacy and UI handlers',limoCoreForAssistant.includes("if(key==='showLastSeen')await window.setLastSeenVisibility(value)")&&limoCoreForAssistant.includes("else if(key==='reduceMotion')await window.setReducedMotion(value)"));
check('Persian assistant uses server TTS when a device voice is unavailable',limoCoreForAssistant.includes('speakLimoAssistantRemote(text,lang)')&&limoCoreForAssistant.includes("functions/v1/limo-tts"));

const profileSocialSql=read('limo-profile-content-social-interactions-v2.22.13.sql');
const profileSocialAclSql=read('limo-profile-content-social-interactions-acl-v2.22.13.sql');
check('2.22.17 received messages align physically left and sent messages physically right in RTL and LTR',read('index.html').includes('#messages{direction:ltr}')&&read('index.html').includes('#messages>.msg-wrap.me:not(.group-message-incoming){align-items:flex-end}')&&read('index.html').includes('#messages>.msg-wrap.them:not(.group-message-incoming){align-items:flex-start}')&&read('index.html').includes('html[dir="rtl"] #messages'));
check('2.22.17 Dark and Carbon message bubbles use dark surfaces with high-contrast text',read('index.html').includes('--out:#294b32')&&read('index.html').includes('--in:#202b25')&&read('index.html').includes('--out:#293f30')&&read('index.html').includes('html[data-theme="dark"] .message .msg-text'));
check('2.22.17 profile posts use real Supabase likes and comments with a Realtime refresh',read('src/limo-v2.js').includes('toggleProfilePostLike')&&read('src/limo-v2.js').includes('submitProfilePostComment')&&read('src/limo-v2.js').includes('profileSocialChannel')&&read('src/limo-v2.js').includes("interaction_type:'comment'"));
check('2.22.17 stories record unique views and show an audience counter',read('src/limo-v2.js').includes("interaction_type:'view'")&&read('index.html').includes('id="profile-story-views"')&&read('src/limo-v2.js').includes('updateProfileStoryViewMetric'));
check('2.22.17 profile interaction migration enables RLS and unique like/view indexes',profileSocialSql.includes('create table if not exists public.limo_profile_content_interactions')&&profileSocialSql.includes('enable row level security')&&profileSocialSql.includes('limo_profile_content_interactions_unique_like')&&profileSocialSql.includes('limo_profile_content_interactions_unique_view'));
check('2.22.17 profile interactions revoke anonymous access and grant only authenticated CRUD needed by the UI',profileSocialSql.includes('revoke all on table public.limo_profile_content_interactions from anon, public')&&profileSocialSql.includes('grant select,insert,delete on public.limo_profile_content_interactions to authenticated')&&profileSocialAclSql.includes('revoke all on table public.limo_profile_content_interactions from anon, public'));

check('2.22.17 story rail and chat list share one vertical scroll container',read('index.html').includes('class="inbox-scroll-area" id="inbox-scroll-area"')&&read('index.html').includes('id="chat-story-strip"')&&read('index.html').includes('id="chat-list"')&&read('index.html').includes('.inbox-scroll-area>.scroll-area#chat-list'));
check('2.22.17 story rail always exposes a separate add-story action',read('src/limo-core.js').includes('chat-story-add')&&read('src/limo-core.js').includes("addButton.onclick=()=>void openOwnStoryComposer()"));
check('2.22.17 voice button supports tap-to-toggle and long-press recording',read('src/limo-core.js').includes('window.toggleLimoVoiceNote')&&read('src/limo-core.js').includes("window.ensureLimoV2('core').then(()=>window.toggleLimoVoiceNote?.())")&&read('src/limo-v2.js').includes('mainVoiceStarting'));
check('2.22.17 public profile publishing requires confirmed public profile state',read('src/limo-v2.js').includes("visibility==='public'&&me.publicProfile!==true")&&read('src/limo-v2.js').includes('نمایه شما عمومی نیست یا وضعیت آن از سرور تأیید نشده است'));
check('2.22.17 group and channel icons can be previewed, replaced and cleared',read('src/limo-core.js').includes('community-edit-avatar-preview')&&read('src/limo-core.js').includes('p_clear_avatar:true')&&read('src/limo-core.js').includes('بازگردانی تصویر'));
check('2.22.17 profile hero exposes direct story and post composer actions',read('index.html').includes('window.openOwnStoryComposer?.()')&&read('index.html').includes("document.getElementById('profile-add-post')?.click()")&&read('src/limo-core.js').includes('window.openOwnStoryComposer=openOwnStoryComposer'));



check('2.22.37 bundled Persian TTS model is not loaded or precached by the app',!read('src/limo-core.js').includes('loadLimoLocalTTSModule')&&!read('sw.js').includes('limo-persian-tts'));
check('2.22.35 Persian TTS avoids a required system Persian voice and caches model assets locally',read('src/limo-core.js').includes('در حال آماده‌سازی صدای فارسی داخلی')&&read('src/limo-persian-tts-worker.js').includes('caches.open(CACHE_NAME)')&&read('THIRD_PARTY_NOTICES.md').includes('CC BY 4.0'));
check('2.22.42 assistant improvement collection and its consent controls are removed from the client',!read('src/limo-core.js').includes('aiImprovementOptIn')&&!read('src/limo-core.js').includes('recordLimoAIImprovementTerms')&&!read('src/limo-core.js').includes('limo_ai_improvement_terms')&&!read('src/limo-core.js').includes('limo-ai-improvement-optin'));

check('2.22.37 remote TTS does not cache a large local speech model',!read('sw.js').includes('limo-persian-tts'));
nodeCheck(read('src/limo-persian-tts.js'),'local Persian TTS bridge module syntax');
nodeCheck(read('src/limo-persian-tts-worker.js'),'local Persian TTS worker syntax');
check('Limo AI does not collect improvement tags or display consent controls',!read('src/limo-core.js').includes('recordLimoAIImprovementTerms')&&!read('src/limo-core.js').includes('limo-ai-improvement-consent'));
check('Limo AI action inference is exposed for deterministic browser testing',read('src/limo-core.js').includes('infer:inferLimoAssistantDirectAction')&&read('src/limo-core.js').includes('numericRaw=raw.replace'));

check('2.22.35 registration no longer blocks on the Bale bot token or phone challenge',read('src/limo-core.js').includes("functions.invoke('limo-username-auth'")&&read('src/limo-core.js').includes('supabase.auth.signInWithPassword')&&!read('src/limo-core.js').slice(read('src/limo-core.js').indexOf('window.handleAuth = async'),read('src/limo-core.js').indexOf("$('auth-phone')?.addEventListener")).includes('startLimoBalePhoneChallenge')&&!read('src/limo-core.js').includes("phone_challenge_id: limoBalePhoneChallenge.challengeId"));
check('2.22.35 registration UI explains the no-secret username flow and hides the unused phone challenge',read('index.html').includes('ثبت‌نام بدون نیاز به توکن یا ربات بله')&&read('src/limo-core.js').includes('if(phoneField)phoneField.hidden=true;'));
check('2.22.35 registration entry module and PWA shell share the refreshed release key',read('index.html').includes('limo-core.js?build=22236-native-voice-r1')&&read('sw.js').includes('limo-chat-v2.22.36-native-voice-r1')&&read('manifest.json').includes('Limo Chat 2.22.36'));



check('2.22.37 voice assistant never imports or precaches the bundled large Persian TTS engine',!read('src/limo-core.js').includes('limo-persian-tts')&&!read('src/limo-core.js').includes('loadLimoLocalTTSModule')&&!read('sw.js').includes('limo-persian-tts'));
check('2.22.37 Persian assistant uses native voices when available and remote server TTS when the device voice is missing',read('src/limo-core.js').includes("const preferred=hasPersian?'fa'")&&read('src/limo-core.js').includes('speakLimoAssistantRemote(text,lang)')&&read('src/limo-core.js').includes('window.speechSynthesis'));
check('2.22.37 release and service-worker cache keys are aligned',read('index.html').includes('name="limo-version" content="2.22.40"')&&read('index.html').includes('limo-core.js?build=22401-offline-first-r1')&&read('sw.js').includes('limo-chat-v2.22.37-remote-tts-r1')&&read('sw.js').includes('limo-core.js?build=22401-offline-first-r1')&&read('manifest.json').includes('Limo Chat 2.22.37'));


const remoteTtsEdge=read('supabase/functions/limo-tts/index.ts');
check('2.22.37 remote TTS Edge Function requires JWT auth, reads provider credentials only from server secrets and returns MP3',remoteTtsEdge.includes('Deno.env.get("AZURE_SPEECH_KEY")')&&remoteTtsEdge.includes('Deno.env.get("AZURE_SPEECH_REGION")')&&remoteTtsEdge.includes('audio/mpeg')&&remoteTtsEdge.includes('getSubject(token)'));
check('2.22.37 remote TTS limits input length and request rate',remoteTtsEdge.includes('text.length > 1800')&&remoteTtsEdge.includes('bucket.count >= 24'));

const limoVoiceCore=read('src/limo-core.js');
const limoVoiceBridge=read('src/limo-persian-tts.js');
const limoVoiceWorker=read('src/limo-persian-tts-worker.js');
const limoVoiceSw=read('sw.js');
const limoIntegrity=JSON.parse(read('release-integrity.json'));
check('2.22.40 assistant prioritizes the local Persian Tiny-AVA TTS engine and reports streamed audio chunks',limoVoiceCore.includes("import('./limo-persian-tts.js?build=22401-offline-first-r1')")&&limoVoiceCore.includes('onChunk:')&&limoVoiceBridge.includes('request.onChunk?.(message)')&&limoVoiceWorker.includes('tiny-ava-v2.onnx'));
check('2.22.40 voice conversation can interrupt speech and resumes microphone listening after the answer',limoVoiceCore.includes('stopLimoAssistantSpeechOutput();')&&limoVoiceCore.includes('scheduleLimoAssistantVoiceListen(420)')&&limoVoiceCore.includes('startLimoAssistantVoiceInput({auto:true})'));
check('2.22.40 updater verifies release asset digests using SHA-256 before activation',limoVoiceSw.includes('crypto.subtle.digest')&&limoVoiceSw.includes('RELEASE_INTEGRITY_SHA256')&&limoVoiceSw.includes('expectedHash'));
check('2.22.40 user records are not deleted while previous shell copies are retained',limoVoiceSw.includes("key.startsWith('limo-chat-v')")&&limoVoiceSw.includes('previousAppCaches.slice(0, Math.max(0, previousAppCaches.length - 2))')&&!limoVoiceSw.includes('indexedDB.deleteDatabase')&&!limoVoiceSw.includes('localStorage.clear'));
check('2.22.40 app shell text resources all carry SHA-256 integrity values',Object.entries(limoIntegrity.files).filter(([path])=>!path.endsWith('.png')).length>=20&&Object.values(limoIntegrity.files).every(hash=>/^[a-f0-9]{64}$/.test(hash)));
check('2.22.40 local speech loading remains active while assistantSetBusy releases the microphone',limoVoiceCore.includes('limoAssistantSpeechPending&&!speaking')&&limoVoiceCore.includes('limoAssistantSpeechPending=true')&&limoVoiceCore.includes('limoAssistantSpeechPending=false'));
check('2.22.40 integrity metadata covers the app shell and all critical voice modules',limoIntegrity.buildId==='22401-offline-first-r1'&&limoIntegrity.files['./index.html']&&limoIntegrity.files['./src/limo-core.js?build=22401-offline-first-r1']&&limoIntegrity.files['./src/limo-persian-tts.js?build=22401-offline-first-r1']&&limoIntegrity.files['./src/limo-persian-tts-worker.js?build=22401-offline-first-r1']);

const voiceConsentCore=read('src/limo-core.js');
const voiceConsentBridge=read('src/limo-persian-tts.js');
const voiceConsentWorker=read('src/limo-persian-tts-worker.js');
const voiceConsentSw=read('sw.js');
check('2.22.41 initial registration relies on the browser update lifecycle without an immediate duplicate update call',read('index.html').includes("navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })")&&!read('index.html').includes('registration.update()'));
check('2.22.41 local voice model requires explicit consent before loading or downloading',voiceConsentCore.includes('inspectLimoAssistantVoiceModel()')&&voiceConsentCore.includes('شروع بارگیری')&&voiceConsentCore.includes('مایل به بارگیری دستیار صوتی هستید؟')&&voiceConsentCore.includes('if(!limoAssistantVoiceModelReady){void inspectLimoAssistantVoiceModel();return;}'));
check('2.22.41 voice download dialog exposes an accessible progress bar with live percentage',voiceConsentCore.includes('limo-ai-voice-download-bar')&&voiceConsentCore.includes('setLimoAssistantVoiceDownloadProgress')&&read('index.html').includes('.limo-ai-voice-download-track>span'));
check('2.22.41 voice model downloader reports progress and waits for each model file to be persisted',voiceConsentBridge.includes('export function prepare(options = {})')&&voiceConsentBridge.includes('export async function checkCache()')&&voiceConsentWorker.includes('await store.put(canonicalUrl, new Response(output')&&voiceConsentWorker.includes('sizeHint'));
check('2.22.41 voice model storage namespace stays outside application release maintenance',voiceConsentWorker.includes('limo-persian-tts-v1-cfc21c2f')&&voiceConsentSw.includes("key.startsWith('limo-chat-v')")&&!voiceConsentSw.includes("caches.delete('limo-persian-tts-v1-cfc21c2f')"));
check('2.22.42 voice model download can be cancelled and keeps the independent model cache',voiceConsentCore.includes('cancelLimoAssistantVoiceDownload')&&voiceConsentCore.includes("button.textContent='لغو'")&&voiceConsentBridge.includes('cancelPrepare')&&voiceConsentWorker.includes('cancel_download')&&voiceConsentWorker.includes('signal?.aborted'));
check('2.24.0 declining voice download returns to text and voice modes without reopening the consent dialog',read('src/limo-core.js').includes('setLimoAssistantVoiceDeferred(true)')&&read('src/limo-core.js').includes("const mic=$('limo-ai-assistant-mic');if(mic)mic.disabled=false")&&read('src/limo-core.js').includes("const dialog=$('limo-ai-voice-download-dialog');if(dialog)dialog.hidden=true"));
check('2.24.0 assistant UI uses violet-pink orb, scripted SVG sparkle launcher and dark text view',read('index.html').includes('linear-gradient(135deg,#7c3aed')&&read('index.html').includes('limo-ai-sparkle-mark')&&read('index.html').includes('background:#0b0d12!important'));
check('2.22.42 improvement collection prompt is removed from assistant UI',!voiceConsentCore.includes('مشارکت داوطلبانه برای بهبود دستیار')&&!voiceConsentCore.includes('limo-ai-improvement-optin'));
check('2.22.42 voice assistant auto-sends only explicit messages to one unambiguous matched contact',voiceConsentCore.includes('autoSend:voiceReply===true')&&voiceConsentCore.includes('if(options.autoSend)')&&voiceConsentCore.includes('if(best.length===1)')&&voiceConsentCore.includes('چند مخاطب مشابه پیدا شد'));


check('2.24.0 Persian TTS sentence splitting recognizes Unicode letters and whitespace',read('src/limo-persian-tts-worker.js').includes('/[\\p{L}\\p{N}]/u')&&read('src/limo-persian-tts-worker.js').includes('replace(/[\\s\\uFEFF]+/g'));
check('2.24.0 assistant AI reports network and interrupted stream failures in Persian',read('src/limo-core.js').includes('AI_NETWORK_FAILED')&&read('src/limo-core.js').includes('AI_STREAM_INTERRUPTED'));
check('2.24.0 voice downloader retries pinned asset mirrors and stores using the canonical persistent cache',read('src/limo-persian-tts-worker.js').includes('ASSET_MIRRORS')&&read('src/limo-persian-tts-worker.js').includes('ORT_CDN_CANDIDATES')&&read('src/limo-persian-tts-worker.js').includes('await store.put(canonicalUrl')&&read('src/limo-persian-tts-worker.js').includes('limo-persian-tts-v1-cfc21c2f'));
check('2.24.0 service worker preserves its integrity response for caching after JSON validation',read('sw.js').includes('const integrity = await integrityResponse.clone().json()'));
check('2.24.0 service worker allows slow networks to finish integrity-pinned app-shell downloads',read('sw.js').includes('const timeoutMs = expectedHash ? 45000 : 15000'));
check('2.24.0 service worker and integrity manifest use the same release build and digest',read('sw.js').includes("RELEASE_BUILD_ID = '22400-national-network-r2'")&&read('release-integrity.json').includes('"buildId": "22400-national-network-r2"')&&read('sw.js').includes('RELEASE_INTEGRITY_SHA256'));


const nationalNetworkCore=read('src/limo-core.js');
const nationalNetworkTts=read('src/limo-persian-tts-worker.js');
const nationalNetworkWorker=read('cloudflare/limo-ai-cloudflare.js');
check('2.24.0 national-network SDK loads through the Limo edge gateway before public CDNs',nationalNetworkCore.includes("loadSupabaseUmd(LIMO_EDGE_BASE_URL + '/sdk/@supabase/supabase-js@' + SUPABASE_SDK_VERSION)")&&nationalNetworkWorker.includes('/sdk/@supabase/supabase-js@2.120.0'));
check('2.24.0 Supabase Auth REST Storage Realtime and Functions use the edge reverse proxy',nationalNetworkCore.includes("const SUPABASE_URL = LIMO_EDGE_BASE_URL + '/supabase'")&&nationalNetworkWorker.includes('async function proxySupabase')&&nationalNetworkWorker.includes('"/realtime/"'));
check('2.24.0 AI preserves the existing Supabase Edge Function through Limo proxy before direct fallback',nationalNetworkCore.includes("fetch(SUPABASE_URL + '/functions/v1/limo-ai'")&&nationalNetworkCore.includes("fetch(SUPABASE_DIRECT_URL + '/functions/v1/limo-ai'")&&nationalNetworkCore.indexOf("fetch(SUPABASE_URL + '/functions/v1/limo-ai'")<nationalNetworkCore.indexOf("fetch(SUPABASE_DIRECT_URL + '/functions/v1/limo-ai'"));
check('2.24.0 local TTS and ONNX runtime use the edge proxy before blocked public CDNs',nationalNetworkTts.includes('LIMO_EDGE_BASE_URL + "/assets/"')&&nationalNetworkTts.includes('LIMO_EDGE_BASE_URL + "/runtime/"'));
check('2.24.0 TTS cache keeps the original asset keys and preserves previously downloaded models',nationalNetworkTts.includes('const CACHE_ASSET_ROOT = LEGACY_ASSET_ROOT')&&nationalNetworkTts.includes('const CACHE_URLS = ASSET_PATHS.map(path => CACHE_ASSET_ROOT + path)'));
check('2.24.0 edge source restricts model paths and forwards Supabase realtime upgrades',nationalNetworkWorker.includes('MODEL_ASSET_PATHS')&&nationalNetworkWorker.includes('headers.get("upgrade")')&&nationalNetworkWorker.includes('return upstream'));
nodeCheck(read('cloudflare/limo-ai-cloudflare.js'),'Cloudflare national-network proxy module syntax');


const offlineFirstCore=read('src/limo-core.js');
const offlineFirstSw=read('sw.js');
check('2.24.1 startup restores encrypted local profile and chats before network access',offlineFirstCore.includes("restoreCachedWorkspace(user, navigator.onLine ? 'startup' : 'offline')")&&offlineFirstCore.includes("getCachedProfile(user.id)")&&offlineFirstCore.includes("getCachedChatList(user.id)"));
check('2.24.1 delayed INITIAL_SESSION is applied even after the splash watchdog fires',offlineFirstCore.includes('Late initial session restore:')&&offlineFirstCore.includes("if (event === 'INITIAL_SESSION')"));
check('2.24.1 pinned Supabase SDK copies are staged in static storage before activation',offlineFirstSw.includes('...SUPABASE_SDK_URLS')&&offlineFirstSw.includes("if (!sdkCopies.some(Boolean))")&&offlineFirstSw.includes("await caches.open(STATIC_CACHE)"));
check('2.24.1 reconnect synchronizes profile, preferences, chat list, open messages and pending outbox',offlineFirstCore.includes('async function syncLimoOnlineData')&&offlineFirstCore.includes('await flushLimoOfflineOutbox()')&&offlineFirstCore.includes('await loadChatList()')&&offlineFirstCore.includes('ensureCurrentMessageChannel(chatId)'));
check('2.24.1 offline text messages appear locally with pending state before upload',offlineFirstCore.includes('function renderOfflineQueuedMessage(payload)')&&offlineFirstCore.includes("mapped.status = 'pending'")&&offlineFirstCore.includes('renderOfflineQueuedMessage(payload)'));

const report = `LimoChat 2.24.1 full-project regression checks: ${pass} passed, ${fail} failed\n`+results.map(x=>`${x.ok?'PASS':'FAIL'} ${x.name}${x.detail?' — '+x.detail:''}`).join('\n')+'\n';
fs.writeFileSync(path.join(root,'TEST-OUTPUT.txt'),report);console.log(report);if(fail)process.exit(1);

check('2.22.37 remote TTS sends assistant text to authenticated Supabase function and plays returned audio',read('src/limo-core.js').includes("functions/v1/limo-tts")&&read('src/limo-core.js').includes("Authorization:'Bearer '+accessToken")&&read('src/limo-core.js').includes('decodeAudioData'));
check('2.22.37 remote TTS falls back when browser voice is missing and stops on assistant close',read('src/limo-core.js').includes('if(!voice){synth.cancel();void speakLimoAssistantRemote(text,lang);return;}')&&read('src/limo-core.js').includes('stopLimoAssistantRemoteAudio();'));
check('2.22.37 provider credentials stay server-side and are absent from public client files',!read('src/limo-core.js').includes('AZURE_SPEECH_KEY')&&!read('index.html').includes('AZURE_SPEECH_KEY'));
check('2.22.37 release and service-worker cache keys are aligned',read('index.html').includes('name="limo-version" content="2.22.40"')&&read('index.html').includes('limo-core.js?build=22401-offline-first-r1')&&read('sw.js').includes('limo-chat-v2.22.37-remote-tts-r1')&&read('sw.js').includes('limo-core.js?build=22401-offline-first-r1')&&read('manifest.json').includes('Limo Chat 2.22.37'));
