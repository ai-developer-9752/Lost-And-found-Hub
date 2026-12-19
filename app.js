let allFeedReports = [];
let activeFeedStatus = 'all';
let activeFeedCategory = 'all';
let currentModalReport = null;

function escapeHtml(text = '') {
  const div = document.createElement('div');
  div.textContent = String(text ?? '');
  return div.innerHTML;
}

function getFeedContainer() {
  return (
    document.getElementById('items-grid') ||
    document.getElementById('reports-feed') ||
    document.getElementById('feed-list') ||
    document.querySelector('.items-grid')
  );
}

function ensureDetailModal() {
  let backdrop = document.getElementById('item-detail-modal');
  if (backdrop) return backdrop;

  backdrop = document.createElement('div');
  backdrop.id = 'item-detail-modal';
  backdrop.className = 'modal-backdrop';
  backdrop.hidden = true;
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');

  backdrop.innerHTML = `
    <div class="modal-card" onclick="event.stopPropagation()">
      <div class="modal-header">
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
          <h2 id="modal-item-title" style="font-size:20px;font-weight:700;margin:0;">Item Details</h2>
          <span id="modal-item-badge" class="badge badge-lost" style="position:static;">Lost</span>
        </div>
        <button type="button" id="modal-close-btn" class="btn btn-outline" style="padding:4px 10px;" aria-label="Close">✕</button>
      </div>

      <div id="modal-image-wrap" class="modal-image-wrap" style="display:none;">
        <img id="modal-item-image" alt="Item preview" />
      </div>

      <div class="modal-meta-grid">
        <div class="modal-meta-item">
          <span>Category</span>
          <strong id="modal-item-category">—</strong>
        </div>
        <div class="modal-meta-item">
          <span>Location</span>
          <strong id="modal-item-location">—</strong>
        </div>
        <div class="modal-meta-item">
          <span>Date</span>
          <strong id="modal-item-date">—</strong>
        </div>
        <div class="modal-meta-item">
          <span>Status</span>
          <strong id="modal-item-status-text">—</strong>
        </div>
      </div>

      <p id="modal-item-description" class="modal-description">No extra details provided.</p>

      <div class="modal-contact-box">
        <div>
          <span style="display:block;font-size:12px;color:var(--text-muted);">Contact Details</span>
          <p id="modal-item-contact" class="modal-contact-value">—</p>
        </div>
      </div>

      <div class="modal-footer">
        <button type="button" id="modal-cancel-btn" class="btn btn-outline">Close</button>
        <button type="button" id="modal-confirm-btn" class="btn btn-primary">Mark Found</button>
      </div>
    </div>
  `;

  document.body.appendChild(backdrop);

  const closeModal = () => {
    backdrop.hidden = true;
    currentModalReport = null;
  };

  backdrop.addEventListener('click', closeModal);
  backdrop.querySelector('#modal-close-btn').addEventListener('click', closeModal);
  backdrop.querySelector('#modal-cancel-btn').addEventListener('click', closeModal);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !backdrop.hidden) {
      closeModal();
    }
  });

  backdrop.querySelector('#modal-confirm-btn').addEventListener('click', async () => {
    if (!currentModalReport) return;
    await handleClaimOrFound(currentModalReport, closeModal);
  });

  return backdrop;
}

function openItemDetailModal(report) {
  if (!report) return;
  currentModalReport = report;

  const backdrop = ensureDetailModal();
  const status = report.status || 'Lost';

  backdrop.querySelector('#modal-item-title').textContent = report.title || 'Untitled Item';
  backdrop.querySelector('#modal-item-status-text').textContent = status;

  const badgeEl = backdrop.querySelector('#modal-item-badge');
  badgeEl.textContent = status;
  badgeEl.className = `badge ${
    status === 'Found' ? 'badge-found' : status === 'Resolved' ? 'badge-resolved' : 'badge-lost'
  }`;

  const imgWrap = backdrop.querySelector('#modal-image-wrap');
  const imgEl = backdrop.querySelector('#modal-item-image');
  if (report.image_url) {
    imgEl.src = report.image_url;
    imgEl.alt = report.title || 'Item image';
    imgWrap.style.display = 'block';
  } else {
    imgEl.removeAttribute('src');
    imgWrap.style.display = 'none';
  }

  backdrop.querySelector('#modal-item-category').textContent = report.category || 'General';
  backdrop.querySelector('#modal-item-location').textContent = report.location || 'Not specified';
  backdrop.querySelector('#modal-item-date').textContent = report.event_date || '—';
  backdrop.querySelector('#modal-item-contact').textContent = report.contact || 'Not shared';
  backdrop.querySelector('#modal-item-description').textContent =
    report.description?.trim() || 'No additional description provided.';

  const confirmBtn = backdrop.querySelector('#modal-confirm-btn');
  if (status === 'Resolved') {
    confirmBtn.textContent = 'Resolved';
    confirmBtn.disabled = true;
  } else if (status === 'Lost') {
    confirmBtn.textContent = 'Mark Found';
    confirmBtn.disabled = false;
  } else {
    confirmBtn.textContent = 'Claim Item';
    confirmBtn.disabled = false;
  }

  backdrop.hidden = false;
}

async function handleClaimOrFound(report, closeModal) {
  if (typeof supabaseClient === 'undefined') return;

  const confirmBtn = document.getElementById('modal-confirm-btn');
  const { data: { session } } = await supabaseClient.auth.getSession();
  if (!session?.user) {
    alert('Pehle Sign In karein.');
    window.location.href = 'login.html';
    return;
  }

  if (confirmBtn) {
    confirmBtn.disabled = true;
    confirmBtn.textContent = 'Updating...';
  }

  const nextStatus = report.status === 'Lost' ? 'Found' : 'Resolved';

  const { data, error } = await supabaseClient
    .from('reports')
    .update({ status: nextStatus })
    .eq('id', report.id)
    .select();

  if (confirmBtn) {
    confirmBtn.disabled = false;
    confirmBtn.textContent = nextStatus === 'Found' ? 'Claim Item' : 'Resolved';
  }

  if (error) {
    console.error('Update error:', error);
    alert(`Update nahi ho paya: ${error.message}`);
    return;
  }

  if (!data || data.length === 0) {
    alert('Update nahi hua (Supabase UPDATE RLS policy check karein).');
    return;
  }

  closeModal();
  await loadFeedReports();
}

function isAllLocationsValue(val = '') {
  const clean = val.trim().toLowerCase();
  return !clean || clean === 'all' || clean.startsWith('all ');
}

function getFilteredFeedReports() {
  const searchInput =
    document.getElementById('search-input') ||
    document.getElementById('feed-search') ||
    document.querySelector('input[type="search"], input[placeholder*="Search"]');

  const locationSelect =
    document.getElementById('location-filter') ||
    document.querySelector('.location-box select') ||
    document.querySelector('select');

  const query = (searchInput?.value || '').trim().toLowerCase();
  const selectedLocation = (locationSelect?.value || '').trim().toLowerCase();

  return allFeedReports.filter((item) => {
    const matchesStatus =
      activeFeedStatus === 'all' ||
      (item.status || '').toLowerCase() === activeFeedStatus.toLowerCase();

    const matchesCategory =
      activeFeedCategory === 'all' ||
      (item.category || '').toLowerCase() === activeFeedCategory.toLowerCase();

    const matchesLocation =
      isAllLocationsValue(selectedLocation) ||
      (item.location || '').toLowerCase().includes(selectedLocation);

    const searchableText = [
      item.title,
      item.category,
      item.location,
      item.description,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    const matchesQuery = !query || searchableText.includes(query);

    return matchesStatus && matchesCategory && matchesLocation && matchesQuery;
  });
}

function renderFeedReports() {
  const container = getFeedContainer();
  if (!container) return;

  const countEl = document.querySelector('.results-count');
  const items = getFilteredFeedReports();

  if (countEl) {
    countEl.textContent = `${items.length} ${items.length === 1 ? 'item' : 'items'} found`;
  }

  if (!items.length) {
    container.innerHTML = `
      <div class="empty-state" style="grid-column: 1 / -1;">
        <div class="empty-icon"><span class="material-symbols-outlined">search_off</span></div>
        <div class="empty-text">
          <h3>No matching items</h3>
          <p>Try changing your search, category, location, or status filter.</p>
        </div>
      </div>
    `;
    return;
  }

  container.innerHTML = items
    .map((report) => {
      const status = report.status || 'Lost';
      const isLost = status === 'Lost';
      const isResolved = status === 'Resolved';
      const badgeClass =
        status === 'Found' ? 'badge-found' : isResolved ? 'badge-resolved' : 'badge-lost';
      const btnClass = isLost ? 'btn-found-action' : 'btn-claim';
      const actionLabel = isResolved ? 'View Details' : isLost ? 'Mark Found' : 'Claim Item';

      const imageBoxHtml = report.image_url
        ? `
          <div class="card-image-box">
            <span class="badge ${badgeClass}">${escapeHtml(status)}</span>
            <img src="${escapeHtml(report.image_url)}" alt="${escapeHtml(report.title || 'Reported item')}" loading="lazy" />
          </div>
        `
        : `
          <div class="card-image-box" style="display:flex;align-items:center;justify-content:center;color:var(--text-muted);font-size:13px;">
            <span class="badge ${badgeClass}">${escapeHtml(status)}</span>
            <span>No photo</span>
          </div>
        `;

      return `
        <article class="item-card" data-id="${escapeHtml(report.id)}" style="cursor:pointer;">
          <div class="card-top">
            ${imageBoxHtml}
            <div class="card-meta">
              <div class="card-meta-row">
                <span class="card-category">${escapeHtml(report.category || 'General')}</span>
                <span class="card-time">${escapeHtml(report.event_date || '')}</span>
              </div>
              <h3 class="card-title">${escapeHtml(report.title || 'Untitled Item')}</h3>
              <p class="card-location">
                <span class="material-symbols-outlined">location_on</span>
                <span>${escapeHtml(report.location || 'Not specified')}</span>
              </p>
            </div>
          </div>

          <div class="card-footer">
            <span class="card-id">#${escapeHtml(String(report.id).slice(0, 6))}</span>
            <button type="button" class="btn ${btnClass} claim-found-btn" data-id="${escapeHtml(report.id)}">
              ${escapeHtml(actionLabel)}
            </button>
          </div>
        </article>
      `;
    })
    .join('');

  container.querySelectorAll('.item-card').forEach((card) => {
    const id = card.getAttribute('data-id');
    const reportObj = allFeedReports.find((r) => String(r.id) === String(id));
    if (!reportObj) return;

    card.addEventListener('click', (e) => {
      if (e.target.closest('a')) return;
      openItemDetailModal(reportObj);
    });
  });
}

function initCustomLocationDropdown() {
  const selectEl =
    document.getElementById('location-filter') ||
    document.querySelector('.location-box select');
  const boxEl = selectEl?.closest('.location-box');
  if (!selectEl || !boxEl || boxEl.dataset.customLocBound === 'true') return;

  boxEl.dataset.customLocBound = 'true';

  const options = Array.from(selectEl.options).map((opt) => ({
    value: opt.value,
    label: opt.textContent.trim(),
  }));
  if (!options.length) return;

  selectEl.style.position = 'absolute';
  selectEl.style.opacity = '0';
  selectEl.style.pointerEvents = 'none';
  selectEl.style.width = '1px';
  selectEl.style.height = '1px';

  const wrap = document.createElement('div');
  wrap.className = 'custom-loc-wrap';

  const currentOpt = options.find((o) => o.value === selectEl.value) || options[0];

  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'custom-loc-trigger';
  trigger.setAttribute('aria-expanded', 'false');
  trigger.innerHTML = `
    <span class="custom-loc-label">${escapeHtml(currentOpt.label)}</span>
    <span class="material-symbols-outlined" style="font-size:18px;color:var(--text-muted);">expand_more</span>
  `;

  const menu = document.createElement('div');
  menu.className = 'custom-loc-menu';
  menu.hidden = true;

  menu.innerHTML = options
    .map((opt, idx) => {
      const isSelected = opt.value === selectEl.value || (idx === 0 && !selectEl.value);
      return `
        <button
          type="button"
          class="custom-loc-option ${isSelected ? 'active' : ''}"
          data-value="${escapeHtml(opt.value)}"
          data-label="${escapeHtml(opt.label)}"
        >
          ${escapeHtml(opt.label)}
        </button>
      `;
    })
    .join('');

  wrap.appendChild(trigger);
  wrap.appendChild(menu);
  boxEl.appendChild(wrap);

  const closeMenu = () => {
    menu.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
  };

  trigger.addEventListener('click', (e) => {
    e.stopPropagation();
    const willOpen = menu.hidden;
    menu.hidden = !willOpen;
    trigger.setAttribute('aria-expanded', String(willOpen));
  });

  menu.querySelectorAll('.custom-loc-option').forEach((optBtn) => {
    optBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const val = optBtn.getAttribute('data-value') ?? '';
      const lbl = optBtn.getAttribute('data-label') ?? '';

      selectEl.value = val;
      trigger.querySelector('.custom-loc-label').textContent = lbl;
      menu.querySelectorAll('.custom-loc-option').forEach((b) => b.classList.toggle('active', b === optBtn));
      closeMenu();
      renderFeedReports();
    });
  });

  document.addEventListener('click', (e) => {
    if (!boxEl.contains(e.target)) {
      closeMenu();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeMenu();
  });
}

function bindFeedControls() {
  document.querySelectorAll('.status-pill, [data-status-filter], .status-filter-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeFeedStatus = btn.getAttribute('data-status-filter') || btn.textContent.trim() || 'all';
      if (activeFeedStatus.toLowerCase().includes('all')) activeFeedStatus = 'all';
      document.querySelectorAll('.status-pill').forEach((p) => p.classList.toggle('active', p === btn));
      renderFeedReports();
    });
  });

  document.querySelectorAll('.category-chip, [data-category-filter], .category-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = btn.getAttribute('data-category-filter') || btn.textContent.trim();
      activeFeedCategory = !val || val.toLowerCase().includes('all') ? 'all' : val;
      document.querySelectorAll('.category-chip').forEach((c) => c.classList.toggle('active', c === btn));
      renderFeedReports();
    });
  });

  const searchInput =
    document.getElementById('search-input') ||
    document.getElementById('feed-search') ||
    document.querySelector('input[type="search"], input[placeholder*="Search"]');

  if (searchInput) {
    searchInput.addEventListener('input', renderFeedReports);
  }

  const locationSelect =
    document.getElementById('location-filter') ||
    document.querySelector('.location-box select') ||
    document.querySelector('select');

  if (locationSelect) {
    locationSelect.addEventListener('change', renderFeedReports);
  }
}

async function loadFeedReports() {
  if (typeof supabaseClient === 'undefined') return;

  const { data, error } = await supabaseClient
    .from('reports')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Feed load error:', error);
    return;
  }

  allFeedReports = data || [];
  renderFeedReports();
}

document.addEventListener('DOMContentLoaded', () => {
  ensureDetailModal();
  initCustomLocationDropdown();
  bindFeedControls();
  loadFeedReports();
});