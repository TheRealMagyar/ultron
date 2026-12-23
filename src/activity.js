// The Napló page: what people do on the website, and the switches of the notifications.
i18n.add({
  'Napló': 'Activity',
  'Mutatás': 'Show',
  'Minden': 'Everything',
  'Belépések és fiókok': 'Sign-ins and accounts',
  'Admin műveletek': 'Admin changes',
  'Napló frissítése': 'Refresh activity',
  'Felhasználó, IP-cím vagy fájl': 'User, IP address or file',
  'Ki mit csinált a weboldalon. A bejegyzések 90 nap után törlődnek.': 'What people do on the website. Entries are deleted after 90 days.',
  'Mikor': 'When',
  'Ki': 'Who',
  'Mi történt': 'What happened',
  'IP-cím': 'IP address',
  'Eszköz': 'Device',
  'Régebbiek': 'Older',
  'Nincs bejegyzés.': 'No entries.',
  'A napló az adatbázishoz kapcsolódás után jelenik meg.': 'The log appears once you are connected to the database.',
  'A weboldal még nincs telepítve a szerverre.': 'The website is not installed on the server yet.',
  'A naplóhoz előbb frissíteni kell a weboldalt a szerveren.': 'The website on the server has to be updated first for the log.',
  'Nincs belépve': 'Not signed in',
  'Asztali app': 'Desktop app',
  'Ennyi helyre megosztva: {count}': 'Shared with: {count}',
  'Értesítések': 'Notifications',
  'Ha valaki belép vagy regisztrál a weboldalon': 'When someone signs in or registers on the website',
  'Ha valaki feltölt valamit a weboldalon': 'When someone uploads something on the website',
  'Túl sok hibás belépési próbáról is szól. Csak akkor jön értesítés, ha fut ez az alkalmazás. Ami közben történt, arról a következő indításkor kapsz összefoglalót.':
    'Also tells you about too many wrong sign-in attempts. Notifications come only while this app is running. You get a summary of what you missed at the next start.',
  'Belépett': 'Signed in',
  'Hibás jelszó': 'Wrong password',
  'Jó jelszó, hibás kétlépcsős kód': 'Right password, wrong two-factor code',
  'Túl sok belépési próba, letiltva': 'Too many sign-in attempts, blocked',
  'Kilépett': 'Signed out',
  'Regisztrált': 'Registered',
  'Megváltoztatta a jelszavát': 'Changed their password',
  'Új jelszót adott meg egy linkkel': 'Set a new password with a link',
  'Megváltoztatta az e-mail-címét': 'Changed their email address',
  'Bekapcsolta a kétlépcsős belépést': 'Turned two-factor sign-in on',
  'Kikapcsolta a kétlépcsős belépést': 'Turned two-factor sign-in off',
  'Megnyitott egy fájlt': 'Opened a file',
  'Letöltött egy fájlt': 'Downloaded a file',
  'Feltöltött egy fájlt': 'Uploaded a file',
  'Törölt egy fájlt': 'Deleted a file',
  'Megnyitott egy torrentfájlt': 'Opened a torrent file',
  'Hozzáadott egy sort egy táblához': 'Added a row to a table',
  'Módosította egy tábla sorát': 'Changed a row of a table',
  'Törölte egy tábla sorát': 'Deleted a row of a table',
  'Elindított egy projektet': 'Started a project',
  'Leállított egy projektet': 'Stopped a project',
  'Újraindított egy projektet': 'Restarted a project',
  'Létrehozott egy tárolót': 'Created a bucket',
  'Törölt egy tárolót': 'Deleted a bucket',
  'Hozzáadott egy torrentet': 'Added a torrent',
  'Elindított egy torrentet': 'Started a torrent',
  'Leállított egy torrentet': 'Stopped a torrent',
  'Törölt egy torrentet a fájljaival együtt': 'Deleted a torrent with its files',
  'Letöltött egy torrentfájlt': 'Downloaded a torrent file',
  'Megnyitott egy nyilvános linket': 'Opened a public link',
  'Letöltött egy nyilvános linkkel': 'Downloaded with a public link',
  'Nyilvános linket készített': 'Created a public link',
  'Módosította egy nyilvános link lejáratát': 'Changed when a public link expires',
  'Kikapcsolt egy nyilvános linket': 'Turned off a public link',
  'Módosított egy megosztást': 'Changed sharing',
  'Visszavont egy megosztást': 'Revoked a share',
  'Meghívót készített': 'Created an invite',
  'Törölt egy meghívót': 'Removed an invite',
  'Módosította egy felhasználó rangját': 'Changed a user’s rank',
  'Letiltott egy felhasználót': 'Disabled a user',
  'Engedélyezett egy felhasználót': 'Enabled a user',
  'Törölt egy felhasználót': 'Deleted a user',
  'Módosította egy felhasználó e-mail-címét': 'Changed a user’s email address',
  'Kikapcsolta egy felhasználó kétlépcsős belépését': 'Turned off a user’s two-factor sign-in',
  'Jelszólinket készített': 'Created a password link',
  'Mentett egy rangot': 'Saved a rank',
  'Törölt egy rangot': 'Deleted a rank',
  'Módosította az oldal beállításait': 'Changed the site settings',
});

const activity = (() => {
  const REFRESH_MS = 20_000;
  // The same names as in web/lib/activity-names.ts.
  const ACTIONS = {
    'login.ok': 'Belépett',
    'login.failed': 'Hibás jelszó',
    'login.wrong-code': 'Jó jelszó, hibás kétlépcsős kód',
    'login.blocked': 'Túl sok belépési próba, letiltva',
    logout: 'Kilépett',
    'user.registered': 'Regisztrált',
    'password.changed': 'Megváltoztatta a jelszavát',
    'password.reset': 'Új jelszót adott meg egy linkkel',
    'email.changed': 'Megváltoztatta az e-mail-címét',
    'two-factor.on': 'Bekapcsolta a kétlépcsős belépést',
    'two-factor.off': 'Kikapcsolta a kétlépcsős belépést',
    'file.viewed': 'Megnyitott egy fájlt',
    'file.downloaded': 'Letöltött egy fájlt',
    'file.uploaded': 'Feltöltött egy fájlt',
    'file.deleted': 'Törölt egy fájlt',
    'database.inserted': 'Hozzáadott egy sort egy táblához',
    'database.updated': 'Módosította egy tábla sorát',
    'database.deleted': 'Törölte egy tábla sorát',
    'project.start': 'Elindított egy projektet',
    'project.stop': 'Leállított egy projektet',
    'project.restart': 'Újraindított egy projektet',
    'bucket.created': 'Létrehozott egy tárolót',
    'bucket.deleted': 'Törölt egy tárolót',
    'torrent.added': 'Hozzáadott egy torrentet',
    'torrent.started': 'Elindított egy torrentet',
    'torrent.stopped': 'Leállított egy torrentet',
    'torrent.deleted': 'Törölt egy torrentet a fájljaival együtt',
    'torrent.viewed': 'Megnyitott egy torrentfájlt',
    'torrent.downloaded': 'Letöltött egy torrentfájlt',
    'link.viewed': 'Megnyitott egy nyilvános linket',
    'link.downloaded': 'Letöltött egy nyilvános linkkel',
    'link.created': 'Nyilvános linket készített',
    'link.changed': 'Módosította egy nyilvános link lejáratát',
    'link.removed': 'Kikapcsolt egy nyilvános linket',
    'share.changed': 'Módosított egy megosztást',
    'share.removed': 'Visszavont egy megosztást',
    'invite.created': 'Meghívót készített',
    'invite.revoked': 'Törölt egy meghívót',
    'user.rank': 'Módosította egy felhasználó rangját',
    'user.disabled': 'Letiltott egy felhasználót',
    'user.enabled': 'Engedélyezett egy felhasználót',
    'user.deleted': 'Törölt egy felhasználót',
    'user.email': 'Módosította egy felhasználó e-mail-címét',
    'user.two-factor-off': 'Kikapcsolta egy felhasználó kétlépcsős belépését',
    'user.password-link': 'Jelszólinket készített',
    'rank.saved': 'Mentett egy rangot',
    'rank.deleted': 'Törölt egy rangot',
    'settings.changed': 'Módosította az oldal beállításait',
  };
  const WARNINGS = ['login.failed', 'login.wrong-code', 'login.blocked'];

  const byId = (id) => document.getElementById(id);
  const main = byId('activity-main');
  const sidebar = byId('activity-sidebar');
  const groups = [...sidebar.querySelectorAll('button[data-group]')];
  const search = byId('activity-search');
  const refreshButton = byId('activity-refresh');
  const table = byId('activity-table');
  const body = byId('activity-rows');
  const empty = byId('activity-empty');
  const error = byId('activity-error');
  const older = byId('activity-older');
  const cta = byId('activity-connect');
  const switches = { logins: byId('notify-logins'), uploads: byId('notify-uploads') };

  let connected = false;
  let visible = false;
  let group = '';
  let rows = [];
  let next = null;
  let loadedMore = false;
  let run = 0;
  let timer = null;
  let typing = null;

  function cell(className, text) {
    const td = document.createElement('td');
    if (className) td.className = className;
    td.textContent = text;
    return td;
  }

  function nameOf(row) {
    // Usernames cannot hold a space, so this can only come from the app itself.
    if (row.username === 'Desktop app') return i18n.t('Asztali app');
    return row.username || i18n.t('Nincs belépve');
  }

  function renderRow(row) {
    const tr = document.createElement('tr');
    const when = new Date(row.at).toLocaleString(i18n.locale, { dateStyle: 'medium', timeStyle: 'short' });
    const what = cell('', '');
    const title = document.createElement('span');
    title.textContent = Object.hasOwn(ACTIONS, row.action) ? i18n.t(ACTIONS[row.action]) : row.action;
    title.classList.toggle('warning', WARNINGS.includes(row.action));
    what.append(title);
    const detail = row.action === 'share.changed' && row.detail ? i18n.t('Ennyi helyre megosztva: {count}', { count: row.detail }) : row.detail;
    const more = [row.target, detail].filter(Boolean).join(' · ');
    if (more) {
      const small = document.createElement('small');
      small.textContent = more;
      what.append(small);
    }
    tr.append(cell('when', when), cell('', nameOf(row)), what, cell('address', row.address || '–'), cell('', row.device || '–'));
    return tr;
  }

  function render(message = '') {
    i18n.setMessage(error, message);
    error.classList.toggle('hidden', !message);
    body.replaceChildren(...rows.map(renderRow));
    table.classList.toggle('hidden', !rows.length);
    empty.classList.toggle('hidden', rows.length > 0 || Boolean(message));
    i18n.setText(empty, connected ? 'Nincs bejegyzés.' : 'A napló az adatbázishoz kapcsolódás után jelenik meg.');
    older.classList.toggle('hidden', !next);
    cta.classList.toggle('hidden', connected);
    refreshButton.disabled = !connected;
    search.disabled = !connected;
  }

  async function load({ more = false } = {}) {
    clearTimeout(timer);
    if (!connected || !visible) return;
    run += 1;
    const current = run;
    older.disabled = true;
    const result = await window.api.activity.list({ group, search: search.value, before: more ? next : null });
    if (current !== run) return;
    older.disabled = false;
    const before = JSON.stringify(rows);
    if (result.ok) {
      rows = more ? [...rows, ...result.rows] : result.rows;
      next = result.older;
      loadedMore = more;
    } else if (!more) {
      rows = [];
      next = null;
    }
    // Drawing the same rows again would only clear the selected text.
    if (!result.ok || !error.classList.contains('hidden') || !rows.length || JSON.stringify(rows) !== before) {
      render(result.ok ? '' : result.message);
    }
    // Someone reading the older entries must not lose their place.
    if (visible && result.ok && !loadedMore) timer = setTimeout(load, REFRESH_MS);
  }

  function show(value) {
    visible = value;
    main.classList.toggle('hidden', !value);
    if (value) load();
    else clearTimeout(timer);
  }

  function setConnected(value) {
    connected = value;
    run += 1;
    rows = [];
    next = null;
    render();
    load();
  }

  groups.forEach((button) => button.addEventListener('click', () => {
    group = button.dataset.group;
    groups.forEach((item) => item.classList.toggle('active', item === button));
    load();
  }));
  search.addEventListener('input', () => {
    clearTimeout(typing);
    typing = setTimeout(load, 300);
  });
  refreshButton.addEventListener('click', () => load());
  older.addEventListener('click', () => load({ more: true }));
  cta.addEventListener('click', () => openSettings());
  window.addEventListener('languagechange-app', () => render(error.classList.contains('hidden') ? '' : error.textContent));
  window.api.activity.onOpen(() => switchService('activity'));

  Object.values(switches).forEach((input) => input.addEventListener('change', () => (
    window.api.activity.saveSettings({ logins: switches.logins.checked, uploads: switches.uploads.checked })
  )));
  window.api.activity.getSettings().then((result) => {
    if (!result.ok) return;
    switches.logins.checked = result.logins;
    switches.uploads.checked = result.uploads;
  });

  render();
  return { sidebar, show, setConnected };
})();
