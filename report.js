const REPORT_IMAGE_BUCKET = 'report-images';
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

function detectReportStatus(form) {
  const statusField = form?.querySelector('[name="status"], #status, #report-status');
  const explicitStatus = (statusField?.value || form?.dataset?.status || '').trim();
  if (explicitStatus === 'Found' || explicitStatus === 'Lost') {
    return explicitStatus;
  }

  const pagePath = window.location.pathname.toLowerCase();
  const formId = (form?.id || '').toLowerCase();

  if (pagePath.includes('found') || formId.includes('found')) {
    return 'Found';
  }
  return 'Lost';
}

function showFormStatus(message, isError = false) {
  const statusBox =
    document.getElementById('found-status') ||
    document.getElementById('lost-status') ||
    document.getElementById('form-status');

  if (!statusBox) {
    alert(message);
    return;
  }

  statusBox.hidden = false;
  statusBox.textContent = message;
  statusBox.style.color = isError ? '#b91c1c' : 'var(--text-main)';
}

async function uploadReportPhoto(file, userId) {
  if (!file) return null;

  if (!file.type.startsWith('image/')) {
    throw new Error('Sirf image file (JPG, PNG, JPEG) upload karein.');
  }

  if (file.size > MAX_IMAGE_BYTES) {
    throw new Error('Image size 5MB se kam hona chahiye.');
  }

  const rawExt = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
  const fileExt = rawExt || 'jpg';
  const uniqueName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${fileExt}`;
  const filePath = `${userId}/${uniqueName}`;

  const { error: uploadError } = await supabaseClient.storage
    .from(REPORT_IMAGE_BUCKET)
    .upload(filePath, file, {
      cacheControl: '3600',
      upsert: false,
    });

  if (uploadError) {
    throw new Error(`Photo upload fail: ${uploadError.message}`);
  }

  const { data } = supabaseClient.storage
    .from(REPORT_IMAGE_BUCKET)
    .getPublicUrl(filePath);

  return data?.publicUrl || null;
}

async function handleReportSubmit(event) {
  event.preventDefault();

  if (typeof supabaseClient === 'undefined') {
    showFormStatus('Supabase client load nahi hua. Script order check karein.', true);
    return;
  }

  const { data: { session }, error: sessionError } = await supabaseClient.auth.getSession();
  if (sessionError || !session?.user) {
    showFormStatus('Report submit karne ke liye pehle Sign In karein.', true);
    window.location.href = 'login.html';
    return;
  }

  const form = event.currentTarget;
  const status = detectReportStatus(form);

  const titleInput =
    document.getElementById('found-name') ||
    document.getElementById('item-name') ||
    document.getElementById('title') ||
    document.getElementById('item-title') ||
    form.querySelector('[name="title"]');

  const categoryInput =
    document.getElementById('found-category') ||
    document.getElementById('item-category') ||
    document.getElementById('category') ||
    form.querySelector('[name="category"]');

  const dateInput =
    document.getElementById('found-date') ||
    document.getElementById('item-date') ||
    document.getElementById('event_date') ||
    document.getElementById('date') ||
    form.querySelector('[name="event_date"], [name="date"]');

  const locationInput =
    document.getElementById('found-location') ||
    document.getElementById('item-location') ||
    document.getElementById('location') ||
    form.querySelector('[name="location"]');

  const contactInput =
    document.getElementById('found-contact') ||
    document.getElementById('contact-info') ||
    document.getElementById('contact') ||
    form.querySelector('[name="contact"]');

  const descInput =
    document.getElementById('found-description') ||
    document.getElementById('item-description') ||
    document.getElementById('description') ||
    form.querySelector('[name="description"]');

  const photoInput =
    document.getElementById('found-photo') ||
    document.getElementById('item-photo') ||
    form.querySelector('input[type="file"]');

  const title = (titleInput?.value || '').trim();
  const category = (categoryInput?.value || '').trim();
  const eventDate = (dateInput?.value || '').trim() || new Date().toISOString().split('T')[0];
  const location = (locationInput?.value || '').trim();
  const contact = (contactInput?.value || session.user.email || '').trim();
  const description = (descInput?.value || '').trim();
  const photoFile = photoInput?.files?.[0] || null;

  if (!title || !category || !location) {
    showFormStatus('Item Name, Category aur Location zaroor bharein.', true);
    return;
  }

  const submitBtn = form.querySelector('button[type="submit"]');
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.dataset.originalText = submitBtn.textContent;
    submitBtn.textContent = 'Submitting...';
  }

  try {
    let imageUrl = null;
    if (photoFile) {
      showFormStatus('Photo upload ho rahi hai...', false);
      imageUrl = await uploadReportPhoto(photoFile, session.user.id);
    }

    showFormStatus(`${status} report save ho rahi hai...`, false);

    const payload = {
      title,
      category,
      location,
      event_date: eventDate,
      description,
      contact,
      status,
      user_id: session.user.id,
      image_url: imageUrl,
    };

    const { data, error } = await supabaseClient
      .from('reports')
      .insert([payload])
      .select();

    if (error) {
      throw new Error(`Report insert fail: ${error.message}`);
    }

    if (!data || data.length === 0) {
      throw new Error('Report save nahi hui (RLS policy check karein).');
    }

    console.log('Inserted report:', data[0]);
    showFormStatus(`${status} report submit ho gayi! My Reports par ja rahe hain...`, false);
    form.reset();

    setTimeout(() => {
      window.location.href = 'my-reports.html';
    }, 800);
  } catch (err) {
    console.error('Report submission error:', err);
    showFormStatus(err.message || 'Upload mein problem aayi.', true);
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = submitBtn.dataset.originalText || 'Submit Report';
    }
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const form =
    document.getElementById('found-report-form') ||
    document.getElementById('lost-report-form') ||
    document.getElementById('report-form') ||
    document.querySelector('form');

  if (!form) {
    console.warn('report.js: Form element nahi mila.');
    return;
  }

  if (form.dataset.submitBound === 'true') return;
  form.dataset.submitBound = 'true';
  form.addEventListener('submit', handleReportSubmit);
});