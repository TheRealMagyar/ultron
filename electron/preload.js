const { contextBridge, ipcRenderer, webUtils } = require('electron');

const DB_BROWSER_CALLS = [
  'overview', 'readPage', 'readColumns', 'readRow', 'insertRow', 'updateRow', 'deleteRow',
  'createTable', 'renameTable', 'dropTable', 'addColumn', 'renameColumn', 'dropColumn',
  'readLinks', 'linkTargets', 'addLink', 'removeLink',
];

const DATABASE_CALLS = ['list', 'open', 'create', 'setPassword', 'setAddress', 'remove', 'copy'];

const PEOPLE_CALLS = [
  'overview', 'saveAddress', 'saveUser', 'setUserDisabled', 'deleteUser', 'endTwoFactor', 'resetLink', 'saveRank',
  'deleteRank', 'createInvite', 'revokeInvite', 'sharesOf', 'saveShares', 'removeShare', 'findLink', 'createLink',
  'changeLink', 'stopLink', 'removeLink',
];

contextBridge.exposeInMainWorld('api', {
  app: {
    minimize: () => ipcRenderer.send('window:minimize'),
    toggleMaximize: () => ipcRenderer.send('window:toggleMaximize'),
    close: () => ipcRenderer.send('window:close'),
    onMaximizedChange: (handler) => {
      ipcRenderer.on('window:maximized', (_event, isMaximized) => handler(isMaximized));
    },
    planetImage: (name) => ipcRenderer.invoke('app:planetImage', name),
    setLanguage: (language) => ipcRenderer.send('app:language', language),
  },
  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    save: (settings) => ipcRenderer.invoke('settings:save', settings),
    openLoginCode: () => ipcRenderer.invoke('settings:openLoginCode'),
  },
  gateway: {
    connect: () => ipcRenderer.invoke('gateway:connect'),
    disconnect: () => ipcRenderer.invoke('gateway:disconnect'),
    status: () => ipcRenderer.invoke('gateway:status'),
  },
  twoFactor: {
    login: (code, remember) => ipcRenderer.invoke('twoFactor:login', { code, remember }),
    setup: () => ipcRenderer.invoke('twoFactor:setup'),
    enable: (code, remember) => ipcRenderer.invoke('twoFactor:enable', { code, remember }),
    disable: (code) => ipcRenderer.invoke('twoFactor:disable', { code }),
  },
  projects: {
    list: () => ipcRenderer.invoke('projects:list'),
    log: (id, after) => ipcRenderer.invoke('projects:log', { id, after }),
    act: (action, id) => ipcRenderer.invoke('projects:act', { action, id }),
    upload: (id, title) => ipcRenderer.invoke('projects:upload', { id, title }),
    cancelUpload: () => ipcRenderer.invoke('projects:cancelUpload'),
    onUploadProgress: (handler) => {
      ipcRenderer.on('projects:uploadProgress', (_event, progress) => handler(progress));
    },
  },
  torrents: {
    list: () => ipcRenderer.invoke('torrents:list'),
    add: (title) => ipcRenderer.invoke('torrents:add', title),
    addData: async (file) => ipcRenderer.invoke('torrents:addData', {
      name: file.name,
      data: await file.arrayBuffer(),
    }),
    act: (action, hash) => ipcRenderer.invoke('torrents:act', { action, hash }),
    settings: () => ipcRenderer.invoke('torrents:settings'),
    saveSettings: (values) => ipcRenderer.invoke('torrents:saveSettings', values),
    resize: (size) => ipcRenderer.invoke('torrents:resize', size),
    download: (hash, title) => ipcRenderer.invoke('torrents:download', { hash, title }),
    cancelDownload: () => ipcRenderer.invoke('torrents:cancelDownload'),
    getWatching: () => ipcRenderer.invoke('torrents:getWatching'),
    setWatching: (enabled) => ipcRenderer.invoke('torrents:setWatching', enabled),
    onDownloadProgress: (handler) => {
      ipcRenderer.on('torrents:downloadProgress', (_event, progress) => handler(progress));
    },
    onAutoAdded: (handler) => {
      ipcRenderer.on('torrents:autoAdded', (_event, result) => handler(result));
    },
  },
  ask: {
    send: (question) => ipcRenderer.send('ask:send', question),
    cancel: () => ipcRenderer.invoke('ask:cancel'),
    reset: () => ipcRenderer.invoke('ask:reset'),
    onProgress: (handler) => {
      ipcRenderer.on('ask:progress', (_event, progress) => handler(progress));
    },
    getSettings: () => ipcRenderer.invoke('ask:getSettings'),
    saveSettings: (settings) => ipcRenderer.invoke('ask:saveSettings', settings),
    setShare: (share) => ipcRenderer.invoke('ask:setShare', share),
    addToClaude: () => ipcRenderer.invoke('ask:addToClaude'),
    copyConfig: () => ipcRenderer.invoke('ask:copyConfig'),
  },
  player: {
    videos: (hash) => ipcRenderer.invoke('player:videos', hash),
    open: (source) => ipcRenderer.invoke('player:open', source),
    start: (options) => ipcRenderer.invoke('player:start', options),
    subtitle: (id, index) => ipcRenderer.invoke('player:subtitle', { id, index }),
    close: (id) => ipcRenderer.invoke('player:close', id),
    onCues: (handler) => {
      ipcRenderer.on('player:cues', (_event, cues) => handler(cues));
    },
  },
  converter: {
    // The page gets its files from the file picker or by dropping, and only this can tell their path.
    pathOf: (file) => webUtils.getPathForFile(file),
    probe: (file) => ipcRenderer.invoke('converter:probe', file),
    frame: (file, time) => ipcRenderer.invoke('converter:frame', { file, time }),
    run: (job) => ipcRenderer.invoke('converter:run', job),
    cancel: () => ipcRenderer.invoke('converter:cancel'),
    read: (id) => ipcRenderer.invoke('converter:read', id),
    save: (ids, title) => ipcRenderer.invoke('converter:save', { ids, title }),
    onProgress: (handler) => {
      ipcRenderer.on('converter:progress', (_event, progress) => handler(progress));
    },
  },
  previews: {
    getThumb: (item) => ipcRenderer.invoke('preview:getThumb', item),
    saveThumb: (item) => ipcRenderer.invoke('preview:saveThumb', item),
    readImage: (item) => ipcRenderer.invoke('preview:readImage', item),
  },
  connections: {
    list: (service) => ipcRenderer.invoke('connections:list', service),
    save: (service, config) => ipcRenderer.invoke('connections:save', { service, config }),
    remove: (id) => ipcRenderer.invoke('connections:remove', id),
  },
  db: {
    connect: (config) => ipcRenderer.invoke('db:connect', config),
    disconnect: () => ipcRenderer.invoke('db:disconnect'),
    query: (sql) => ipcRenderer.invoke('db:query', sql),
    trustCertificate: (fingerprint) => ipcRenderer.invoke('db:trustCertificate', fingerprint),
    forgetCertificate: (host, port) => ipcRenderer.invoke('db:forgetCertificate', { host, port }),
    listTables: () => ipcRenderer.invoke('db:listTables'),
  },
  activity: {
    list: (filter) => ipcRenderer.invoke('activity:list', filter),
    getSettings: () => ipcRenderer.invoke('activity:getSettings'),
    saveSettings: (values) => ipcRenderer.invoke('activity:saveSettings', values),
    onOpen: (handler) => {
      ipcRenderer.on('activity:open', () => handler());
    },
  },
  webAdmin: {
    get: () => ipcRenderer.invoke('webAdmin:get'),
    save: (values) => ipcRenderer.invoke('webAdmin:save', values),
  },
  people: Object.fromEntries(PEOPLE_CALLS.map((name) => (
    [name, (request) => ipcRenderer.invoke(`people:${name}`, request)]
  ))),
  backup: {
    get: () => ipcRenderer.invoke('backup:get'),
    save: (values) => ipcRenderer.invoke('backup:save', values),
    chooseFolder: (title) => ipcRenderer.invoke('backup:chooseFolder', title),
    estimate: (folder) => ipcRenderer.invoke('backup:estimate', folder),
    start: (confirmed) => ipcRenderer.invoke('backup:start', confirmed),
    cancel: () => ipcRenderer.invoke('backup:cancel'),
    openFolder: () => ipcRenderer.invoke('backup:openFolder'),
    contents: () => ipcRenderer.invoke('backup:contents'),
    restoreDatabase: (request) => ipcRenderer.invoke('backup:restoreDatabase', request),
    findMissing: () => ipcRenderer.invoke('backup:findMissing'),
    restoreMissing: () => ipcRenderer.invoke('backup:restoreMissing'),
    restoreDeleted: (file) => ipcRenderer.invoke('backup:restoreDeleted', file),
    onChange: (handler) => {
      ipcRenderer.on('backup:changed', (_event, state) => handler(state));
    },
  },
  dbBrowser: Object.fromEntries(DB_BROWSER_CALLS.map((name) => (
    [name, (request) => ipcRenderer.invoke(`dbBrowser:${name}`, request)]
  ))),
  databases: Object.fromEntries(DATABASE_CALLS.map((name) => (
    [name, (request) => ipcRenderer.invoke(`databases:${name}`, request)]
  ))),
  minio: {
    connect: (config) => ipcRenderer.invoke('minio:connect', config),
    disconnect: () => ipcRenderer.invoke('minio:disconnect'),
    listBuckets: () => ipcRenderer.invoke('minio:listBuckets'),
    createBucket: (bucketName) => ipcRenderer.invoke('minio:createBucket', bucketName),
    bucketStats: (bucket) => ipcRenderer.invoke('minio:bucketStats', bucket),
    removeBucket: (bucket, withFiles) => ipcRenderer.invoke('minio:removeBucket', { bucket, withFiles }),
    listObjects: (bucket, prefix) => ipcRenderer.invoke('minio:listObjects', { bucket, prefix }),
    upload: (bucket, prefix) => ipcRenderer.invoke('minio:upload', { bucket, prefix }),
    uploadFolder: (bucket, prefix) => ipcRenderer.invoke('minio:uploadFolder', { bucket, prefix }),
    cancelUpload: () => ipcRenderer.invoke('minio:cancelUpload'),
    onUploadProgress: (handler) => {
      ipcRenderer.on('minio:uploadProgress', (_event, progress) => handler(progress));
    },
    onConflict: (handler) => {
      ipcRenderer.on('minio:conflict', async (_event, { id, ...conflict }) => {
        const answer = await handler(conflict);
        ipcRenderer.send('minio:conflictAnswer', { id, answer });
      });
    },
    download: (bucket, key, suggestedName) =>
      ipcRenderer.invoke('minio:download', { bucket, key, suggestedName }),
    remove: (bucket, keys) => ipcRenderer.invoke('minio:remove', { bucket, keys }),
  },
});
