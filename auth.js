async function getCurrentUserWithRole() {
  if (typeof supabaseClient === 'undefined') {
    return { user: null, role: null };
  }

  const { data: { session }, error } = await supabaseClient.auth.getSession();

  if (error || !session || !session.user) {
    return { user: null, role: null };
  }

  const { data: profile } = await supabaseClient
    .from('profiles')
    .select('role')
    .eq('id', session.user.id)
    .single();

  return {
    user: session.user,
    role: profile ? profile.role : 'user'
  };
}

async function handleSignOut() {
  if (typeof supabaseClient !== 'undefined') {
    await supabaseClient.auth.signOut();
  }
  window.location.href = 'login.html';
}

function ensureMobileMenu() {
  const header = document.querySelector('.site-header');
  const headerInner = document.querySelector('.header-inner');
  if (!header || !headerInner) return null;

  let toggleBtn = document.getElementById('mobile-menu-toggle');
  if (!toggleBtn) {
    toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.id = 'mobile-menu-toggle';
    toggleBtn.className = 'mobile-menu-btn';
    toggleBtn.setAttribute('aria-label', 'Toggle menu');
    toggleBtn.setAttribute('aria-expanded', 'false');
    toggleBtn.innerHTML = `<span class="material-symbols-outlined">menu</span>`;
    headerInner.appendChild(toggleBtn);
  }

  let drawer = document.getElementById('mobile-nav-drawer');
  if (!drawer) {
    drawer = document.createElement('div');
    drawer.id = 'mobile-nav-drawer';
    drawer.className = 'mobile-nav-drawer';
    drawer.hidden = true;
    header.appendChild(drawer);
  }

  if (!toggleBtn.dataset.bound) {
    toggleBtn.dataset.bound = 'true';
    toggleBtn.addEventListener('click', () => {
      const isOpen = !drawer.hidden;
      drawer.hidden = isOpen;
      toggleBtn.setAttribute('aria-expanded', String(!isOpen));
      toggleBtn.innerHTML = `<span class="material-symbols-outlined">${isOpen ? 'menu' : 'close'}</span>`;
    });
  }

  return { header, toggleBtn, drawer };
}

function populateMobileMenu(user, role) {
  const menu = ensureMobileMenu();
  if (!menu) return;

  const { drawer } = menu;
  const currentPath = window.location.pathname.split('/').pop() || 'index.html';

  const navLinks = [
    { href: 'index.html', label: 'Browse Feed', icon: 'travel_explore' },
    { href: 'my-reports.html', label: 'My Reports', icon: 'assignment' },
  ];

  if (role === 'admin') {
    navLinks.push({ href: 'admin.html', label: 'Admin', icon: 'admin_panel_settings' });
  }

  const navHtml = navLinks
    .map((item) => {
      const activeClass = currentPath === item.href ? 'active' : '';
      return `
        <a href="${item.href}" class="mobile-drawer-link ${activeClass}">
          <span class="material-symbols-outlined">${item.icon}</span>
          <span>${item.label}</span>
        </a>
      `;
    })
    .join('');

  const authActionHtml = user
    ? `
      <button type="button" id="mobile-signout-btn" class="btn btn-outline mobile-drawer-btn">
        <span class="material-symbols-outlined">logout</span>
        <span>Sign Out</span>
      </button>
    `
    : `
      <a href="login.html" class="btn btn-outline mobile-drawer-btn">
        <span class="material-symbols-outlined">login</span>
        <span>Sign In</span>
      </a>
    `;

  drawer.innerHTML = `
    <div class="mobile-drawer-inner">
      <div class="mobile-drawer-nav">${navHtml}</div>
      <div class="mobile-drawer-actions">
        <a href="report-lost.html" class="btn btn-secondary mobile-drawer-btn">
          <span class="material-symbols-outlined">campaign</span>
          <span>Report Lost</span>
        </a>
        <a href="report-found.html" class="btn btn-primary mobile-drawer-btn">
          <span class="material-symbols-outlined">add_circle</span>
          <span>Report Found</span>
        </a>
        ${authActionHtml}
      </div>
    </div>
  `;

  const mobileSignOut = drawer.querySelector('#mobile-signout-btn');
  if (mobileSignOut) {
    mobileSignOut.addEventListener('click', async (e) => {
      e.preventDefault();
      await handleSignOut();
    });
  }
}

async function syncNavbarAuth() {
  const { user, role } = await getCurrentUserWithRole();

  // Admin navigation link sirf admin ko dikhayein
  document.querySelectorAll('.primary-nav a[href="admin.html"]').forEach((link) => {
    link.hidden = role !== 'admin';
  });

  // Header Sign In button ko Sign Out mein badlein jab user logged-in ho
  const authBtn = document.querySelector('.header-actions a[href="login.html"], .header-actions a[href="#logout"]');
  if (authBtn && user) {
    authBtn.textContent = 'Sign Out';
    authBtn.href = '#logout';
    authBtn.addEventListener('click', async (e) => {
      e.preventDefault();
      await handleSignOut();
    });
  }

  populateMobileMenu(user, role);
}

function showAuthMessage(text, isError = false) {
  const authMessage = document.getElementById('auth-message');
  if (!authMessage) return;
  authMessage.hidden = false;
  authMessage.textContent = text;
  authMessage.style.color = isError ? 'var(--on-secondary-tint)' : 'var(--text-main)';
  authMessage.style.backgroundColor = isError ? 'var(--secondary-tint)' : 'var(--bg-hero)';
}

function initAuthPage() {
  const signInForm = document.getElementById('signin-form');
  const signUpForm = document.getElementById('signup-form');
  if (!signInForm || !signUpForm) return;

  signInForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('signin-email').value.trim();
    const password = document.getElementById('signin-password').value;

    showAuthMessage('Signing in...');

    const { error } = await supabaseClient.auth.signInWithPassword({ email, password });
    if (error) {
      showAuthMessage(error.message, true);
      return;
    }

    showAuthMessage('Signed in successfully! Redirecting...');
    window.location.href = 'index.html';
  });

  signUpForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fullName = document.getElementById('signup-name').value.trim();
    const email = document.getElementById('signup-email').value.trim();
    const password = document.getElementById('signup-password').value;

    showAuthMessage('Creating account...');

    const { error } = await supabaseClient.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName }
      }
    });

    if (error) {
      showAuthMessage(error.message, true);
      return;
    }

    showAuthMessage('Account created! Check your email for verification (if enabled) or sign in.');
  });
}

document.addEventListener('DOMContentLoaded', () => {
  ensureMobileMenu();
  syncNavbarAuth();
  initAuthPage();
});