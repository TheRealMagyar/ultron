// The temperature, storage and supply voltage of the server, read through the gateway.
const piStatus = (() => {
  const { t } = i18n;
  const REFRESH_MS = 15000;
  const HOT_CELSIUS = 80;
  const FULL_PERCENT = 90;
  const RECENT_SECONDS = 600;
  const BUSY_PERCENT = 90;

  const button = document.getElementById('pi-status');
  const details = document.getElementById('pi-details');
  const message = document.getElementById('pi-details-message');
  const list = document.getElementById('pi-details-list');
  let timer = null;
  let run = 0;
  let redraw = null;
  let latest = null;

  function describeTemperature(celsius) {
    if (celsius === null) return { value: t('Nem olvasható'), short: '–' };
    const value = `${Math.round(celsius)} °C`;
    const warning = celsius >= HOT_CELSIUS;
    return {
      value,
      short: value,
      warning,
      note: warning
        ? t('Túl meleg, ezért a Pi lelassul. Tedd szellősebb helyre, vagy tegyél rá hűtést.')
        : t('Rendben, {limit} °C felett lassulna le.', { limit: HOT_CELSIUS }),
    };
  }

  function describeCpu(percent) {
    if (percent === null) return { value: t('Mérés…'), short: '–' };
    const value = `${Math.round(percent)}%`;
    const warning = percent >= BUSY_PERCENT;
    const note = [t('Az elmúlt tíz másodperc átlaga.')];
    if (warning) note.push(t('Tartósan magas terhelésnél minden lassabb lehet.'));
    return { value, short: value, percent, warning, note: note.join(' ') };
  }

  function describeMemory(memory) {
    if (!memory) return { value: t('Nem olvasható'), short: '–' };
    const percent = Math.round((memory.used / memory.total) * 100);
    const value = `${percent}%`;
    const warning = percent >= BUSY_PERCENT;
    return {
      value,
      percent,
      short: value,
      warning,
      note: t('{used} használatban a {total} memóriából.', {
        used: formatBytes(memory.used), total: formatBytes(memory.total),
      }) + (warning ? t(' Kevés a szabad memória.') : ''),
    };
  }

  function describeStorage({ total, used, free }) {
    const percent = Math.round((used / (used + free)) * 100);
    const warning = percent >= FULL_PERCENT;
    return {
      value: t('{size} szabad', { size: formatBytes(free) }),
      short: `${percent}%`,
      unit: t(' foglalt'),
      percent,
      warning,
      note: t('{used} foglalt a {total} méretű meghajtón ({percent}%).', {
        used: formatBytes(used), total: formatBytes(total), percent,
      }) + (warning ? t(' Hamarosan betelik.') : ''),
    };
  }

  function formatAgo(seconds) {
    if (seconds < 60) return t('kevesebb mint egy perce');
    if (seconds < 3600) return t('{count} perce', { count: Math.floor(seconds / 60) });
    if (seconds < 86400) return t('{count} órája', { count: Math.floor(seconds / 3600) });
    return t('{count} napja', { count: Math.floor(seconds / 86400) });
  }

  function describePower(power) {
    if (!power) return { value: t('Nem olvasható'), short: '–' };
    const ago = power.low_voltage_seconds_ago;
    const slowed = power.slowed ? t(' A Pi most lassabban fut.') : '';
    const advice = t('Legtöbbször gyenge táp vagy kábel okozza. A Pi 4-hez 5,1 V-os, 3 A-es USB-C táp kell.');

    if (power.low_voltage) {
      return { value: t('Alacsony'), short: t('Alacsony'), warning: true, note: `${advice}${slowed}` };
    }
    if (ago !== null && ago < RECENT_SECONDS) {
      return {
        value: t('Ingadozik'),
        short: t('Ingadozik'),
        warning: true,
        note: `${t('Legutóbb {ago} volt alacsony.', { ago: formatAgo(ago) })} ${advice}${slowed}`,
      };
    }
    if (ago !== null) {
      return { value: t('Rendben'), short: t('Rendben'), note: `${t('Legutóbb {ago} volt alacsony.', { ago: formatAgo(ago) })}${slowed}` };
    }
    // After watching only briefly, do not claim that the power supply is good.
    const early = power.watched_seconds < RECENT_SECONDS;
    return {
      value: early ? t('Eddig rendben') : t('Rendben'),
      short: early ? t('Eddig jó') : t('Rendben'),
      note: `${t('Nem volt alacsony. A figyelés kezdete: {ago}.', { ago: formatAgo(power.watched_seconds) })}${slowed}`,
    };
  }

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function createShortRow({ icon, label, short, unit, warning }) {
    const row = element('span', warning ? 'warning' : '');
    row.title = label;
    const value = element('strong', '', short);
    if (unit) value.append(element('span', 'unit', unit));
    row.append(createIcon(icon), element('span', 'label', label), value);
    return row;
  }

  function createDetailRow({ icon, label, value, note, warning }) {
    const row = element('div', warning ? 'warning' : '');
    const term = element('dt', '', label);
    term.prepend(createIcon(icon));
    const description = element('dd');
    description.append(element('strong', '', value));
    if (note) description.append(element('p', '', note));
    row.append(term, description);
    return row;
  }

  function describe(status) {
    return [
      { icon: 'temperature', label: t('Hőmérséklet'), ...describeTemperature(status.temperature) },
      // An older service on the Pi does not send these two yet.
      ...(status.cpu === undefined ? [] : [
        { icon: 'cpu', label: t('Processzor'), ...describeCpu(status.cpu) },
        { icon: 'memory', label: t('Memória'), ...describeMemory(status.memory) },
      ]),
      { icon: 'storage', label: t('Tárhely'), ...describeStorage(status.storage) },
      { icon: 'power', label: t('Tápfeszültség'), ...describePower(status.power) },
    ];
  }

  function showStatus(status) {
    redraw = () => showStatus(status);
    latest = status;
    const rows = describe(status);
    button.replaceChildren(...rows.map(createShortRow));
    button.setAttribute(
      'aria-label',
      `${t('A szerver állapota')}. ${rows.map(({ label, short, unit = '' }) => `${label}: ${short}${unit}`).join(', ')}`,
    );
    list.replaceChildren(...rows.map(createDetailRow));
    message.classList.add('hidden');
  }

  // Gets the texts in Hungarian and translates them when drawing.
  function showMessage(short, text) {
    latest = null;
    redraw = () => showMessage(short, text);
    const row = element('span');
    row.append(element('span', 'label', t(short)));
    button.replaceChildren(row);
    button.setAttribute('aria-label', t(short));
    list.replaceChildren();
    message.textContent = i18n.message(text);
    message.classList.remove('hidden');
  }

  async function refresh(current) {
    const result = await window.api.gateway.status();
    // The connection may have been lost or restarted in the meantime.
    if (current !== run) return;
    if (result.needsCode) {
      // The two-factor sign-in ran out: connecting again asks for the code.
      connectGateway();
      return;
    }
    if (result.ok) {
      showStatus(result.status);
    } else if (result.outdated) {
      showMessage(
        'Pi állapota: frissítés kell',
        'A szerveren futó szolgáltatás még nem tud állapotot küldeni. Frissítés után itt látod majd a hőmérsékletet, a tárhelyet és a tápfeszültséget.',
      );
    } else {
      showMessage('Pi állapota: nem érhető el', result.message);
    }
    timer = setTimeout(() => refresh(current), REFRESH_MS);
  }

  function stop() {
    run += 1;
    clearTimeout(timer);
    button.classList.add('hidden');
    details.classList.add('hidden');
  }

  function start() {
    stop();
    showMessage('Pi állapota: lekérdezés…', 'Lekérdezés…');
    button.classList.remove('hidden');
    details.classList.remove('hidden');
    refresh(run);
  }

  window.addEventListener('languagechange-app', () => redraw?.());

  return {
    button,
    details,
    start,
    stop,
    // The rows of the last reading, for the home page.
    get rows() { return latest && describe(latest); },
    get message() { return latest ? '' : message.textContent; },
  };
})();
