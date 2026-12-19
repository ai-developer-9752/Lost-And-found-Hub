async function enforceAdminAccess() {
  if (typeof supabaseClient === 'undefined') {
    console.error('supabaseClient is not defined. Check js/supabase-config.js load order.');
    return false;
  }

  const { data: { session }, error: sessionError } = await supabaseClient.auth.getSession();

  if (sessionError || !session || !session.user) {
    window.location.href = 'login.html';
    return false;
  }

  let role = 'user';

  if (typeof getCurrentUserWithRole === 'function') {
    const profileResult = await getCurrentUserWithRole();
    role = profileResult?.role || 'user';
  } else {
    const { data: profile, error: profileError } = await supabaseClient
      .from('profiles')
      .select('role')
      .eq('id', session.user.id)
      .single();

    if (!profileError && profile?.role) {
      role = profile.role;
    }
  }

  if (role.toLowerCase() !== 'admin') {
    window.location.href = 'index.html';
    return false;
  }

  return true;
}

document.addEventListener('DOMContentLoaded', () => {
  enforceAdminAccess();
});