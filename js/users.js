/* Admin-only account creation. Authorization is enforced by api.php. */
(function () {
  'use strict';
  const O = window.OME;
  const esc = O.esc;
  const categoryNames = { ome_staff: 'OME staff', faculty: 'Faculty', staff: 'Staff', student: 'Student' };

  async function api(action, method = 'GET', data) {
    const response = await fetch('/api.php?action=' + action, {
      method, credentials: 'same-origin', cache: 'no-store',
      headers: data ? { 'Content-Type': 'application/json' } : {},
      body: data ? JSON.stringify(data) : undefined
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || 'The request failed');
    return result;
  }

  async function render(root, notice = '') {
    root.innerHTML = '<div class="card" role="status">Loading users…</div>';
    const loading = root.firstElementChild;
    let data;
    try { data = await api('users'); }
    catch (error) { if (loading.isConnected) root.innerHTML = `<div class="card"><h2>Users Unavailable</h2><p>${esc(error.message)}</p></div>`; return; }
    if (!loading.isConnected) return;
    if (!O.Store.authenticated) {
      const roles = {admin: 'Administrator', viewer: 'Viewer', user: 'Standard user'};
      root.innerHTML = `<section class="users-page"><header class="account-banner"><span class="account-kicker">OFFICE OF MONITORING AND EVALUATION</span><h1>Manage Users</h1><p>Read-only account overview.</p></header>
        <div class="card"><h2>Accounts by Access Level</h2><div class="table-wrap"><table><thead><tr><th scope="col">Account type</th><th scope="col">Status</th><th scope="col">Accounts</th></tr></thead>
        <tbody>${(data.counts || []).map(row => `<tr><th scope="row">${esc(roles[row.role] || row.role)}</th><td>${Number(row.active) ? 'Active' : 'Inactive'}</td><td>${Number(row.total)}</td></tr>`).join('')}</tbody></table></div></div></section>`;
      return;
    }
    let { users } = data;
    root.innerHTML = `<section class="users-page">
      <header class="account-banner"><span class="account-kicker">OFFICE OF MONITORING AND EVALUATION</span><h1>Manage Users</h1><p>Create accounts and manage access to the OME website.</p></header>
      <div class="card users-layout users-create-layout"><div><span class="account-kicker">ACCOUNT MANAGEMENT</span><h2>Add a User</h2><p class="muted small">Viewer accounts can browse OME pages but cannot add, edit, delete, or submit records. Share the temporary password privately.</p>
        <form id="addUserForm" class="account-form">
          <div class="field"><label for="newUserName">Full name</label><input id="newUserName" maxlength="150" autocomplete="off" required></div>
          <div class="field"><label for="newUserEmail">Email address</label><input id="newUserEmail" type="email" maxlength="254" autocomplete="off" required></div>
          <div class="field"><label for="newUserRole">Account type</label><select id="newUserRole"><option value="viewer">Viewer (read-only)</option><option value="admin">Administrator (OME staff)</option></select><p class="account-help" id="newUserRoleHelp">Viewers can open pages in read-only mode.</p></div>
          <div class="field" id="newUserCategoryField"><label for="newUserCategory">University group</label><select id="newUserCategory"><option value="faculty">Faculty</option><option value="staff">Staff</option><option value="student">Student</option></select></div>
          <div class="field"><label for="newUserPassword">Temporary password</label><div class="account-password"><input id="newUserPassword" type="password" minlength="5" maxlength="128" autocomplete="new-password" required><button type="button" class="account-reveal" data-password="newUserPassword" data-label="temporary password" aria-label="Show temporary password" aria-pressed="false">Show</button></div><p class="small muted">At least 5 characters. Do not reuse the shared admin passcode.</p></div>
          <div class="account-message${notice ? ' is-success' : ''}" id="newUserError" role="status" aria-live="polite">${esc(notice)}</div><button class="btn" type="submit">Create account</button>
        </form></div>
      <div><h2>Accounts <span class="muted" id="users-count">(${users.length})</span></h2><p class="muted small">Review account access, change an account type, or delete an account.</p><p class="account-message" id="users-list-message" role="status" aria-live="polite"></p><div class="users-list" role="list"></div></div></div></section>`;
    const list=root.querySelector('.users-list'),listMessage=root.querySelector('#users-list-message');
    function showList(message='') {
      root.querySelector('#users-count').textContent=`(${users.length})`;
      list.innerHTML=users.map(user=>{const own=Number(user.id)===Number(O.Store.user?.id);const roleLabel=user.role==='admin'?'Admin · OME staff':(user.role==='viewer'?'Viewer · ':'User · ')+(categoryNames[user.category]||'User');return `<div class="users-item" role="listitem"><div class="users-identity"><strong>${esc(user.full_name)}</strong><span>${esc(user.email)}</span></div><div class="users-item-bottom"><small>${esc(roleLabel)}${Number(user.active)?'':' · Inactive'}${own?' · Your account':''}</small>${own?'':`<div class="users-actions"><button type="button" class="btn ghost" data-edit-access="${Number(user.id)}" aria-label="Edit access for ${esc(user.full_name)}">Edit Access</button><button type="button" class="btn ghost users-delete" data-delete-user="${Number(user.id)}" aria-label="Delete account for ${esc(user.full_name)}">Delete</button></div>`}</div></div>`;}).join('')||'<p class="muted users-empty">No accounts yet.</p>';
      listMessage.textContent=message;listMessage.className='account-message'+(message?' is-success':'');
    }
    async function reloadList(message) {const updated=await api('users');users=updated.users;showList(message);}
    function editAccess(user,trigger) {
      const dialog=document.createElement('dialog');dialog.className='users-dialog';dialog.setAttribute('aria-labelledby','users-edit-title');
      dialog.innerHTML=`<form class="account-form"><header><div><h2 id="users-edit-title">Edit Account Access</h2><p class="muted">${esc(user.full_name)} · ${esc(user.email)}</p></div><button class="btn ghost" type="button" data-close aria-label="Close">×</button></header><div class="users-dialog-body"><div class="field"><label for="editUserRole">Account type</label><select id="editUserRole"><option value="viewer">Viewer (read-only)</option><option value="admin">Administrator (OME staff)</option>${user.role==='user'?'<option value="user">Standard user</option>':''}</select><p class="account-help" id="editUserRoleHelp"></p></div><div class="field" id="editUserCategoryField"><label for="editUserCategory">University group</label><select id="editUserCategory"><option value="faculty">Faculty</option><option value="staff">Staff</option><option value="student">Student</option></select></div><p class="muted small">Changing access signs the user out of existing sessions.</p><p class="account-message" data-error role="alert"></p></div><footer><button class="btn ghost" type="button" data-close>Cancel</button><button class="btn" type="submit">Save Access</button></footer></form>`;
      root.append(dialog);const form=dialog.querySelector('form'),roleInput=dialog.querySelector('#editUserRole'),category=dialog.querySelector('#editUserCategory'),categoryField=dialog.querySelector('#editUserCategoryField');
      roleInput.value=user.role;category.value=['faculty','staff','student'].includes(user.category)?user.category:'staff';
      const updateHelp=()=>{categoryField.hidden=roleInput.value==='admin';dialog.querySelector('#editUserRoleHelp').textContent=roleInput.value==='admin'?'Administrators can manage website data and accounts.':roleInput.value==='viewer'?'Viewers can open pages in read-only mode.':'Standard users have the access assigned to that account type.';};
      roleInput.onchange=updateHelp;updateHelp();dialog.querySelectorAll('[data-close]').forEach(button=>button.onclick=()=>dialog.close());
      dialog.addEventListener('close',()=>{dialog.remove();if(trigger.isConnected)trigger.focus({preventScroll:true});},{once:true});
      form.onsubmit=async event=>{event.preventDefault();const button=form.querySelector('[type=submit]'),error=form.querySelector('[data-error]');button.disabled=true;error.textContent='';try{await api('update-user-access','POST',{id:Number(user.id),role:roleInput.value,category:roleInput.value==='admin'?'ome_staff':category.value});}catch(e){error.textContent=e.message;button.disabled=false;return;}dialog.close();try{await reloadList('Account access updated.');}catch(_){listMessage.textContent='Access was updated, but the list could not refresh. Reload the page.';listMessage.className='account-message is-error';}};
      dialog.showModal();roleInput.focus();
    }
    list.onclick=async event=>{const edit=event.target.closest('[data-edit-access]'),del=event.target.closest('[data-delete-user]'),button=edit||del;if(!button)return;const user=users.find(item=>Number(item.id)===Number(button.dataset.editAccess||button.dataset.deleteUser));if(!user)return;
      if(edit){editAccess(user,button);return;}
      if(!await window.omeConfirm({title:'Delete Account?',message:`Delete the account for ${user.full_name} (${user.email})? They will be signed out and will no longer be able to access the website. This cannot be undone.`,action:'Delete Account',destructive:true}))return;
      button.disabled=true;try{await api('delete-user','POST',{id:Number(user.id)});}catch(e){listMessage.textContent=e.message;listMessage.className='account-message is-error';button.disabled=false;return;}try{await reloadList('Account deleted.');}catch(_){listMessage.textContent='Account was deleted, but the list could not refresh. Reload the page.';listMessage.className='account-message is-error';}
    };
    showList();
    const form = root.querySelector('#addUserForm');
    enablePasswordToggles(form);
    const role = root.querySelector('#newUserRole');
    const categoryField = root.querySelector('#newUserCategoryField');
    role.addEventListener('change', () => { categoryField.hidden = role.value === 'admin'; root.querySelector('#newUserRoleHelp').textContent = role.value === 'admin' ? 'Administrators can manage website data and accounts.' : 'Viewers can open pages in read-only mode.'; });
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const button = form.querySelector('button[type="submit"]');
      const error = root.querySelector('#newUserError');
      error.textContent = ''; error.className = 'account-message'; button.disabled = true; button.textContent = 'Creating…';
      try {
        await api('add-user', 'POST', {
          fullName: root.querySelector('#newUserName').value.trim(),
          email: root.querySelector('#newUserEmail').value.trim(),
          role: role.value, category: role.value === 'admin' ? 'ome_staff' : root.querySelector('#newUserCategory').value,
          password: root.querySelector('#newUserPassword').value
        });
        render(root, 'Account created successfully. Share the temporary password privately.');
      } catch (e) { error.textContent = e.message; error.classList.add('is-error'); button.disabled = false; button.textContent = 'Create account'; }
    });
  }

  function enablePasswordToggles(container) {
    container.querySelectorAll('[data-password]').forEach(button => button.addEventListener('click', () => {
      const input = container.querySelector('#' + button.dataset.password);
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      button.textContent = show ? 'Hide' : 'Show';
      button.setAttribute('aria-pressed', String(show));
      button.setAttribute('aria-label', (show ? 'Hide ' : 'Show ') + button.dataset.label);
    }));
  }

  O.views.users = render;
  O.views.account = root => {
    const user = O.Store.user;
    const role = user?.role === 'admin' ? 'OME staff admin' : (user?.role === 'viewer' ? 'Viewer · ' : '') + (categoryNames[user?.category] || 'User');
    root.innerHTML = `<section class="account-page"><header class="account-banner"><span class="account-kicker">OFFICE OF MONITORING AND EVALUATION</span><h1>My Account</h1><p>Manage your account and password.</p></header>
      <div class="account-layout"><section class="card account-profile" aria-labelledby="profileHeading"><div class="account-profile-heading"><div class="account-avatar" aria-hidden="true">${esc((user?.fullName || 'U').trim().charAt(0).toUpperCase())}</div><div><span class="account-kicker">YOUR PROFILE</span><h2 id="profileHeading">Account Details</h2></div></div><dl><div><dt>Name</dt><dd>${esc(user?.fullName || '—')}</dd></div><div><dt>Email address</dt><dd>${esc(user?.email || '—')}</dd></div><div><dt>Account type</dt><dd><span class="account-role">${esc(role)}</span></dd></div></dl>${user?.role === 'admin' ? '<div class="account-manage"><strong>Account Management</strong><p>Create viewer accounts for dashboard access.</p><a class="btn ghost" href="#/users">Manage users</a> <a class="btn ghost" href="#/directory-settings">Organization directory</a></div>' : '<p><a href="#/directory-settings">Organization directory</a></p>'}</section>
      <section class="card account-security" aria-labelledby="securityHeading"><span class="account-kicker">ACCOUNT SECURITY</span><h2 id="securityHeading">Change Password</h2><p class="muted">Enter your current password and choose a new one.</p>
      <form id="changePasswordForm" class="account-form"><div class="field"><label for="currentPassword">Current password</label><div class="account-password"><input id="currentPassword" type="password" autocomplete="current-password" required><button type="button" class="account-reveal" data-password="currentPassword" data-label="current password" aria-label="Show current password" aria-pressed="false">Show</button></div></div>
      <div class="field"><label for="nextPassword">New password</label><div class="account-password"><input id="nextPassword" type="password" minlength="12" maxlength="128" autocomplete="new-password" aria-describedby="passwordHelp" required><button type="button" class="account-reveal" data-password="nextPassword" data-label="new password" aria-label="Show new password" aria-pressed="false">Show</button></div><p class="account-help" id="passwordHelp">Use 12 to 128 characters and choose a different password.</p></div>
      <div class="field"><label for="confirmPassword">Confirm new password</label><div class="account-password"><input id="confirmPassword" type="password" minlength="12" maxlength="128" autocomplete="new-password" required><button type="button" class="account-reveal" data-password="confirmPassword" data-label="password confirmation" aria-label="Show password confirmation" aria-pressed="false">Show</button></div></div>
      <div class="account-message" id="passwordMessage" role="status" aria-live="polite"></div><button class="btn" type="submit">Save password</button></form></section></div></section>`;
    const form = root.querySelector('#changePasswordForm');
    enablePasswordToggles(form);
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const message = root.querySelector('#passwordMessage');
      const button = form.querySelector('button[type="submit"]');
      const next = root.querySelector('#nextPassword').value;
      message.textContent = ''; message.className = 'account-message';
      if (next !== root.querySelector('#confirmPassword').value) { message.textContent = 'The new passwords do not match.'; message.classList.add('is-error'); root.querySelector('#confirmPassword').focus(); return; }
      if (next === root.querySelector('#currentPassword').value) { message.textContent = 'Choose a different password.'; message.classList.add('is-error'); root.querySelector('#nextPassword').focus(); return; }
      button.disabled = true; button.textContent = 'Saving…';
      try {
        await api('change-password', 'POST', { currentPassword: root.querySelector('#currentPassword').value, newPassword: next });
        form.reset(); form.querySelectorAll('[data-password]').forEach(toggle => { form.querySelector('#' + toggle.dataset.password).type = 'password'; toggle.textContent = 'Show'; toggle.setAttribute('aria-pressed', 'false'); toggle.setAttribute('aria-label', 'Show ' + toggle.dataset.label); });
        message.textContent = 'Password updated. Your other sessions have been signed out.'; message.classList.add('is-success');
      } catch (error) { message.textContent = error.message; message.classList.add('is-error'); }
      finally { button.disabled = false; button.textContent = 'Save password'; }
    });
  };
})();
