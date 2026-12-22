// Image previews: lazily loaded thumbnails and a large view.
const previews = (() => {
  const MIME = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    gif: 'image/gif',
    webp: 'image/webp',
    avif: 'image/avif',
    bmp: 'image/bmp',
    heic: 'image/jpeg', // the main process converts it to JPEG
    heif: 'image/jpeg',
  };
  const MAX_SOURCE_BYTES = 40 * 1024 * 1024;
  const MAX_PARALLEL = 3;
  const THUMB_SIZE = 320;
  const VIEW_SIZE = 1600;

  let generation = 0;
  let running = 0;
  let queue = [];
  let thumbUrls = [];
  const jobs = new WeakMap();

  let viewer = null;
  let viewerItems = [];
  let viewerIndex = 0;
  let viewerUrl = null;
  let viewerToken = 0;

  function mimeOf(name) {
    const dot = name.lastIndexOf('.');
    return dot < 0 ? undefined : MIME[name.slice(dot + 1).toLowerCase()];
  }

  function canPreview(obj) {
    return obj.type === 'file' && obj.size > 0 && obj.size <= MAX_SOURCE_BYTES && Boolean(mimeOf(obj.name));
  }

  async function readImage(item, size) {
    const result = await window.api.previews.readImage({ bucket: item.bucket, key: item.key, size });
    if (!result.ok) throw new Error(result.message);
    return new Blob([result.data], { type: mimeOf(item.name) });
  }

  async function makeThumb(blob) {
    const full = await createImageBitmap(blob);
    const scale = Math.min(1, THUMB_SIZE / Math.min(full.width, full.height));
    // The thumbnail must not be huge for a very stretched image either.
    const width = Math.max(1, Math.min(THUMB_SIZE * 4, Math.round(full.width * scale)));
    const height = Math.max(1, Math.min(THUMB_SIZE * 4, Math.round(full.height * scale)));
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext('2d');
    context.imageSmoothingQuality = 'high';
    context.drawImage(full, 0, 0, width, height);
    full.close();
    return canvas.convertToBlob({ type: 'image/jpeg', quality: 0.8 });
  }

  async function loadThumb(item) {
    const id = { bucket: item.bucket, key: item.key, etag: `${item.etag}@${THUMB_SIZE}` };
    const cached = await window.api.previews.getThumb(id);
    if (cached.ok && cached.data) return new Blob([cached.data], { type: 'image/jpeg' });

    const thumb = await makeThumb(await readImage(item, THUMB_SIZE * 2));
    const data = new Uint8Array(await thumb.arrayBuffer());
    await window.api.previews.saveThumb({ ...id, data });
    return thumb;
  }

  function pump() {
    while (running < MAX_PARALLEL && queue.length) {
      const button = queue.shift();
      const job = jobs.get(button);
      job.started = true;
      observer.unobserve(button);
      running += 1;
      loadThumb(job.item)
        .then((blob) => {
          if (job.generation !== generation) return;
          const url = URL.createObjectURL(blob);
          thumbUrls.push(url);
          const img = document.createElement('img');
          img.alt = '';
          img.src = url;
          button.replaceChildren(img);
        })
        .catch((error) => console.warn('Preview failed:', error.message))
        .finally(() => {
          running -= 1;
          pump();
        });
    }
  }

  const observer = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (jobs.get(target)?.started) continue;
      queue = queue.filter((button) => button !== target);
      // What scrolled out of view before its turn came is not downloaded.
      if (isIntersecting) queue.push(target);
    }
    pump();
  }, { root: document.querySelector('.browser-table') });

  function reset() {
    generation += 1;
    queue = [];
    observer.disconnect();
    thumbUrls.forEach((url) => URL.revokeObjectURL(url));
    thumbUrls = [];
    viewerItems = [];
    close();
  }

  // To be called each time the list is drawn, before the rows are created.
  function begin(bucket, objects) {
    reset();
    viewerItems = objects.filter(canPreview).map((obj) => ({ ...obj, bucket }));
  }

  function createThumb(obj) {
    const index = viewerItems.findIndex((item) => item.key === obj.key);
    if (index < 0) return null;

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'thumb';
    button.appendChild(createIcon('file'));
    button.title = i18n.t('Nagy nézet');
    button.setAttribute('aria-label', i18n.t('{name} megnyitása nagy nézetben', { name: obj.name }));
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      open(index);
    });
    jobs.set(button, { item: viewerItems[index], generation, started: false });
    observer.observe(button);
    return button;
  }

  function buildViewer() {
    viewer = document.createElement('dialog');
    viewer.className = 'viewer';
    viewer.innerHTML = `
      <div class="viewer-bar">
        <span class="viewer-name"></span>
        <button type="button" class="btn tiny" data-step="-1"></button>
        <button type="button" class="btn tiny" data-step="1"></button>
        <button type="button" class="btn tiny" data-close></button>
      </div>
      <div class="viewer-stage"></div>
    `;
    i18n.setText(viewer.querySelector('[data-step="-1"]'), 'Előző');
    i18n.setText(viewer.querySelector('[data-step="1"]'), 'Következő');
    i18n.setText(viewer.querySelector('[data-close]'), 'Bezárás');
    viewer.addEventListener('click', (event) => {
      const { step, close: closing } = event.target.closest('button')?.dataset || {};
      if (step) show(viewerIndex + Number(step));
      if (closing !== undefined) close();
    });
    viewer.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowLeft') show(viewerIndex - 1);
      if (event.key === 'ArrowRight') show(viewerIndex + 1);
    });
    viewer.addEventListener('close', releaseImage);
    document.body.appendChild(viewer);
  }

  function releaseImage() {
    viewerToken += 1;
    viewer.querySelector('.viewer-stage').replaceChildren();
    if (viewerUrl) URL.revokeObjectURL(viewerUrl);
    viewerUrl = null;
  }

  async function show(index) {
    const item = viewerItems[index];
    if (!item) return;
    releaseImage();
    const token = viewerToken;
    viewerIndex = index;

    const stage = viewer.querySelector('.viewer-stage');
    viewer.querySelector('.viewer-name').textContent = item.name;
    viewer.querySelector('[data-step="-1"]').disabled = index === 0;
    viewer.querySelector('[data-step="1"]').disabled = index === viewerItems.length - 1;
    stage.textContent = i18n.t('Betöltés...');

    try {
      const blob = await readImage(item, VIEW_SIZE);
      if (token !== viewerToken) return;
      viewerUrl = URL.createObjectURL(blob);
      const img = document.createElement('img');
      img.alt = item.name;
      img.src = viewerUrl;
      await img.decode();
      if (token === viewerToken) stage.replaceChildren(img);
    } catch (error) {
      if (token !== viewerToken) return;
      console.warn('Large view failed:', error.message);
      stage.textContent = i18n.t('Ez a kép nem jeleníthető meg. A Letöltés gombbal elmentheted.');
    }
  }

  function open(index) {
    if (!viewer) buildViewer();
    viewer.showModal();
    show(index);
  }

  function close() {
    if (viewer?.open) viewer.close();
  }

  return { begin, createThumb, reset };
})();
