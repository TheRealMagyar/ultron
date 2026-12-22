// The databases of the server: the list, a new one for an application, and how to connect to it.
i18n.add({
  'Rendszer-adatbázisok': 'System databases',
  'Ezeket a szerver részei használják. Megnézheted őket, de módosítani és törölni nem lehet.': 'The parts of the server use these. You can look at them, but they cannot be changed or deleted.',
  'Csak megtekinthető': 'View only',
  'Ez rendszer-adatbázis, ezért csak megtekinthető, módosítani nem lehet.': 'This is a system database, so it can only be viewed, not changed.',
  'Rendszer-adatbázisban csak olvasó lekérdezés futtatható: SELECT, WITH, TABLE, VALUES, SHOW vagy EXPLAIN.': 'Only reading queries can run in a system database: SELECT, WITH, TABLE, VALUES, SHOW or EXPLAIN.',
  'Ezt a nevet a szerver használja. Válassz másikat.': 'The server uses this name. Choose another one.',
  'Adatbázisok': 'Databases',
  'Összes adatbázis': 'All databases',
  'Új adatbázis': 'New database',
  'Csatlakozás': 'Connect',
  'Az adatbázis neve': 'Name of the database',
  'Felhasználó': 'User',
  'Jelszó': 'Password',
  'Új véletlen jelszó': 'New random password',
  'Másold ki, mert később nem nézhető meg, csak újat lehet beállítani.': 'Copy it now. It cannot be shown later, only replaced.',
  'Cím az interneten (nem kötelező)': 'Address on the internet (optional)',
  'Cím az interneten': 'Address on the internet',
  'Üresen hagyva az adatbázis nem érhető el az internetről.': 'If left empty, the database cannot be reached from the internet.',
  'Saját címhez előbb be kell kapcsolni ezt a szerveren.': 'Own addresses have to be turned on on the server first.',
  'Az alkalmazás saját adatbázisa': 'The main database of the app',
  'A szerver használja': 'Used by the server',
  'Csak otthonról érhető el': 'Only at home',
  'Csak ezen az alkalmazáson át érhető el': 'Only through this app',
  'Adatbázis neve': 'Database',
  'Másolás': 'Copy',
  'Másolva': 'Copied',
  'nem nézhető meg': 'cannot be shown',
  'Belépési adatok': 'Sign-in details',
  'Otthoni hálózaton': 'On the home network',
  'Bármelyik PostgreSQL-t ismerő programban használható.': 'Works in any program that knows PostgreSQL.',
  'Bárhonnan, Node.js programból': 'From anywhere, in a Node.js program',
  'Kell hozzá a pg és a ws csomag. A jelszó a DATABASE_PASSWORD környezeti változóból jön.': 'It needs the pg and ws packages. The password comes from the DATABASE_PASSWORD environment variable.',
  'Bárhonnan, bármilyen más programból': 'From anywhere, in any other program',
  'Indítsd el ezt azon a gépen, ahol a program fut. Amíg fut, a program a lenti címen éri el az adatbázist. Kell hozzá a Cloudflare ingyenes cloudflared programja.': 'Start this on the machine where the program runs. While it runs, the program reaches the database at the address below. It needs the free cloudflared program of Cloudflare.',
  'Ennek az adatbázisnak még nincs címe, és az otthoni hálózaton sem érhető el közvetlenül. Adj neki címet, hogy más programok is csatlakozhassanak.': 'This database has no address yet, and it cannot be reached directly on the home network either. Give it an address so that other programs can connect.',
  'Cím beállítása': 'Set address',
  'Új jelszó': 'New password',
  'Adatbázis törlése': 'Delete database',
  'Adatbázis végleges törlése': 'Delete database permanently',
  'Az adatbázis minden táblájával együtt törlődik, és a rá épülő programok leállnak. A törléshez írd be a nevét: {name}': 'The database is deleted with all its tables, and the programs that use it stop working. To delete it, type its name: {name}',
  'A beírt név nem egyezik az adatbázis nevével.': 'The name you typed does not match the name of the database.',
  'Adj nevet az adatbázisnak.': 'Give the database a name.',
  'Adj nevet a felhasználónak.': 'Give the user a name.',
  'Az adatbázis neve kisbetűvel kezdődjön, és csak ékezet nélküli kisbetű, szám és aláhúzás legyen benne.': 'The name of the database must start with a lowercase letter and contain only unaccented lowercase letters, digits and underscores.',
  'A felhasználó neve kisbetűvel kezdődjön, és csak ékezet nélküli kisbetű, szám és aláhúzás legyen benne.': 'The name of the user must start with a lowercase letter and contain only unaccented lowercase letters, digits and underscores.',
  'A jelszó legalább 20 karakter legyen, és legalább 10 különböző karakter legyen benne. A frissítés gomb készít egy megfelelőt.': 'The password must have at least 20 characters, 10 of them different. The refresh button makes a suitable one.',
  'A jelszóban csak ékezet nélküli betű, szám és írásjel lehet, szóköz nem.': 'The password can contain only unaccented letters, digits and punctuation, no spaces.',
  'Ilyen nevű adatbázis már van.': 'A database with this name already exists.',
  'Ilyen nevű felhasználó már van. Válassz másik nevet.': 'A user with this name already exists. Choose another name.',
  'Ez az adatbázis már nem létezik.': 'This database no longer exists.',
  'Az adatbázist most más használja. Próbáld újra kicsit később.': 'Something else is using the database right now. Try again a little later.',
  'Ezt az adatbázist itt nem lehet módosítani.': 'This database cannot be changed here.',
  'Ez a cím nem jó. Csak kisbetű, szám és kötőjel lehet benne.': 'This address is not valid. It can contain only lowercase letters, digits and hyphens.',
  'Ezt a címet már más használja.': 'Something else already uses this address.',
  'A szerveren még nincs bekapcsolva, hogy az adatbázisok saját címet kapjanak.': 'Own addresses for databases are not turned on on the server yet.',
  'A szerveren futó átjárót frissíteni kell, mielőtt az adatbázisok saját címet kaphatnak.': 'The gateway on the server has to be updated before databases can get their own address.',
});

ICONS.lock ??= '<rect class="tone" x="5" y="10.500" width="14" height="10" rx="2"/><path d="M8 10.500V7.500a4 4 0 0 1 8 0v3"/><circle class="solid" cx="12" cy="15.500" r="1.500"/>';
ICONS.check ??= '<path d="m5 12.500 4.500 4.500L19 7.500"/>';

const databases = (() => {
  const { t } = i18n;
  const api = window.api.databases;
  const byId = (id) => document.getElementById(id);
  const ui = {
    list: byId('databases-list'),
    connect: byId('databases-connect'),
    create: byId('databases-create'),
    title: byId('databases-title'),
    submit: byId('databases-submit'),
    name: byId('databases-name'),
    user: byId('databases-user'),
    password: byId('databases-password'),
    address: byId('databases-address'),
    domain: byId('databases-domain'),
    addressHint: byId('databases-address-hint'),
    fields: [...document.querySelectorAll('#databases-dialog [data-field]')],
  };
  const PASSWORD_BYTES = 24;
  const COPIED_MS = 1500;
  // The local port in the example: 5432 can be taken by a PostgreSQL on the same machine.
  const LOCAL_PORT = 5433;

  // From setup(): the parts of the database page that this uses.
  let page = null;
  let form = null;
  let state = null;
  let run = 0;
  // Passwords set since the app was started, so that they can be copied. They are not saved.
  const passwords = new Map();

  function node(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  function randomPassword() {
    const bytes = crypto.getRandomValues(new Uint8Array(PASSWORD_BYTES));
    return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_');
  }

  async function read() {
    run += 1;
    const mine = run;
    const result = await api.list();
    if (result.ok && mine === run) {
      state = result;
      render();
    }
    return result;
  }

  function clear() {
    run += 1;
    state = null;
    passwords.clear();
    ui.list.replaceChildren();
    ui.connect.replaceChildren();
    form.dialog.close();
  }

  function show({ list, connect }) {
    ui.list.classList.toggle('hidden', !list);
    ui.create.classList.toggle('hidden', !list);
    ui.connect.classList.toggle('hidden', !connect);
  }

  function describe(item) {
    if (item.main) return t('Az alkalmazás saját adatbázisa');
    if (item.system) return t('Csak megtekinthető');
    if (!item.managed) return t('A szerver használja');
    if (item.address) return item.address;
    return t(state.home ? 'Csak otthonról érhető el' : 'Csak ezen az alkalmazáson át érhető el');
  }

  function render() {
    if (!state) return;
    const cardOf = (item) => {
      const card = node('button', 'db-card card');
      card.type = 'button';
      const copy = node('span', 'db-card-copy');
      copy.append(node('strong', '', item.name), node('span', '', `${describe(item)} · ${formatBytes(item.bytes)}`));
      card.append(createIcon('database'), copy);
      if (item.system) {
        const lock = createIcon('lock');
        lock.classList.add('db-card-lock');
        card.append(lock);
      }
      card.title = item.name;
      card.addEventListener('click', () => page.openDatabase(item));
      return card;
    };
    const system = state.databases.filter((item) => item.system);
    ui.list.replaceChildren(...state.databases.filter((item) => !item.system).map(cardOf));
    if (!system.length) return;
    const heading = node('div', 'databases-system');
    heading.append(
      node('h3', '', t('Rendszer-adatbázisok')),
      node('p', 'hint', t('Ezeket a szerver részei használják. Megnézheted őket, de módosítani és törölni nem lehet.')),
    );
    ui.list.append(heading, ...system.map(cardOf));
  }

  // How to connect

  function copyButton(text) {
    const element = page.button('Másolás', 'copy', '', async () => {
      const result = await api.copy({ text });
      if (!result.ok) return;
      element.replaceChildren(createIcon('check'));
      element.setAttribute('aria-label', t('Másolva'));
      setTimeout(() => {
        element.replaceChildren(createIcon('copy'));
        element.setAttribute('aria-label', t('Másolás'));
      }, COPIED_MS);
    });
    return element;
  }

  function fact(label, value) {
    const row = node('div', 'databases-fact');
    row.append(node('dt', '', t(label)));
    if (value) {
      const content = node('dd');
      content.append(node('code', '', value));
      row.append(content, copyButton(value));
    } else {
      row.append(node('dd', 'hint', t('nem nézhető meg')));
    }
    return row;
  }

  function example(title, hint, code) {
    const section = node('section', 'databases-example');
    const block = node('div', 'databases-code');
    block.append(node('pre', '', code), copyButton(code));
    section.append(node('h3', '', t(title)), node('p', 'hint', t(hint)), block);
    return section;
  }

  function url(item, host, port) {
    const password = passwords.get(item.name);
    const login = `${item.owner}:${password ? encodeURIComponent(password) : 'PASSWORD'}`;
    return `postgresql://${login}@${host}:${port}/${item.name}`;
  }

  function nodeExample(item) {
    return `const { Pool } = require('pg');
const WebSocket = require('ws');

function openStream() {
  const socket = new WebSocket('wss://${item.address}');
  const stream = WebSocket.createWebSocketStream(socket);
  stream.setNoDelay = stream.setKeepAlive = stream.ref = stream.unref = () => stream;
  stream.connect = () => socket.once('open', () => stream.emit('connect'));
  socket.once('close', () => stream.destroy());
  return stream;
}

const pool = new Pool({
  stream: openStream,
  database: '${item.name}',
  user: '${item.owner}',
  password: process.env.DATABASE_PASSWORD,
});
// A lost connection is replaced by the pool.
pool.on('error', () => {});`;
  }

  function actionButton(label, className, onClick) {
    const element = node('button', `btn ${className}`, t(label));
    element.type = 'button';
    element.addEventListener('click', onClick);
    return element;
  }

  function renderConnect(item) {
    if (!state || !item?.managed) {
      ui.connect.replaceChildren();
      return;
    }
    const actions = node('div', 'databases-actions');
    actions.append(
      actionButton('Cím beállítása', '', () => openForm('address', item)),
      actionButton('Új jelszó', '', () => openForm('password', item)),
      actionButton('Adatbázis törlése', 'danger', () => removeDatabase(item)),
    );
    const facts = node('dl', 'databases-facts card');
    if (item.address) facts.append(fact('Cím az interneten', item.address));
    if (state.home) facts.append(fact('Otthoni hálózaton', `${state.home.host}:${state.home.port}`));
    facts.append(
      fact('Adatbázis neve', item.name),
      fact('Felhasználó', item.owner),
      fact('Jelszó', passwords.get(item.name)),
    );

    const examples = [];
    if (item.address) {
      examples.push(example(
        'Bárhonnan, Node.js programból',
        'Kell hozzá a pg és a ws csomag. A jelszó a DATABASE_PASSWORD környezeti változóból jön.',
        nodeExample(item),
      ), example(
        'Bárhonnan, bármilyen más programból',
        'Indítsd el ezt azon a gépen, ahol a program fut. Amíg fut, a program a lenti címen éri el az adatbázist. Kell hozzá a Cloudflare ingyenes cloudflared programja.',
        `cloudflared access tcp --hostname ${item.address} --url 127.0.0.1:${LOCAL_PORT}\n\n${url(item, '127.0.0.1', LOCAL_PORT)}`,
      ));
    }
    if (state.home) {
      examples.push(example(
        'Otthoni hálózaton',
        'Bármelyik PostgreSQL-t ismerő programban használható.',
        url(item, state.home.host, state.home.port),
      ));
    }
    if (!examples.length) {
      examples.push(node('p', 'hint', t('Ennek az adatbázisnak még nincs címe, és az otthoni hálózaton sem érhető el közvetlenül. Adj neki címet, hogy más programok is csatlakozhassanak.')));
    }
    ui.connect.replaceChildren(actions, facts, ...examples);
  }

  // The same dialog makes a new database, and changes the password or the address of one.

  const FORMS = {
    create: { title: 'Új adatbázis', submit: 'Létrehozás', fields: ['name', 'user', 'password', 'address'], focus: 'name' },
    password: { title: 'Új jelszó', submit: 'Mentés', fields: ['password'], focus: 'password' },
    address: { title: 'Cím beállítása', submit: 'Mentés', fields: ['address'], focus: 'address' },
  };

  function readAddress() {
    const label = ui.address.value.trim().toLowerCase();
    if (!label || !state?.domain) return '';
    // The full address can be typed too.
    return label.endsWith(`.${state.domain}`) ? label : `${label}.${state.domain}`;
  }

  function openForm(kind, item = null) {
    const { title, submit, fields, focus } = FORMS[kind];
    i18n.setText(ui.title, title);
    i18n.setText(ui.submit, submit);
    ui.fields.forEach((field) => field.classList.toggle('hidden', !fields.includes(field.dataset.field)));
    ui.name.value = '';
    ui.user.value = '';
    ui.password.value = randomPassword();
    const domain = state?.domain || '';
    ui.address.disabled = !domain;
    ui.address.value = item?.address && domain ? item.address.slice(0, -domain.length - 1) : '';
    ui.domain.textContent = domain ? `.${domain}` : '';
    i18n.setMessage(ui.addressHint, state?.gateError || (domain
      ? 'Üresen hagyva az adatbázis nem érhető el az internetről.'
      : 'Saját címhez előbb be kell kapcsolni ezt a szerveren.'));

    const password = () => ui.password.value;
    const work = {
      create: async () => {
        const result = await api.create({
          name: ui.name.value, user: ui.user.value || ui.name.value, password: password(), address: readAddress(),
        });
        if (result.ok) passwords.set(result.name, password());
        return result;
      },
      password: async () => {
        const result = await api.setPassword({ name: item.name, password: password() });
        if (result.ok) passwords.set(item.name, password());
        return result;
      },
      address: () => api.setAddress({ name: item.name, address: readAddress() }),
    }[kind];
    form.open({
      submit: work,
      done: async (result) => {
        if (kind !== 'create') {
          await page.reload();
          return;
        }
        const fresh = await read();
        const made = fresh.ok && fresh.databases.find((entry) => entry.name === result.name);
        // The password can be copied only now, so this is the first thing to see.
        if (made) await page.openDatabase(made, 'connect');
      },
    });
    ui[focus].focus();
    if (kind === 'password') ui.password.select();
  }

  function removeDatabase(item) {
    page.askTyped({
      title: 'Adatbázis végleges törlése',
      text: 'Az adatbázis minden táblájával együtt törlődik, és a rá épülő programok leállnak. A törléshez írd be a nevét: {name}',
      name: item.name,
      wrong: 'A beírt név nem egyezik az adatbázis nevével.',
      submit: () => api.remove({ name: item.name }),
      done: async () => {
        passwords.delete(item.name);
        await page.showDatabases();
        await refreshTables();
      },
    });
  }

  function setup(parts) {
    page = parts;
    form = page.setupForm('databases-dialog');
    ui.create.addEventListener('click', () => openForm('create'));
    byId('databases-generate').addEventListener('click', () => { ui.password.value = randomPassword(); });
    // The user gets the name of the database until something else is typed.
    let followed = '';
    ui.name.addEventListener('input', () => {
      if (!ui.user.value || ui.user.value === followed) ui.user.value = ui.name.value;
      followed = ui.name.value;
    });
  }

  return { setup, read, render, renderConnect, show, clear };
})();
