// The app's own icon set. "tone" is a faint fill, "solid" is a full one.
const ICONS = {
  home: '<circle class="solid" cx="12" cy="12" r="3.4"/><path d="M6.6 13.2a5.7 5.7 0 1 1 10.8 0"/><path class="tone" d="M6.4 10.7C3.6 11.3 1.8 12.2 1.8 13.2c0 1.7 4.6 3 10.2 3s10.2-1.3 10.2-3c0-1-1.8-1.9-4.6-2.5"/>',
  folder: '<path class="tone" d="M3 8a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path class="solid" d="M12 10.8c.3 1.9 1 2.6 2.9 2.9-1.9.3-2.6 1-2.9 2.9-.3-1.9-1-2.6-2.9-2.9 1.9-.3 2.6-1 2.9-2.9z"/>',
  database: '<path class="tone" d="M6.5 6.5v11c0 1.4 2.5 2.5 5.5 2.5s5.5-1.1 5.5-2.5v-11"/><ellipse class="tone" cx="12" cy="6.5" rx="5.5" ry="2.5"/><path d="M6.7 14C3.5 14.2 1.5 13.7 1.5 12.7c0-.9 1.9-2 5-2.9M17.5 9.2c3-.3 5 .1 5 1.1 0 1.5-4.3 3.2-10.5 3.7"/><circle class="solid" cx="21" cy="8" r="1.3"/>',
  ask: '<path class="tone" d="M4 5.5h16v11h-8.5L7 20.5v-4H4z"/><path class="solid" d="M12 7.3c.4 2.4 1.3 3.3 3.7 3.7-2.4.4-3.3 1.3-3.7 3.7-.4-2.4-1.3-3.3-3.7-3.7 2.4-.4 3.3-1.3 3.7-3.7z"/>',
  convert: '<circle class="solid" cx="12" cy="12" r="2.6"/><path d="M4.2 10.5a8 8 0 0 1 13.9-3.8M19.8 13.5a8 8 0 0 1-13.9 3.8"/><path class="tone" d="M19.5 3.5v4.7h-4.7zM4.5 20.5v-4.7h4.7z"/>',
  settings: '<circle class="solid" cx="12" cy="12" r="2.6"/><circle cx="12" cy="12" r="5.8" stroke-opacity=".6"/><circle cx="12" cy="12" r="9.5"/><circle class="solid" cx="17.8" cy="12" r="1.6"/><circle class="solid" cx="5.3" cy="5.3" r="1.9"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.700 0l3-3a4 4 0 0 0-5.700-5.700l-1 1"/><path d="M14 10a4 4 0 0 0-5.700 0l-3 3a4 4 0 0 0 5.700 5.700l1-1"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  upload: '<path class="tone" d="M12 2.5c3 2.2 4.3 5.3 4.3 8.5L15 16H9l-1.3-5c0-3.2 1.3-6.3 4.3-8.5z"/><circle class="solid" cx="12" cy="9.3" r="1.5"/><path d="M7.8 11.5 5 14.5V18l4-2M16.2 11.5l2.8 3V18l-4-2M12 18.5v3M9.8 18.5v1.5M14.2 18.5v1.5"/>',
  download: '<path d="M12 3v10.5M8 10l4 4 4-4"/><path class="tone" d="M4 16c1.5 3 4.5 4.8 8 4.8s6.5-1.8 8-4.8"/>',
  trash: '<path class="tone" d="M6.5 8 7.5 20.5h9L17.5 8"/><path d="M4.5 8C7 6.3 17 6.3 19.5 8M9.5 5c1.5-1 3.5-1 5 0M10.3 11.5v5.5M13.7 11.5v5.5"/>',
  search: '<circle class="tone" cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/><path class="solid" d="M10.5 7.5c.3 2 1 2.7 3 3-2 .3-2.7 1-3 3-.3-2-1-2.7-3-3 2-.3 2.7-1 3-3z"/>',
  grid: '<circle class="tone" cx="7.3" cy="7.3" r="3.3"/><circle class="tone" cx="16.7" cy="7.3" r="3.3"/><circle class="tone" cx="7.3" cy="16.7" r="3.3"/><circle class="solid" cx="16.7" cy="16.7" r="3.3"/>',
  list: '<circle class="solid" cx="4.5" cy="6" r="1.5"/><circle class="solid" cx="4.5" cy="12" r="1.5"/><circle class="solid" cx="4.5" cy="18" r="1.5"/><path d="M9 6h11.5M9 12h11.5M9 18h11.5"/>',
  chevron: '<path d="m9 5 7 7-7 7"/>',
  refresh: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 3.5v4h-4"/>',
  play: '<path class="tone" d="M8 5.5v13l10.5-6.5z"/>',
  video: '<circle class="tone" cx="12" cy="12" r="7"/><path class="solid" d="m10.3 9 4.7 3-4.7 3z"/><path d="M5.5 15.5C2.7 17.3 1.5 19 2 19.7c1 1.5 6.8-.9 12.5-5M18.5 8.5c2.8-1.8 4-3.5 3.5-4.2-.8-1.1-4.2-.2-8.2 2"/>',
  up: '<path d="M12 19.5V5M6 10.5 12 4.5l6 6"/>',
  temperature: '<path class="tone" d="M9.5 13.8V5.5a2.5 2.5 0 0 1 5 0v8.3a4.3 4.3 0 1 1-5 0z"/><circle class="solid" cx="12" cy="17.2" r="2"/><path d="M12 15.5V9"/>',
  cpu: '<rect class="tone" x="6" y="6" width="12" height="12" rx="2"/><rect class="solid" x="9.8" y="9.8" width="4.4" height="4.4" rx=".8"/><path d="M9.5 6V3M14.5 6V3M9.5 21v-3M14.5 21v-3M6 9.5H3M6 14.5H3M21 9.5h-3M21 14.5h-3"/>',
  memory: '<rect class="tone" x="2.5" y="7" width="19" height="9" rx="1.5"/><path d="M7 10v3M12 10v3M17 10v3M6 16v2.5M10 16v2.5M14 16v2.5M18 16v2.5"/>',
  storage: '<rect class="tone" x="3" y="5" width="18" height="14" rx="2"/><path d="M3 13.5h18"/><circle class="solid" cx="17.3" cy="16.3" r="1.2"/>',
  pause: '<rect class="tone" x="6" y="5" width="4" height="14" rx="1"/><rect class="tone" x="14" y="5" width="4" height="14" rx="1"/>',
  torrent: '<circle class="solid" cx="12" cy="12" r="2.4"/><circle class="tone" cx="12" cy="4" r="2"/><circle class="tone" cx="5" cy="17" r="2"/><circle class="tone" cx="19" cy="17" r="2"/><path d="M12 6v3.6M6.7 15.9l3.2-2.3M17.3 15.9l-3.2-2.3"/><path d="M5.5 9.5A8 8 0 0 1 8.3 5.7M18.5 9.5a8 8 0 0 0-2.8-3.8M8.5 19.3a8 8 0 0 0 7 0"/>',
  projects: '<path class="tone" d="M12 3.5 19.4 7.7v8.6L12 20.5l-7.4-4.2V7.7z"/><path d="m9.8 9.5-2.6 2.6 2.6 2.6M14.2 9.5l2.6 2.6-2.6 2.6"/><circle class="solid" cx="12" cy="12.1" r="1.2"/>',
  people: '<circle class="tone" cx="9" cy="8.5" r="3.5"/><path class="tone" d="M2.5 19.500c.5-3.900 2.900-5.800 6.500-5.800s6 1.900 6.500 5.800z"/><path d="M15.500 5.300a3.300 3.300 0 0 1 0 6.400M17.800 14.200c2.200.7 3.400 2.500 3.700 5.300"/><circle class="solid" cx="9" cy="8.500" r="1.200"/>',
  rank: '<path class="tone" d="M12 2.800 19.500 6v5.500c0 4.600-3 8-7.500 9.700-4.500-1.700-7.500-5.100-7.500-9.700V6z"/><path class="solid" d="M12 7.500c.4 2.400 1.300 3.300 3.700 3.700-2.400.4-3.300 1.300-3.700 3.700-.4-2.400-1.300-3.300-3.700-3.700 2.400-.4 3.300-1.300 3.700-3.700z"/>',
  share: '<circle class="solid" cx="6" cy="12" r="2.4"/><circle class="tone" cx="17.500" cy="5.500" r="2.700"/><circle class="tone" cx="17.500" cy="18.500" r="2.700"/><path d="m8.200 10.800 6.900-4M8.200 13.200l6.900 4"/>',
  copy: '<rect class="tone" x="8.500" y="8.500" width="11.500" height="11.500" rx="2"/><path d="M15.500 5.500V5A1.500 1.500 0 0 0 14 3.500H5.500A1.500 1.500 0 0 0 4 5v8.500A1.500 1.500 0 0 0 5.500 15H6"/>',
  power: '<path class="tone" d="M13 2.5 5 13.5h6L10.5 21.5 19 10h-6z"/>',
  file: '<path class="tone" d="M6 3.5h8l4.5 4.5v12.5H6z"/><path d="M14 3.5V8h4.5M9.5 13h5.5M9.5 16.5h5.5"/>',
  minimize: '<path d="M4 15.5c4.7-3.3 11.3-3.3 16 0"/>',
  maximize: '<path class="solid" d="M20 4c-4.2 1.4-6.5 1.4-9.5.8 3.8 1.5 7.2 4.9 8.7 8.7-.6-3-.6-5.3.8-9.5z"/><path class="solid" d="M4 20c4.2-1.4 6.5-1.4 9.5-.8-3.8-1.5-7.2-4.9-8.7-8.7.6 3 .6 5.3-.8 9.5z"/>',
  restore: '<path class="solid" d="M13 11c1.4-4.2 1.4-6.5.8-9.5 1.5 3.8 4.9 7.2 8.7 8.7-3-.6-5.3-.6-9.5.8z"/><path class="solid" d="M11 13c-1.4 4.2-1.4 6.5-.8 9.5-1.5-3.8-4.9-7.2-8.7-8.7 3 .6 5.3.6 9.5-.8z"/>',
  close: '<path class="solid" d="m4.5 4.5 7.5 5.7 7.5-5.7-5.7 7.5 5.7 7.5-7.5-5.7-7.5 5.7 5.7-7.5z"/>',
};

function createIcon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = ICONS[name];
  return svg;
}

document.querySelectorAll('[data-icon]').forEach((element) => {
  element.prepend(createIcon(element.dataset.icon));
});
