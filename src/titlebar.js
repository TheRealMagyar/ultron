// Own title bar: the window buttons with the icons of the app.
(() => {
  const maximize = document.getElementById('window-maximize');

  document.getElementById('window-minimize').addEventListener('click', () => window.api.app.minimize());
  maximize.addEventListener('click', () => window.api.app.toggleMaximize());
  document.getElementById('window-close').addEventListener('click', () => window.api.app.close());

  window.api.app.onMaximizedChange((isMaximized) => {
    const label = isMaximized ? 'Előző méret' : 'Teljes méret';
    maximize.replaceChildren(createIcon(isMaximized ? 'restore' : 'maximize'));
    i18n.setText(maximize, label, null, 'title');
    i18n.setText(maximize, label, null, 'aria-label');
  });
})();
