const fs = require('fs/promises');
const path = require('path');

const ACTIONS = ['overwrite', 'keepBoth', 'skip'];
const PARALLEL_CHECKS = 8;
const SYSTEM_FILES = new Set(['thumbs.db', 'desktop.ini', '.ds_store']);

/**
 * Every file of a folder, with the subfolders. The keys start with the name of the folder.
 * Files and subfolders with an ignored name are left out.
 * Returns: { items: [{ filePath, key, size }], failed: [{ key, message }] }
 */
async function collectFolder(folderPath, prefix = '', ignored = new Set()) {
  const items = [];
  const failed = [];

  async function walk(dir, keyPrefix) {
    let entries;
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch (error) {
      failed.push({ key: keyPrefix, message: error.message });
      return;
    }

    for (const entry of entries) {
      if (ignored.has(entry.name)) continue;
      const filePath = path.join(dir, entry.name);
      const key = `${keyPrefix}${entry.name}`;
      if (entry.isDirectory()) {
        await walk(filePath, `${key}/`);
      } else if (!entry.isFile()) {
        // A link can point outside the folder or to itself.
        failed.push({ key, message: 'Hivatkozás vagy különleges fájl, kimaradt.' });
      } else if (!SYSTEM_FILES.has(entry.name.toLowerCase())) {
        try {
          items.push({ filePath, key, size: (await fs.stat(filePath)).size });
        } catch (error) {
          failed.push({ key, message: error.message });
        }
      }
    }
  }

  const name = path.basename(folderPath);
  await walk(folderPath, name ? `${prefix}${name}/` : prefix);
  return { items, failed };
}

async function findConflicts(store, bucket, items, { onProgress, signal }) {
  const existing = new Array(items.length).fill(null);
  let next = 0;
  let done = 0;

  async function worker() {
    while (next < items.length && !signal?.aborted) {
      const index = next;
      next += 1;
      existing[index] = await store.statObject(bucket, items[index].key);
      done += 1;
      onProgress?.({ phase: 'checking', done, total: items.length });
    }
  }

  await Promise.all(Array.from({ length: PARALLEL_CHECKS }, worker));
  return items
    .map((item, index) => ({ item, existing: existing[index] }))
    .filter((entry) => entry.existing);
}

// "folder/picture.jpg" -> "folder/picture (1).jpg", with the first free number.
async function findFreeKey(store, bucket, key) {
  if (!(await store.statObject(bucket, key))) return key;

  const { dir, name, ext } = path.posix.parse(key);
  const folder = dir ? `${dir}/` : '';
  for (let index = 1; ; index += 1) {
    const candidate = `${folder}${name} (${index})${ext}`;
    if (!(await store.statObject(bucket, candidate))) return candidate;
  }
}

/**
 * Uploads files so that an existing object is overwritten only on explicit request.
 *
 * store: { statObject(bucket, key), uploadObject(bucket, key, filePath) }
 * items: [{ filePath, key }], the key can contain subfolders.
 * askConflict({ key, existing, filePath, remaining }): { action, applyToAll } or null
 *   if the user cancels. Every question is asked before the first upload,
 *   so nothing changes on the server when it is cancelled.
 * options: { onProgress(state), signal }. If the signal aborts during the upload,
 *   the files uploaded so far are kept, and the result has stopped: true.
 */
async function uploadItems(store, bucket, items, askConflict, options = {}) {
  const { onProgress, signal } = options;
  const nothingDone = { canceled: true, uploaded: [], skipped: [], failed: [] };
  const conflicts = await findConflicts(store, bucket, items, options);
  if (signal?.aborted) return nothingDone;

  const actions = new Map();
  let actionForAll = null;
  for (const [index, { item, existing }] of conflicts.entries()) {
    let action = actionForAll;
    if (!action) {
      const answer = await askConflict({
        key: item.key,
        filePath: item.filePath,
        existing,
        remaining: conflicts.length - index - 1,
      });
      if (!answer || !ACTIONS.includes(answer.action)) {
        return nothingDone;
      }
      action = answer.action;
      if (answer.applyToAll) actionForAll = action;
    }
    actions.set(item, action);
  }

  const uploaded = [];
  const failed = [];
  const skipped = items.filter((item) => actions.get(item) === 'skip').map((item) => item.key);
  const todo = items.filter((item) => actions.get(item) !== 'skip');
  const totalBytes = todo.reduce((sum, item) => sum + (item.size || 0), 0);
  let finishedBytes = 0;

  for (const [index, item] of todo.entries()) {
    if (signal?.aborted) break;
    const action = actions.get(item);
    let currentBytes = 0;
    const report = () => onProgress?.({
      phase: 'uploading',
      key: item.key,
      done: index,
      total: todo.length,
      doneBytes: finishedBytes + Math.min(currentBytes, item.size || 0),
      totalBytes,
    });
    report();

    try {
      // The name is checked again right before the upload, because someone else
      // could have created it since the first check.
      const key = action === 'overwrite'
        ? item.key
        : await findFreeKey(store, bucket, item.key);
      const result = await store.uploadObject(bucket, key, item.filePath, {
        signal,
        onBytes: (count) => {
          currentBytes += count;
          report();
        },
      });
      uploaded.push({ ...result, requestedKey: item.key });
    } catch (error) {
      if (signal?.aborted) break;
      failed.push({ key: item.key, message: error?.message || String(error) });
    }
    finishedBytes += item.size || 0;
  }

  const stopped = uploaded.length + failed.length < todo.length;
  return { canceled: false, stopped, total: todo.length, uploaded, skipped, failed };
}

module.exports = { uploadItems, findFreeKey, collectFolder };
