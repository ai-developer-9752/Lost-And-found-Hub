let adminAllReports = [];
let activeAdminFilter = 'All';

function escapeAdminHtml(text = '') {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function getAdminStatusBadge(status) {
  if (status === 'Found') return 'badge-found';
  if (status === 'Resolved') return 'badge-resolved';
  return 'badge-lost';
}

function updateAdminStats(reports) {
  const totalEl = document.getElementById('stat-total');
  const lostEl = document.getElementById('stat-lost');
  const foundEl = document.getElementById('stat-found');
  const resolvedEl = document.getElementById('stat-resolved');

  const total = reports.length;
  const lost = reports.filter((r) => r.status === 'Lost').length;
  const found = reports.filter((r) => r.status === 'Found').length;
  const resolved = reports.filter((r) => r.status === 'Resolved').length;

  if (totalEl) totalEl.textContent = total;
  if (lostEl) lostEl.textContent = lost;
  if (foundEl) foundEl.textContent = found;
  if (resolvedEl) resolvedEl.textContent = resolved;
}

function getFilteredAdminReports() {
  const searchInput = document.getElementById('admin-search-input') || document.getElementById('search-input');
  const query = (searchInput?.value || '').trim().toLowerCase();

  return adminAllReports.filter((report) => {
    const matchesStatus = activeAdminFilter === 'All' || report.status === activeAdminFilter;
    const matchesSearch =
      !query ||
      (report.title || '').toLowerCase().includes(query) ||
      (report.category || '').toLowerCase().includes(query) ||
      (report.location || '').toLowerCase().includes(query) ||
      (report.contact || '').toLowerCase().includes(query);

    return matchesStatus && matchesSearch;
  });
}

function renderAdminTable() {
  const tbody =
    document.getElementById('admin-reports-body') ||
    document.getElementById('reports-table-body') ||
    document.querySelector('table tbody');

  if (!tbody) return;

  const filtered = getFilteredAdminReports();

  if (!filtered.length) {
    tbody.innerHTML = `
      <tr>
        <td colspan="7" class="muted" style="text-align: center; padding: 20px;">
          Koi report nahi mili.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = filtered
    .map((report) => {
      const badgeClass = getAdminStatusBadge(report.status);
      const isResolved = report.status === 'Resolved';

      return `
        <tr data-report-id="${escapeAdminHtml(report.id)}">
          <td>${escapeAdminHtml(report.title || '')}</td>
          <td>${escapeAdminHtml(report.category || '')}</td>
          <td>${escapeAdminHtml(report.location || '')}</td>
          <td>${escapeAdminHtml(report.event_date || '')}</td>
          <td><span class="badge ${badgeClass}">${escapeAdminHtml(report.status || 'Lost')}</span></td>
          <td>${escapeAdminHtml(report.contact || '')}</td>
          <td class="admin-actions">
            ${
              !isResolved
                ? `<button type="button" class="btn btn-secondary btn-sm admin-resolve-btn" data-id="${escapeAdminHtml(report.id)}">Resolve</button>`
                : `<button type="button" class="btn btn-secondary btn-sm admin-reopen-btn" data-id="${escapeAdminHtml(report.id)}">Mark Lost</button>`
            }
            <button type="button" class="btn btn-danger btn-sm admin-delete-btn" data-id="${escapeAdminHtml(report.id)}">Delete</button>
          </td>
        </tr>
      `;
    })
    .join('');

  tbody.querySelectorAll('.admin-resolve-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-id');
      await handleAdminStatusChange(id, 'Resolved');
    });
  });

  tbody.querySelectorAll('.admin-reopen-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-id');
      await handleAdminStatusChange(id, 'Lost');
    });
  });

  tbody.querySelectorAll('.admin-delete-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-id');
      const ok = confirm('Kya aap is report ko permanently delete karna chahte hain?');
      if (!ok) return;
      await handleDeleteReport(id);
    });
  });
}

async function handleAdminStatusChange(reportId, nextStatus) {
  if (!reportId || !nextStatus) return;

  const { data, error } = await supabaseClient
    .from('reports')
    .update({ status: nextStatus })
    .eq('id', reportId)
    .select();

  if (error) {
    console.error('Status update error:', error);
    alert(`Status update fail hua: ${error.message}`);
    return;
  }

  if (!data || data.length === 0) {
    alert('Status update nahi hua (RLS policy check karein).');
    return;
  }

  await loadAdminDashboard();
}

async function handleDeleteReport(reportId) {
  if (!reportId) {
    alert('Report ID nahi mili.');
    return;
  }

  const { data, error } = await supabaseClient
    .from('reports')
    .delete()
    .eq('id', reportId)
    .select();

  if (error) {
    console.error('Admin delete error:', error);
    alert(`Delete fail hua: ${error.message}`);
    return;
  }

  if (!data || data.length === 0) {
    alert('Database se 0 rows delete hui! Check karein ki aapka account profiles table mein admin hai aur delete policy lagi hai.');
    return;
  }

  await loadAdminDashboard();
}

function initAdminFilterControls() {
  const searchInput = document.getElementById('admin-search-input') || document.getElementById('search-input');
  searchInput?.addEventListener('input', renderAdminTable);

  document.querySelectorAll('[data-admin-status]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeAdminFilter = btn.getAttribute('data-admin-status') || 'All';
      document.querySelectorAll('[data-admin-status]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      renderAdminTable();
    });
  });
}

async function loadAdminDashboard() {
  if (typeof supabaseClient === 'undefined') {
    console.error('supabaseClient is not defined.');
    return;
  }

  const tbody =
    document.getElementById('admin-reports-body') ||
    document.getElementById('reports-table-body') ||
    document.querySelector('table tbody');

  if (tbody) {
    tbody.innerHTML = `
      <tr>
        <td colspan="7" class="muted" style="text-align: center; padding: 20px;">
          Reports load ho rahi hain...
        </td>
      </tr>
    `;
  }

  const { data, error } = await supabaseClient
    .from('reports')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Admin reports fetch error:', error);
    if (tbody) {
      tbody.innerHTML = `
        <tr>
          <td colspan="7" class="muted" style="text-align: center; padding: 20px;">
            Error: ${escapeAdminHtml(error.message)}
          </td>
        </tr>
      `;
    }
    return;
  }

  adminAllReports = data || [];
  updateAdminStats(adminAllReports);
  renderAdminTable();
}

document.addEventListener('DOMContentLoaded', () => {
  initAdminFilterControls();
  loadAdminDashboard();
});