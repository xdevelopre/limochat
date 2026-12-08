// Supabase Edge Function: limo-push
// Deploy as supabase/functions/limo-push/index.ts.
// Secrets: SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY,
// VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (mailto:...)
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const ALLOWED_ORIGIN = 'https://xdevelopre.github.io';
const APP_URL = Deno.env.get('LIMO_APP_URL') || 'https://xdevelopre.github.io/limochat/';
const corsHeaders = {
  'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Vary': 'Origin',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
});
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  const origin = req.headers.get('Origin');
  if (origin && origin !== ALLOWED_ORIGIN) return json({ error: 'Origin not allowed' }, 403);
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  try {
    const authHeader = req.headers.get('Authorization') || '';
    if (!authHeader.startsWith('Bearer ')) return json({ error: 'Unauthorized' }, 401);
    const url = Deno.env.get('SUPABASE_URL');
    const anon = Deno.env.get('SUPABASE_ANON_KEY');
    const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    const vapidPublic = Deno.env.get('VAPID_PUBLIC_KEY');
    const vapidPrivate = Deno.env.get('VAPID_PRIVATE_KEY');
    const vapidSubject = Deno.env.get('VAPID_SUBJECT') || 'mailto:admin@xdevelopre.github.io';
    if (!url || !anon || !service) return json({ error: 'Supabase server configuration missing' }, 500);

    const userClient = createClient(url, anon, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: authData, error: authError } = await userClient.auth.getUser();
    const user = authData?.user;
    if (authError || !user) return json({ error: 'Unauthorized' }, 401);

    const body = await req.json().catch(() => ({}));
    if (body.action === 'config') {
      if (!vapidPublic || !vapidPrivate) return json({ error: 'VAPID keys are not configured' }, 503);
      return json({ publicKey: vapidPublic });
    }
    if (body.action !== 'send') return json({ error: 'Unsupported action' }, 400);
    if (!vapidPublic || !vapidPrivate) return json({ error: 'VAPID keys are not configured' }, 503);
    const messageId = String(body.message_id || '');
    const table = String(body.table || '');
    if (!uuidPattern.test(messageId) || !['messages', 'global_messages'].includes(table)) {
      return json({ error: 'Invalid message reference' }, 400);
    }

    // Read the exact message as the caller. This prevents using the function as a push relay.
    const { data: message, error: messageError } = await userClient.from(table)
      .select('id,sender_id,sender_name,chat_id,text,attachment_type,attachment_name,attachment_path,image_path,created_at')
      .eq('id', messageId).maybeSingle();
    if (messageError || !message) return json({ error: 'Message not found or not visible' }, 404);
    if (message.sender_id !== user.id) return json({ error: 'Only the message author can request delivery' }, 403);

    const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
    let recipientIds: string[] = [];
    let chatDetails: { name?: string; chat_type?: string; avatar_path?: string | null } | null = null;
    if (table === 'messages') {
      if (!message.chat_id || !uuidPattern.test(message.chat_id)) return json({ error: 'Invalid chat reference' }, 400);
      const [{ data: members, error: membersError }, { data: details, error: detailsError }] = await Promise.all([
        admin.from('chat_members').select('user_id').eq('chat_id', message.chat_id).neq('user_id', user.id),
        admin.from('chats').select('name,chat_type,avatar_path').eq('id', message.chat_id).maybeSingle(),
      ]);
      if (membersError) throw membersError;
      if (detailsError) throw detailsError;
      chatDetails = details;
      recipientIds = [...new Set((members || []).map((row: { user_id: string }) => row.user_id).filter(Boolean))];
    } else {
      // Global messages are broadcast only to users who explicitly enabled Push and registered a device.
      const { data: subscribers, error: subscribersError } = await admin.from('push_subscriptions')
        .select('user_id').neq('user_id', user.id).limit(1000);
      if (subscribersError) throw subscribersError;
      recipientIds = [...new Set((subscribers || []).map((row: { user_id: string }) => row.user_id).filter(Boolean))];
    }
    if (!recipientIds.length) return json({ ok: true, delivered: 0, reason: 'No subscribed recipients' });

    const [{ data: profile }, { data: subscriptions, error: subscriptionsError }, { data: preferences }, { data: chatStates, error: chatStatesError }] = await Promise.all([
      admin.from('profiles').select('display_name,username,avatar_url').eq('id', user.id).maybeSingle(),
      admin.from('push_subscriptions').select('id,user_id,endpoint,p256dh,auth').in('user_id', recipientIds).limit(2000),
      admin.from('user_settings').select('user_id,preferences').in('user_id', recipientIds),
      table === 'messages'
        ? admin.from('chat_states').select('user_id,muted').in('user_id', recipientIds).eq('chat_key', message.chat_id)
        : Promise.resolve({ data: [], error: null }),
    ]);
    if (subscriptionsError) throw subscriptionsError;
    if (chatStatesError) throw chatStatesError;

    const names = profile?.display_name || profile?.username || 'کاربر لیمو';
    const anonymous = (message as Record<string, unknown>).sender_name === 'کاربر ناشناس';
    const communityChat = chatDetails?.chat_type === 'group' || chatDetails?.chat_type === 'channel';
    const title = communityChat ? (chatDetails?.name || 'گفتگوی لیمو') : (anonymous ? 'کاربر ناشناس' : names);
    let chatIcon = '';
    if (chatDetails?.avatar_path) {
      const signed = await admin.storage.from('chat-media').createSignedUrl(chatDetails.avatar_path, 3600);
      if (!signed.error) chatIcon = signed.data?.signedUrl || '';
    }
    const attachment = message.attachment_type === 'audio' ? 'پیام صوتی' :
      message.attachment_type === 'video' ? 'ویدئو' :
      (message.attachment_type === 'image' || message.image_path) ? 'تصویر' :
      (message.attachment_type === 'file' || message.attachment_path) ? `فایل: ${String(message.attachment_name || 'پیوست')}` : '';
    const content = String(message.text || attachment || 'پیام جدید دریافت شد').slice(0, 180);
    const prefByUser = new Map((preferences || []).map((row: { user_id: string; preferences: Record<string, unknown> }) => [row.user_id, row.preferences || {}]));
    const mutedUserIds = new Set((chatStates || []).filter((row: { muted?: boolean }) => row.muted === true).map((row: { user_id: string }) => row.user_id));
    webpush.setVapidDetails(vapidSubject, vapidPublic, vapidPrivate);
    const subscriptionByUser = new Map<string, unknown[]>();
    for (const sub of subscriptions || []) {
      const list = subscriptionByUser.get(sub.user_id) || [];
      list.push(sub); subscriptionByUser.set(sub.user_id, list);
    }
    let delivered = 0; let removed = 0;
    const jobs: Promise<unknown>[] = [];
    for (const [recipientId, list] of subscriptionByUser) {
      const prefs = prefByUser.get(recipientId) as Record<string, unknown> | undefined;
      if (prefs?.pushNotifications === false || mutedUserIds.has(recipientId)) continue;
      const preview = prefs?.notificationPreview === false ? 'پیام جدید دریافت شد' : (communityChat ? (anonymous ? 'کاربر ناشناس' : names) + ': ' + content : content);
      for (const raw of list) {
        const sub = raw as { id: string; endpoint: string; p256dh: string; auth: string };
        const payload = JSON.stringify({
          title: title,
          body: preview,
          icon: (!anonymous && typeof profile?.avatar_url === 'string' && /^https:\/\//i.test(profile.avatar_url)) ? profile.avatar_url : `${APP_URL.replace(/\/$/, '')}/icon-192.png`,
          url: (() => { const target = new URL(APP_URL); target.searchParams.set('chat', message.chat_id || 'global'); target.searchParams.set('message', message.id); return target.href; })(),
          tag: `limo-${message.id}`,
        });
        jobs.push(webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, payload, { TTL: 3600, urgency: 'normal' })
          .then(() => { delivered++; })
          .catch(async (error: { statusCode?: number }) => {
            if (error?.statusCode === 404 || error?.statusCode === 410) {
              await admin.from('push_subscriptions').delete().eq('id', sub.id);
              removed++;
            }
          }));
      }
    }
    await Promise.all(jobs);
    return json({ ok: true, delivered, removed });
  } catch (error) {
    console.error('limo-push:', error);
    return json({ error: error instanceof Error ? error.message : 'Internal error' }, 500);
  }
});
