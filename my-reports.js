let allMyReports = [];
let activeMyFilter = 'all';

function escapeHtml(text = '') {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function getTagClass(status) {
  if (status === 'Found') return 'tag-found';
  if (status === 'Resolved') return 'tag-resolved';
  return 'tag-lost';
}

function bindMyReportTabs() {
  const tabs = document.querySelectorAll('.my-tab');
  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      activeMyFilter = tab.dataset.filter || 'all';
      tabs.forEach((t) => t.classList.toggle('active', t === tab));
      renderFilteredMyReports();
    });
  });
}

function renderFilteredMyReports() {
  const listEl = document.getElementById('my-reports-list');
  if (!listEl) return;

  const filtered =
    activeMyFilter === 'all'
      ? allMyReports
      : allMyReports.filter((item) => item.status === activeMyFilter);

  if (!filtered.length) {
    const emptyText =
      activeMyFilter === 'all'
        ? 'Aapne abhi tak koi report submit nahi ki hai.'
        : `"${activeMyFilter}" category mein aapki koi report nahi hai.`;
    listEl.innerHTML = `<div class="empty-box">${escapeHtml(emptyText)}</div>`;
    return;
  }

  listEl.innerHTML = filtered
    .map((report) => {
      const status = report.status || 'Lost';
      const tagClass = getTagClass(status);
      const isResolved = status === 'Resolved';
      const metaParts = [
        report.category || 'General',
        report.location || '',
        report.event_date ? `Date: ${report.event_date}` : '',
      ].filter(Boolean);

      const thumbHtml = report.image_url
        ? `<img src="${escapeHtml(report.image_url)}" alt="${escapeHtml(report.title || 'Item')}" class="my-item-thumb" loading="lazy" />`
        : '';

      return `
        <article class="my-item-row" data-id="${escapeHtml(report.id)}" data-status="${escapeHtml(status)}">
          <div class="my-item-left">
            ${thumbHtml}
            <div class="my-item-info">
              <div class="my-item-title-row">
                <h3>${escapeHtml(report.title || 'Untitled Item')}</h3>
                <span class="status-tag ${tagClass}">${escapeHtml(status)}</span>
              </div>
              <p class="my-item-meta">${escapeHtml(metaParts.join(' · '))}</p>
              ${report.description ? `<p class="my-item-meta">${escapeHtml(report.description)}</p>` : ''}
            </div>
          </div>

          <div class="my-item-actions">
            ${
              !isResolved
                ? `<button type="button" class="btn btn-resolve my-resolve-btn" data-id="${escapeHtml(report.id)}">Mark Resolved</button>`
                : ''
            }
            <button type="button" class="btn btn-delete my-delete-btn" data-id="${escapeHtml(report.id)}">Delete</button>
          </div>
        </article>
      `;
    })
    .join('');

  listEl.querySelectorAll('.my-resolve-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-id');
      await resolveMyReport(id);
    });
  });

  listEl.querySelectorAll('.my-delete-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-id');
      const ok = confirm('Kya aap is report ko permanently delete karna chahte hain?');
      if (!ok) return;
      await deleteMyReport(id);
    });
  });
}

async function resolveMyReport(reportId) {
  const { data: { session } } = await supabaseClient.auth.getSession();
  if (!session?.user) return;

  const { data, error } = await supabaseClient
    .from('reports')
    .update({ status: 'Resolved' })
    .eq('id', reportId)
    .eq('user_id', session.user.id)
    .select();

  if (error) {
    console.error('Resolve error:', error);
    alert(`Status update nahi hua: ${error.message}`);
    return;
  }

  if (!data || data.length === 0) {
    alert('0 rows update hui. Supabase UPDATE policy check karein.');
    return;
  }

  await loadMyReports();
}

async function deleteMyReport(reportId) {
  const { data: { session } } = await supabaseClient.auth.getSession();
  if (!session?.user) {
    alert('Pehle sign in karein.');
    return;
  }

  const { data, error } = await supabaseClient
    .from('reports')
    .delete()
    .eq('id', reportId)
    .eq('user_id', session.user.id)
    .select();

  if (error) {
    console.error('Delete error:', error);
    alert(`Delete fail hua: ${error.message}`);
    return;
  }

  if (!data || data.length === 0) {
    alert('0 rows delete hui! Ya toh report kisi aur user_id ki hai ya Supabase DELETE policy block kar rahi hai.');
    return;
  }

  await loadMyReports();
}

async function loadMyReports() {
  if (typeof supabaseClient === 'undefined') return;

  const { data: { session }, error: sessionError } = await supabaseClient.auth.getSession();
  if (sessionError || !session?.user) {
    allMyReports = [];
    renderFilteredMyReports();
    window.location.href = 'login.html';
    return;
  }

  const { data, error } = await supabaseClient
    .from('reports')
    .select('*')
    .eq('user_id', session.user.id)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Load my reports error:', error);
    allMyReports = [];
    renderFilteredMyReports();
    return;
  }

  allMyReports = data || [];
  renderFilteredMyReports();
}

document.addEventListener('DOMContentLoaded', () => {
  bindMyReportTabs();
  loadMyReports();
});