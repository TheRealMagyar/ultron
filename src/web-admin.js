// The admin account of the website in the Settings.
const webAdmin = (() => {
  const byId = (id) => document.getElementById(id);
  const form = byId('web-admin-form');
  const username = byId('web-admin-name');
  const password = byId('web-admin-password');
  const again = byId('web-admin-again');
  const error = byId('web-admin-error');
  const notice = byId('web-admin-notice');
  const submit = byId('web-admin-submit');

  function showMessage(node, message = '') {
    if (message) i18n.setMessage(node, message);
    node.classList.toggle('hidden', !message);
  }

  function clearPasswords() {
    password.value = '';
    again.value = '';
  }

  function showAdmin(name) {
    username.value = name;
    i18n.setMessage(password, name ? 'Üresen marad a régi' : '', 'placeholder');
    i18n.setMessage(submit, name ? 'Mentés' : 'Admin létrehozása');
  }

  async function setConnection(connected) {
    clearPasswords();
    showMessage(error);
    showMessage(notice);
    showAdmin('');
    submit.disabled = true;
    if (!connected) {
      showMessage(notice, 'Az adatbázishoz kapcsolódás után állítható be.');
      return;
    }
    const result = await window.api.webAdmin.get();
    if (!result.ok) {
      showMessage(error, result.message);
      return;
    }
    showAdmin(result.username);
    submit.disabled = false;
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    submit.disabled = true;
    showMessage(error);
    showMessage(notice);
    const result = await window.api.webAdmin.save({
      username: username.value,
      password: password.value,
      again: again.value,
    });
    submit.disabled = false;
    if (!result.ok) {
      showMessage(error, result.message);
      return;
    }
    clearPasswords();
    showAdmin(result.username);
    if (result.created) showMessage(notice, 'Kész az admin fiók, most már beléphetsz vele a weboldalon.');
    else if (result.passwordChanged) showMessage(notice, 'Mentve. A weboldalon mindenhol újra be kell lépned.');
    else showMessage(notice, 'Mentve.');
  });

  return { setConnection };
})();
