const PAGE_SIZE = 250;
const TABLE = 'limo_client_logs';

function byId(id) { return document.getElementById(id); }
function formatTime(value) {
  try { return value ? new Date(value).toLocaleString('fa-IR') : '—'; } catch (_) { return String(value || '—'); }
}
function csvCell(value) {
  const text = value == null ? '' : (typeof value === 'object' ? JSON.stringify(value) : String(value));
  return '"' + text.replace(/"/g, '""').replace(/\r?\n/g, ' ') + '"';
}
async function copyText(value) {
  const text = String(value == null ? '' : value);
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (_) {}
  const area = document.createElement('textarea');
  area.value = text;
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.append(area);
  area.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch (_) {}
  area.remove();
  return ok;
}
function downloadFile(filename, content, type) {
  const blob = new Blob([content], { type: type + ';charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
}
function safeFileDate() {
  return new Date().toISOString().replace(/[:.]/g, '-');
}

export function mountLimoAdminLogs(options = {}) {
  if (window.__limoAdminLogsMounted) return window.__limoAdminLogsMounted;
  const db = options.db;
  const getAdmin = typeof options.getAdmin === 'function' ? options.getAdmin : function () { return null; };
  const statusEl = byId('logsStatus');
  const body = byId('logsTable');
  const countEl = byId('logsCount');
  const moreButton = byId('logsLoadMoreBtn');
  const detailEl = byId('logsDetail');
  const copySelectedButton = byId('logsCopySelectedBtn');
  let rows = [];
  let offset = 0;
  let selected = null;
  let loading = false;
  let hasMore = true;

  function setStatus(message, kind) {
    if (!statusEl) return;
    statusEl.className = 'status' + (kind ? ' ' + kind : '');
    statusEl.textContent = message;
  }
  function currentFilters() {
    return {
      level: byId('logsLevel')?.value || 'all',
      module: (byId('logsModule')?.value || '').trim().slice(0, 80),
      search: (byId('logsSearch')?.value || '').trim().slice(0, 120)
    };
  }
  function buildQuery() {
    const filter = currentFilters();
    let query = db.from(TABLE).select('id,created_at,user_id,level,category,module,message,details,app_version,build_id,page,user_agent');
    if (filter.level !== 'all') query = query.eq('level', filter.level);
    if (filter.module) query = query.ilike('module', '%' + filter.module.replace(/[%_,()]/g, '') + '%');
    if (filter.search) query = query.ilike('message', '%' + filter.search.replace(/[%_,()]/g, '') + '%');
    return query.order('created_at', { ascending: false }).order('id', { ascending: false });
  }
  function selectLog(row) {
    selected = row;
    if (detailEl) detailEl.textContent = JSON.stringify(row, null, 2);
    if (copySelectedButton) copySelectedButton.disabled = !row;
  }
  function render() {
    if (!body) return;
    body.replaceChildren();
    rows.forEach(row => {
      const tr = document.createElement('tr');
      tr.tabIndex = 0;
      tr.style.cursor = 'pointer';
      const values = [
        formatTime(row.created_at),
        row.level === 'error' ? 'خطا' : row.level === 'warn' ? 'هشدار' : 'اطلاعات',
        row.category,
        row.module,
        row.message
      ];
      values.forEach((value, index) => {
        const td = document.createElement('td');
        td.textContent = String(value == null ? '' : value);
        if (index === 4) td.style.maxWidth = '430px';
        tr.append(td);
      });
      tr.addEventListener('click', () => selectLog(row));
      tr.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          selectLog(row);
        }
      });
      body.append(tr);
    });
    if (countEl) countEl.textContent = rows.length.toLocaleString('fa-IR');
    if (moreButton) moreButton.disabled = loading || !hasMore;
  }
  async function load(reset = false) {
    if (loading) return;
    const owner = getAdmin();
    if (!owner || !owner.id) {
      setStatus('نشست مدیر تأیید نشده است.', 'error');
      return;
    }
    loading = true;
    if (reset) {
      rows = [];
      offset = 0;
      hasMore = true;
      selectLog(null);
    }
    render();
    setStatus('در حال دریافت لاگ‌ها از دیتابیس…');
    try {
      const { data: sessionData, error: sessionError } = await db.auth.getSession();
      if (sessionError) throw sessionError;
      if (sessionData.session?.user?.id !== owner.id) throw new Error('نشست مدیر تغییر کرده است؛ دوباره وارد شوید.');
      const { data, error } = await buildQuery().range(offset, offset + PAGE_SIZE - 1);
      if (error) throw error;
      const batch = data || [];
      rows = rows.concat(batch);
      offset += batch.length;
      hasMore = batch.length === PAGE_SIZE;
      render();
      setStatus(rows.length.toLocaleString('fa-IR') + ' لاگ بارگذاری شد.' + (hasMore ? ' برای موارد قدیمی‌تر «بارگذاری بیشتر» را بزنید.' : ''), 'success');
    } catch (error) {
      setStatus('دریافت لاگ ناموفق بود: ' + (error?.message || String(error)), 'error');
    } finally {
      loading = false;
      render();
    }
  }
  async function loadAllForExport() {
    const owner = getAdmin();
    if (!owner || !owner.id) throw new Error('نشست مدیر تأیید نشده است.');
    const { data: sessionData, error: sessionError } = await db.auth.getSession();
    if (sessionError) throw sessionError;
    if (sessionData.session?.user?.id !== owner.id) throw new Error('نشست مدیر معتبر نیست.');
    const all = [];
    const limit = 1000;
    for (let start = 0; start < 10000; start += limit) {
      const { data, error } = await buildQuery().range(start, start + limit - 1);
      if (error) throw error;
      const batch = data || [];
      all.push(...batch);
      if (batch.length < limit) break;
    }
    return all;
  }
  function exportRows(data, format) {
    const name = 'limo-client-logs-' + safeFileDate();
    if (format === 'csv') {
      const fields = ['id','created_at','user_id','level','category','module','message','details','app_version','build_id','page','user_agent'];
      const csv = [fields.map(csvCell).join(',')].concat(data.map(row => fields.map(field => csvCell(row[field])).join(','))).join('\r\n');
      downloadFile(name + '.csv', '\uFEFF' + csv, 'text/csv');
    } else {
      downloadFile(name + '.json', JSON.stringify({ exported_at: new Date().toISOString(), count: data.length, logs: data }, null, 2), 'application/json');
    }
  }
  async function runExport(format, all) {
    const buttons = [byId('logsDownloadJsonBtn'), byId('logsDownloadCsvBtn'), byId('logsDownloadAllBtn')].filter(Boolean);
    buttons.forEach(button => button.disabled = true);
    try {
      if (all) {
        setStatus('در حال دریافت لاگ‌ها برای خروجی کامل (حداکثر ۱۰٬۰۰۰ مورد)…');
        const result = await loadAllForExport();
        exportRows(result, format || 'json');
        setStatus(result.length.toLocaleString('fa-IR') + ' لاگ دریافت و فایل خروجی آماده شد.', 'success');
      } else {
        if (!rows.length) throw new Error('ابتدا لاگ‌ها را بارگذاری کنید.');
        exportRows(rows, format);
        setStatus('فایل خروجی لاگ‌های بارگذاری‌شده آماده شد.', 'success');
      }
    } catch (error) {
      setStatus('خروجی گرفتن ناموفق بود: ' + (error?.message || String(error)), 'error');
    } finally {
      buttons.forEach(button => button.disabled = false);
    }
  }
  byId('logsRefreshBtn')?.addEventListener('click', () => void load(true));
  byId('logsLevel')?.addEventListener('change', () => void load(true));
  byId('logsModule')?.addEventListener('keydown', event => { if (event.key === 'Enter') void load(true); });
  byId('logsSearch')?.addEventListener('keydown', event => { if (event.key === 'Enter') void load(true); });
  byId('logsLoadMoreBtn')?.addEventListener('click', () => void load(false));
  byId('logsCopyAllBtn')?.addEventListener('click', async () => {
    if (!rows.length) return setStatus('لاگی برای کپی وجود ندارد.', 'error');
    const ok = await copyText(JSON.stringify(rows, null, 2));
    setStatus(ok ? 'تمام لاگ‌های بارگذاری‌شده کپی شدند.' : 'کپی انجام نشد؛ مجوز Clipboard مرورگر را بررسی کنید.', ok ? 'success' : 'error');
  });
  byId('logsCopySelectedBtn')?.addEventListener('click', async () => {
    if (!selected) return;
    const ok = await copyText(JSON.stringify(selected, null, 2));
    setStatus(ok ? 'جزئیات لاگ انتخاب‌شده کپی شد.' : 'کپی انجام نشد.', ok ? 'success' : 'error');
  });
  byId('logsDownloadJsonBtn')?.addEventListener('click', () => void runExport('json', false));
  byId('logsDownloadCsvBtn')?.addEventListener('click', () => void runExport('csv', false));
  byId('logsDownloadAllBtn')?.addEventListener('click', () => void runExport('json', true));

  const api = { load: load, getRows: () => rows.slice() };
  window.__limoAdminLogsMounted = api;
  window.limoLoadClientLogs = () => load(true);
  return api;
}
