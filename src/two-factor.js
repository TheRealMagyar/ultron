// Two-factor sign-in: the code dialog and its switch in Settings.
i18n.add({
  'Kétlépcsős belépés': 'Two-factor sign-in',
  'Bekapcsolva a token mellé egy hatjegyű kód is kell a telefonod hitelesítő alkalmazásából, például a Google Authenticatorból. Így egy ellopott tokennel nem lehet belépni.':
    'When this is on, signing in also needs a six-digit code from the authenticator app on your phone, for example Google Authenticator. A stolen token is then not enough.',
  'Bekapcsolás': 'Turn on',
  'Kikapcsolás': 'Turn off',
  'Bekapcsolva.': 'On.',
  'Kikapcsolva.': 'Off.',
  'Kapcsolódás után, egytokenes módban állítható be.': 'You can set this up after connecting with a token.',
  'A szerveren futó átjárót előbb frissíteni kell.': 'The gateway on the server has to be updated first.',
  'QR-kód a hitelesítő alkalmazáshoz': 'QR code for the authenticator app',
  'Nyisd meg a telefonodon a Google Authenticatort, koppints a plusz jelre, és olvasd be ezt a QR-kódot.':
    'Open Google Authenticator on your phone, tap the plus sign and scan this QR code.',
  'Ha nem tudod beolvasni, írd be kézzel ezt a kulcsot:': 'If you cannot scan it, type this key by hand:',
  'Hatjegyű kód az alkalmazásból': 'Six-digit code from the app',
  'Ezen a gépen 30 napig ne kérje újra': 'Do not ask again on this computer for 30 days',
  'Elveszett a telefonod? A szerveren ezzel kapcsolhatod ki:': 'Lost your phone? Turn it off on the server with:',
  'Kétlépcsős belépés bekapcsolása': 'Turn on two-factor sign-in',
  'Kétlépcsős belépés kikapcsolása': 'Turn off two-factor sign-in',
  'Add meg a kódot': 'Enter the code',
  'Belépés': 'Sign in',
  'A kód hat számjegyből áll.': 'The code has six digits.',
  'A belépéshez add meg a hitelesítő alkalmazás kódját is.': 'Signing in also needs the code from your authenticator app.',
  'Ez a kód nem jó, vagy már felhasználtad. Várd meg a következőt, és nézd meg, hogy a telefonod és a szerver órája pontos-e.':
    'This code is wrong or already used. Wait for the next one, and check that the clocks of your phone and the server are right.',
  'Lejárt a beállítás. Kezdd elölről.': 'The setup has expired. Start again.',
  'A kétlépcsős belépés már be van kapcsolva. Kapcsolódj újra.': 'Two-factor sign-in is already on. Connect again.',
  'Túl sok hibás kód volt. Próbáld újra {minutes} perc múlva.': 'There were too many wrong codes. Try again in {minutes} min.',
});

const twoFactor = (() => {
  const QUIET_MODULES = 4;
  const MODULE_PIXELS = 6;

  const MODES = {
    login: {
      title: 'Add meg a kódot',
      submit: 'Belépés',
      send: (code, remember) => window.api.twoFactor.login(code, remember),
    },
    enable: {
      title: 'Kétlépcsős belépés bekapcsolása',
      submit: 'Bekapcsolás',
      send: (code, remember) => window.api.twoFactor.enable(code, remember),
    },
    disable: {
      title: 'Kétlépcsős belépés kikapcsolása',
      submit: 'Kikapcsolás',
      send: (code) => window.api.twoFactor.disable(code),
    },
  };

  const byId = (id) => document.getElementById(id);
  const dialog = byId('code-dialog');
  const form = dialog.querySelector('form');
  const input = byId('code-input');
  const remember = byId('code-remember');
  const dialogError = byId('code-error');
  const submit = byId('code-submit');
  const key = byId('code-key');
  const state = byId('two-factor-state');
  const toggle = byId('two-factor-toggle');
  const error = byId('two-factor-error');

  let enabled = false;
  let mode = null;

  function showMessage(node, message = '') {
    if (message) i18n.setMessage(node, message);
    node.classList.toggle('hidden', !message);
  }

  function drawQr(rows) {
    const canvas = byId('code-qr');
    canvas.width = (rows.length + 2 * QUIET_MODULES) * MODULE_PIXELS;
    canvas.height = canvas.width;
    const context = canvas.getContext('2d');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = '#000';
    rows.forEach((row, y) => row.forEach((dark, x) => {
      if (!dark) return;
      context.fillRect((x + QUIET_MODULES) * MODULE_PIXELS, (y + QUIET_MODULES) * MODULE_PIXELS, MODULE_PIXELS, MODULE_PIXELS);
    }));
  }

  // Resolves to true when the server accepted the code.
  function askCode(name) {
    mode = MODES[name];
    i18n.setText(byId('code-title'), mode.title);
    i18n.setText(submit, mode.submit);
    byId('code-setup').classList.toggle('hidden', name !== 'enable');
    byId('code-remember-row').classList.toggle('hidden', name === 'disable');
    dialog.querySelector('.code-lost').classList.toggle('hidden', name === 'enable');
    remember.checked = false;
    input.value = '';
    showMessage(dialogError);
    dialog.returnValue = '';
    dialog.showModal();
    input.focus();
    return new Promise((resolve) => {
      dialog.addEventListener('close', () => {
        key.textContent = '';
        resolve(dialog.returnValue === 'done');
      }, { once: true });
    });
  }

  function login() {
    return askCode('login');
  }

  async function turnOn() {
    const setup = await window.api.twoFactor.setup();
    if (!setup.ok) {
      showMessage(error, setup.message);
      return;
    }
    key.textContent = setup.key;
    drawQr(setup.qr);
    // The server ends every connection that was made without a code.
    if (await askCode('enable')) await connectGateway();
  }

  async function turnOff() {
    if (await askCode('disable')) setConnection(true, false);
  }

  // value: true or false from the server, or undefined if its gateway does not know two-factor sign-in.
  function setConnection(connected, value) {
    enabled = Boolean(value);
    showMessage(error);
    toggle.disabled = !connected || value === undefined;
    i18n.setText(toggle, enabled ? 'Kikapcsolás' : 'Bekapcsolás');
    if (!connected) i18n.setText(state, 'Kapcsolódás után, egytokenes módban állítható be.');
    else if (value === undefined) i18n.setText(state, 'A szerveren futó átjárót előbb frissíteni kell.');
    else i18n.setText(state, enabled ? 'Bekapcsolva.' : 'Kikapcsolva.');
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    submit.disabled = true;
    showMessage(dialogError);
    const result = await mode.send(input.value, remember.checked);
    submit.disabled = false;
    if (result.ok) {
      dialog.close('done');
      return;
    }
    showMessage(dialogError, result.message);
    input.select();
    input.focus();
  });
  dialog.querySelector('.dialog-cancel').addEventListener('click', () => dialog.close());
  toggle.addEventListener('click', async () => {
    toggle.disabled = true;
    await (enabled ? turnOff() : turnOn());
    // A finished change has already set the button.
    if (settings.connected) toggle.disabled = false;
  });

  setConnection(false);
  return { login, setConnection };
})();
