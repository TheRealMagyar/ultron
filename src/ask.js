// The Ask page and the AI settings.
i18n.add({
  'Kérdezz': 'Ask',
  'Kérdezz az adatbázisodról': 'Ask about your database',
  'Új beszélgetés': 'New conversation',
  'Példák': 'Examples',
  'Milyen tábláim vannak, és mi van bennük?': 'What tables do I have, and what is in them?',
  'Melyik táblában van a legtöbb sor?': 'Which table has the most rows?',
  'Mennyi helyet foglal az adatbázisom?': 'How much space does my database use?',
  'Rendben van az adatbázisom állapota?': 'Is my database healthy?',
  'Kérdés': 'Question',
  'Például: hány sor van az egyes tábláimban?': 'For example: how many rows are in each of my tables?',
  'Küldés': 'Send',
  'Gondolkodik...': 'Thinking...',
  'Megszakítva.': 'Stopped.',
  'Kérdezz magyarul, az AI kikeresi a választ az adatbázisodból. Csak olvasni tud, módosítani nem.':
    'Ask in your own words and the AI finds the answer in your database. It can only read, not change anything.',
  'A kérdésekhez egytokenes kapcsolat kell.': 'Questions need a connection with a token.',
  'Az adatbázis MCP-je nincs beállítva a szerver átjáróján.': 'The database MCP is not set up in the server gateway.',
  'Az adatbázis MCP-je most nem fut a szerveren.': 'The database MCP is not running on the server right now.',
  'Válaszd ki a Beállításokban, melyik AI válaszoljon.': 'Choose in the Settings which AI should answer.',
  'AI beállítása': 'Set up AI',
  'A kérdésed és a lekérdezett adatok az Anthropichoz kerülnek. A használatot az Anthropic a saját API-kulcsodra számlázza.':
    'Your question and the data it reads are sent to Anthropic. Anthropic bills the use to your own API key.',
  'A kérdésed és a lekérdezett adatok ide kerülnek: {host}': 'Your question and the data it reads are sent to: {host}',
  'SQL futtatása': 'Running SQL',
  'Sémák listázása': 'Listing schemas',
  'Táblák listázása': 'Listing tables',
  'Tábla szerkezete': 'Table structure',
  'Lekérdezés elemzése': 'Analysing a query',
  'Adatbázis állapota': 'Database health',
  'Adatbázis-művelet: {name}': 'Database tool: {name}',
  '{label} (nem sikerült)': '{label} (failed)',
  'Melyik AI válaszoljon?': 'Which AI should answer?',
  'Saját AI': 'Custom AI',
  'API-kulcs': 'API key',
  'API-kulcs (ha kell)': 'API key (if needed)',
  'Modell': 'Model',
  'Claude Opus 5.6 (legokosabb)': 'Claude Opus 5.6 (smartest)',
  'Claude Sonnet 5.6 (olcsóbb)': 'Claude Sonnet 5.6 (cheaper)',
  'Claude Haiku 5.5 (legolcsóbb)': 'Claude Haiku 5.5 (cheapest)',
  'Kulcsot itt készíthetsz: platform.claude.com. A kulcs titkosítva marad ezen a gépen.':
    'Create a key at platform.claude.com. It stays encrypted on this computer.',
  'Bármi, ami az OpenAI-féle formátumot és az eszközhasználatot ismeri. LM Studio: http://localhost:1234/v1, Ollama: http://localhost:11434/v1':
    'Anything that supports the OpenAI format and tool use. LM Studio: http://localhost:1234/v1, Ollama: http://localhost:11434/v1',
  'Mentve.': 'Saved.',
  'Mentve. A kulcsot ezen a gépen nem lehet titkosítva tárolni, ezért a következő indításkor újra kell.':
    'Saved. The key cannot be stored encrypted on this computer, so you will need to enter it again next time.',
  'Mentve, nem kell beírni': 'Saved, no need to enter it',
  'Az adatbázis más AI-programokban': 'The database in other AI programs',
  'Más AI-programok is kérdezhetnek ezen a gépen': 'Other AI programs on this computer can ask too',
  'Bekapcsolva a felhasználói fiókodban futó bármelyik program olvashatja az adatbázist, amíg a Home Server nyitva van, például a Claude asztali alkalmazása. Jelszót és tokent nem kapnak.':
    'When this is on, any program running in your user account can read the database while Home Server is open, for example the Claude desktop app. They get no password or token.',
  'Hozzáadás a Claude-hoz': 'Add to Claude',
  'Beállítás másolása más programhoz': 'Copy settings for another program',
  'Hozzáadva. Lépj ki teljesen a Claude-ból, majd nyisd meg újra.': 'Added. Quit Claude completely, then open it again.',
  'A vágólapra másolva. Illeszd be a másik program MCP-beállításai közé.': 'Copied. Paste it into the MCP settings of the other program.',
  'Az adatbázis MCP-je most nem érhető el. Kapcsolódj a szerverhez a Beállításokban.': 'The database MCP cannot be reached right now. Connect to the server in the Settings.',
  'Az adatbázis MCP-je nem válaszolt.': 'The database MCP did not answer.',
  'Már fut egy másik Home Server ablak, az szolgálja ki a többi AI-programot.': 'Another Home Server window is already running and serves the other AI programs.',
  'Az AI beállításait tároló fájl sérült.': 'The file with the AI settings is damaged.',
  'Az AI címe nem érvényes. Így kezdődjön: http:// vagy https://': 'The AI address is not valid. It must start with http:// or https://',
  'Ismeretlen modell.': 'Unknown model.',
  'Add meg a modell nevét.': 'Enter the name of the model.',
  'Add meg a Claude API-kulcsodat.': 'Enter your Claude API key.',
  'Add meg a Claude API-kulcsodat a Beállításokban.': 'Enter your Claude API key in the Settings.',
  'Add meg az AI címét a Beállításokban.': 'Enter the address of the AI in the Settings.',
  'A mentett API-kulcs nem fejthető vissza ezen a gépen. Add meg újra a Beállításokban.': 'The saved API key cannot be decrypted on this computer. Enter it again in the Settings.',
  'Az AI nem érhető el: {address}': 'The AI cannot be reached: {address}',
  'Az AI nem fogadta el az API-kulcsot. Ellenőrizd a Beállításokban.': 'The AI did not accept the API key. Check it in the Settings.',
  'Az AI nem ismeri ezt a modellt vagy címet. Ellenőrizd a Beállításokban.': 'The AI does not know this model or address. Check it in the Settings.',
  'Az AI most nem fogad több kérést: túl sok volt egyszerre, vagy elfogyott a kereted.': 'The AI accepts no more requests right now: there were too many at once, or your quota has run out.',
  'Az AI most túlterhelt vagy hibás. Próbáld újra később.': 'The AI is overloaded or failing right now. Try again later.',
  'Nincs elég egyenleg az Anthropic-fiókodban. A platform.claude.com oldalon tölthetsz fel.': 'Your Anthropic account does not have enough credit. You can add some at platform.claude.com.',
  'Az AI hibát jelzett: {message}': 'The AI reported an error: {message}',
  'Az AI erre a kérdésre nem válaszol.': 'The AI does not answer this question.',
  'A válasz túl hosszú lett. Kérdezz szűkebben, vagy kezdj új beszélgetést.': 'The answer got too long. Ask something narrower, or start a new conversation.',
  'Az AI válasza félbeszakadt. Próbáld újra.': 'The answer was cut off. Try again.',
  'Az AI túl sok lépés után sem jutott válaszra. Kérdezz szűkebben.': 'The AI found no answer after too many steps. Ask something narrower.',
  'Előbb várd meg az előző választ.': 'Wait for the previous answer first.',
  'Írj be egy kérdést.': 'Type a question.',
  'Nem találom a Claude asztali alkalmazást ezen a gépen.': 'The Claude desktop app was not found on this computer.',
  'Ehhez a .deb csomagból telepített Home Server kell, az AppImage változattal nem működik.': 'This needs the Home Server installed from the .deb package, it does not work with the AppImage.',
  'A Claude beállításfájlja hibás, ezért nem nyúltam hozzá: {file}': 'The Claude settings file is damaged, so it was left alone: {file}',
});

const ask = (() => {
  const TOOL_LABELS = {
    execute_sql: 'SQL futtatása',
    list_schemas: 'Sémák listázása',
    list_objects: 'Táblák listázása',
    get_object_details: 'Tábla szerkezete',
    explain_query: 'Lekérdezés elemzése',
    analyze_db_health: 'Adatbázis állapota',
  };

  const byId = (id) => document.getElementById(id);
  const main = byId('ask-main');
  const sidebar = byId('ask-sidebar');
  const log = byId('ask-log');
  const empty = byId('ask-empty');
  const form = byId('ask-form');
  const input = byId('ask-input');
  const send = byId('ask-send');
  const stop = byId('ask-stop');
  const newButton = byId('ask-new');
  const setup = byId('ask-setup');
  const privacy = byId('ask-privacy');
  const examples = [...sidebar.querySelectorAll('.ask-examples button')];

  const settingsForm = byId('ask-settings');
  const providers = [...document.querySelectorAll('input[name="ask-provider"]')];
  const claudeFields = byId('ask-claude-fields');
  const customFields = byId('ask-custom-fields');
  const settingsError = byId('ask-settings-error');
  const settingsNotice = byId('ask-settings-notice');
  const share = byId('ask-share');
  const shareError = byId('ask-share-error');
  const shareNotice = byId('ask-share-notice');
  const addToClaude = byId('ask-add-claude');

  let connection = null;
  let current = null;
  let busy = false;
  let answer = null;

  function element(tag, className = '', text = '') {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.textContent = text;
    return node;
  }

  // The text of the AI never gets on the page as HTML, only these formats work in it.
  function appendInline(parent, text) {
    for (const part of text.split(/(`[^`]+`|\*\*[^*]+\*\*)/)) {
      if (/^`[^`]+`$/.test(part)) parent.append(element('code', '', part.slice(1, -1)));
      else if (/^\*\*[^*]+\*\*$/.test(part)) parent.append(element('strong', '', part.slice(2, -2)));
      else parent.append(part);
    }
    return parent;
  }

  function splitRow(line) {
    return line.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((cell) => cell.trim().replaceAll('\\|', '|'));
  }

  function createTable(lines) {
    const table = document.createElement('table');
    const [head, , ...body] = lines.map(splitRow);
    const addRow = (parent, cells, tag) => {
      const row = document.createElement('tr');
      row.append(...cells.map((text) => appendInline(document.createElement(tag), text)));
      parent.append(row);
    };
    addRow(table.createTHead(), head, 'th');
    const rows = table.createTBody();
    body.forEach((cells) => addRow(rows, cells, 'td'));
    const box = element('div', 'ask-table');
    box.append(table);
    return box;
  }

  function renderText(target, text) {
    const lines = text.split('\n');
    const blocks = [];
    let index = 0;
    const take = (matches) => {
      const start = index;
      while (index < lines.length && matches(lines[index])) index += 1;
      return lines.slice(start, index);
    };
    const isRow = (line) => /^\s*\|.*\|\s*$/.test(line);
    const isBullet = (line) => /^\s*[-*] /.test(line);
    const isNumbered = (line) => /^\s*\d+[.)] /.test(line);
    const isSpecial = (line) => !line.trim() || isRow(line) || isBullet(line) || isNumbered(line) || /^(```|#{1,6} )/.test(line);

    while (index < lines.length) {
      const line = lines[index];
      if (!line.trim()) {
        index += 1;
      } else if (line.startsWith('```')) {
        index += 1;
        blocks.push(element('pre', '', take((next) => !next.startsWith('```')).join('\n')));
        index += 1;
      } else if (/^#{1,6} /.test(line)) {
        index += 1;
        blocks.push(appendInline(element('h4'), line.replace(/^#+ /, '')));
      } else if (isRow(line) && /^[\s|:-]+$/.test(lines[index + 1] || '')) {
        blocks.push(createTable(take(isRow)));
      } else if (isBullet(line) || isNumbered(line)) {
        const matches = isBullet(line) ? isBullet : isNumbered;
        const list = document.createElement(matches === isBullet ? 'ul' : 'ol');
        list.append(...take(matches).map((item) => (
          appendInline(document.createElement('li'), item.replace(/^\s*([-*]|\d+[.)]) /, ''))
        )));
        blocks.push(list);
      } else {
        index += 1;
        const rest = take((next) => !isSpecial(next));
        blocks.push(appendInline(element('p'), [line, ...rest].join('\n')));
      }
    }
    target.replaceChildren(...blocks);
  }

  function scrollDown() {
    log.scrollTop = log.scrollHeight;
  }

  function isNearEnd() {
    return log.scrollHeight - log.scrollTop - log.clientHeight < 60;
  }

  function startAnswer() {
    const box = element('div', 'ask-answer card');
    const waiting = element('p', 'ask-waiting');
    i18n.setText(waiting, 'Gondolkodik...');
    box.append(waiting);
    log.append(box);
    answer = { box, waiting, part: null, text: '', steps: new Map() };
  }

  function addText(delta) {
    if (!answer.part) {
      answer.part = element('div', 'ask-text');
      answer.text = '';
      answer.waiting.before(answer.part);
    }
    answer.text += delta;
    renderText(answer.part, answer.text);
  }

  function addStep({ id, name, input: args }) {
    const step = element('details', 'ask-step');
    const summary = document.createElement('summary');
    const label = TOOL_LABELS[name];
    const produce = () => (label ? i18n.t(label) : i18n.t('Adatbázis-művelet: {name}', { name }));
    i18n.setMessage(summary, produce());
    const detail = args?.sql || (args && Object.keys(args).length ? JSON.stringify(args, null, 2) : '');
    step.append(summary);
    if (detail) step.append(element('pre', '', detail));
    answer.waiting.before(step);
    answer.steps.set(id, { step, summary, produce });
    answer.part = null;
  }

  function finishStep({ id, failed }) {
    if (!failed) return;
    const { step, summary, produce } = answer.steps.get(id);
    step.classList.add('failed');
    summary.textContent = i18n.t('{label} (nem sikerült)', { label: produce() });
  }

  function showProgress(progress) {
    if (!answer) return;
    const follow = isNearEnd();
    if (progress.type === 'text') addText(progress.delta);
    else if (progress.type === 'tool') addStep(progress);
    else if (progress.type === 'toolDone') finishStep(progress);
    else if (progress.type === 'step') answer.part = null;
    else if (progress.type === 'end') answer.finish(progress);
    if (follow) scrollDown();
  }

  function isReady() {
    return Boolean(connection?.ok && current && (current.provider === 'custom' ? current.custom.url : current.claude.hasKey));
  }

  function update() {
    const ready = isReady();
    input.disabled = !ready;
    send.disabled = !ready || busy;
    send.classList.toggle('hidden', busy);
    stop.classList.toggle('hidden', !busy);
    newButton.disabled = busy || !log.querySelector('.ask-question');
    examples.forEach((button) => { button.disabled = !ready || busy; });

    let reason = 'Kérdezz magyarul, az AI kikeresi a választ az adatbázisodból. Csak olvasni tud, módosítani nem.';
    if (!connection) reason = 'A kérdésekhez egytokenes kapcsolat kell.';
    else if (!connection.installed && !connection.ok) reason = 'Az adatbázis MCP-je nincs beállítva a szerver átjáróján.';
    else if (!connection.ok) reason = 'Az adatbázis MCP-je most nem fut a szerveren.';
    else if (!ready) reason = 'Válaszd ki a Beállításokban, melyik AI válaszoljon.';
    i18n.setText(empty, reason);
    empty.classList.toggle('hidden', ready && Boolean(log.querySelector('.ask-question')));

    setup.classList.toggle('hidden', ready || Boolean(connection && !connection.ok));
    i18n.setText(setup, connection ? 'AI beállítása' : 'Kapcsolódás beállítása');

    privacy.classList.toggle('hidden', !ready);
    if (ready && current.provider === 'custom') {
      i18n.setText(privacy, 'A kérdésed és a lekérdezett adatok ide kerülnek: {host}', { host: new URL(current.custom.url).host });
    } else {
      i18n.setText(privacy, 'A kérdésed és a lekérdezett adatok az Anthropichoz kerülnek. A használatot az Anthropic a saját API-kulcsodra számlázza.');
    }
  }

  async function submit(text) {
    const question = text.trim();
    if (!question || busy || !isReady()) return;
    busy = true;
    input.value = '';
    log.append(element('div', 'ask-question', question));
    startAnswer();
    update();
    scrollDown();

    const result = await new Promise((resolve) => {
      answer.finish = resolve;
      window.api.ask.send(question);
    });
    answer.waiting.remove();
    if (!result.ok || result.canceled) {
      const note = element('p', result.ok ? 'ask-waiting' : 'error');
      if (!result.ok) note.setAttribute('role', 'alert');
      i18n.setMessage(note, result.ok ? 'Megszakítva.' : result.message);
      answer.box.append(note);
      // After an error it should not have to be typed again.
      if (!input.value) input.value = question;
    }
    answer = null;
    busy = false;
    update();
    scrollDown();
    if (!main.classList.contains('hidden')) input.focus();
  }

  function setConnection(result) {
    connection = result || null;
    update();
  }

  function show(value) {
    main.classList.toggle('hidden', !value);
    if (value && !input.disabled) input.focus();
  }

  function showMessage(node, message = '') {
    if (message) i18n.setMessage(node, message);
    node.classList.toggle('hidden', !message);
  }

  function provider() {
    return providers.find((radio) => radio.checked).value;
  }

  function updateProvider() {
    claudeFields.classList.toggle('hidden', provider() !== 'claude');
    customFields.classList.toggle('hidden', provider() !== 'custom');
    showMessage(settingsError);
    showMessage(settingsNotice);
  }

  function showKeyState() {
    for (const name of ['claude', 'custom']) {
      byId(`ask-${name}-key`).value = '';
      i18n.setMessage(byId(`ask-${name}-key`), current[name].hasKey ? 'Mentve, nem kell beírni' : '', 'placeholder');
    }
  }

  async function loadSettings() {
    const result = await window.api.ask.getSettings();
    if (!result.ok) {
      showMessage(settingsError, result.message);
      return;
    }
    current = result;
    share.checked = result.share;
    byId('ask-claude-model').value = result.claude.model;
    byId('ask-custom-url').value = result.custom.url;
    byId('ask-custom-model').value = result.custom.model;
    providers.forEach((radio) => { radio.checked = radio.value === result.provider; });
    showKeyState();
    updateProvider();
    update();
  }

  settingsForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const name = provider();
    const result = await window.api.ask.saveSettings({
      provider: name,
      model: byId(`ask-${name}-model`).value,
      url: byId('ask-custom-url').value,
      key: byId(`ask-${name}-key`).value,
    });
    if (!result.ok) {
      showMessage(settingsNotice);
      showMessage(settingsError, result.message);
      return;
    }
    await loadSettings();
    showMessage(settingsNotice, result.keySkipped
      ? 'Mentve. A kulcsot ezen a gépen nem lehet titkosítva tárolni, ezért a következő indításkor újra kell.'
      : 'Mentve.');
  });
  providers.forEach((radio) => radio.addEventListener('change', updateProvider));

  function showShareResult(result, notice) {
    showMessage(shareError, result.ok ? '' : result.message);
    showMessage(shareNotice, result.ok ? notice : '');
  }

  share.addEventListener('change', async () => {
    const result = await window.api.ask.setShare(share.checked);
    if (!result.ok) share.checked = !share.checked;
    showShareResult(result);
  });
  addToClaude.addEventListener('click', async () => {
    addToClaude.disabled = true;
    const result = await window.api.ask.addToClaude();
    addToClaude.disabled = false;
    const saved = await window.api.ask.getSettings();
    if (saved.ok) share.checked = saved.share;
    showShareResult(result, 'Hozzáadva. Lépj ki teljesen a Claude-ból, majd nyisd meg újra.');
  });
  byId('ask-copy-config').addEventListener('click', async () => {
    showShareResult(await window.api.ask.copyConfig(), 'A vágólapra másolva. Illeszd be a másik program MCP-beállításai közé.');
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    submit(input.value);
  });
  input.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    submit(input.value);
  });
  stop.addEventListener('click', () => window.api.ask.cancel());
  newButton.addEventListener('click', async () => {
    await window.api.ask.reset();
    log.querySelectorAll('.ask-question, .ask-answer').forEach((node) => node.remove());
    update();
    input.focus();
  });
  examples.forEach((button) => button.addEventListener('click', () => {
    // They are visible next to the Settings too.
    switchService('ask');
    submit(button.textContent);
  }));
  setup.addEventListener('click', async () => {
    await openSettings();
    if (connection) byId('ask-settings-title').scrollIntoView({ block: 'start' });
  });
  window.api.ask.onProgress(showProgress);

  update();
  loadSettings();
  return { sidebar, show, setConnection };
})();
