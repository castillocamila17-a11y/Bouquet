// Bouquet ↔ Google Drive
// Your wines live in a "Bouquet backups" folder in your Google Drive. The Bouquet app reads
// them from here when it opens and sends every change back here.
//
// Your secret key is NOT stored in this code. Set it under Project Settings → Script Properties
// as SECRET (see README.md). That way this file can be shared or committed safely.

const FOLDER_NAME = 'Bouquet backups';
const SHEET_NAME = 'Bouquet wines';
const DATA_FILE = 'bouquet-latest.json';
const KEEP_DAILY = 30;               // how many dated snapshot files to keep
const VERSION = 2;

const COLUMNS = ['name', 'type', 'vintage', 'varietal', 'region', 'producer', 'rating',
                 'status', 'notes', 'created_at', 'updated_at', 'id'];

// The app sends every request as a POST with {secret, action, ...}.
function doPost(e) {
  let body;
  try { body = JSON.parse(e.postData.contents); } catch (err) { return reply({ ok: false, error: 'Bad request' }); }
  const secret = PropertiesService.getScriptProperties().getProperty('SECRET');
  if (!secret) return reply({ ok: false, error: 'Add a SECRET script property in Apps Script first' });
  if (body.secret !== secret) return reply({ ok: false, error: 'Wrong secret key' });

  if (body.action === 'load') return reply({ ok: true, version: VERSION, wines: readData().wines });
  if (body.action === 'apply') return reply(applyChanges(body.ops));
  if (body.action === 'save') return reply(saveAll(body.wines));   // used by older versions of the app
  return reply({ ok: false, error: 'Unknown action' });
}

// Apply a list of changes from one device and return the full, up-to-date list.
// ops: [{type:'upsert', wine:{...}} | {type:'delete', id, at}]
// If two devices edit the same wine, the edit with the later updated_at wins.
function applyChanges(ops) {
  if (!Array.isArray(ops)) return { ok: false, error: 'No changes in request' };
  return withLock(() => {
    const data = readData();
    const byId = {};
    data.wines.forEach(w => { byId[w.id] = w; });
    let changed = false;

    ops.forEach(op => {
      if (!op) return;
      if (op.type === 'upsert' && op.wine && op.wine.id) {
        const w = op.wine;
        const stamp = w.updated_at || w.created_at || '';
        const deletedAt = data.deleted[w.id];
        if (deletedAt && deletedAt >= stamp) return;            // deleted after this edit
        const cur = byId[w.id];
        if (cur && (cur.updated_at || cur.created_at || '') > stamp) return;  // newer copy already here
        byId[w.id] = w;
        if (deletedAt) delete data.deleted[w.id];
        changed = true;
      } else if (op.type === 'delete' && op.id) {
        if (byId[op.id]) { delete byId[op.id]; changed = true; }
        data.deleted[op.id] = op.at || new Date().toISOString();
        changed = true;
      }
    });

    const wines = Object.keys(byId).map(id => byId[id])
      .sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
    const savedAt = changed ? writeData(wines, data.deleted) : data.exported_at;
    return { ok: true, version: VERSION, wines: wines, saved_at: savedAt || new Date().toISOString() };
  });
}

function saveAll(wines) {
  if (!Array.isArray(wines)) return { ok: false, error: 'No wines in request' };
  return withLock(() => {
    const data = readData();
    // Never let an empty phone wipe out wines that are in Drive.
    if (wines.length === 0 && data.wines.length > 0) {
      return { ok: false, error: 'Refusing to replace your Drive wines with an empty list' };
    }
    const savedAt = writeData(wines, data.deleted);
    return { ok: true, count: wines.length, saved_at: savedAt };
  });
}

function readData() {
  const files = getFolder().getFilesByName(DATA_FILE);
  if (!files.hasNext()) return { wines: [], deleted: {}, exported_at: null };
  try {
    const d = JSON.parse(files.next().getBlob().getDataAsString());
    return { wines: d.wines || [], deleted: d.deleted || {}, exported_at: d.exported_at || null };
  } catch (err) {
    return { wines: [], deleted: {}, exported_at: null };
  }
}

function writeData(wines, deleted) {
  const folder = getFolder();
  const savedAt = new Date().toISOString();
  const json = JSON.stringify({ app: 'bouquet', version: VERSION, exported_at: savedAt, wines: wines, deleted: deleted || {} }, null, 2);
  writeFile(folder, DATA_FILE, json);
  const day = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  writeFile(folder, 'bouquet-' + day + '.json', json);
  pruneSnapshots(folder);
  writeSheet(folder, wines);
  return savedAt;
}

function withLock(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}

function getFolder() {
  const it = DriveApp.getFoldersByName(FOLDER_NAME);
  return it.hasNext() ? it.next() : DriveApp.createFolder(FOLDER_NAME);
}

function writeFile(folder, name, content) {
  const it = folder.getFilesByName(name);
  if (it.hasNext()) it.next().setContent(content);
  else folder.createFile(name, content, 'application/json');
}

function pruneSnapshots(folder) {
  const snaps = [];
  const it = folder.getFiles();
  while (it.hasNext()) {
    const f = it.next();
    if (/^bouquet-\d{4}-\d{2}-\d{2}\.json$/.test(f.getName())) snaps.push(f);
  }
  snaps.sort((a, b) => b.getName().localeCompare(a.getName()));
  snaps.slice(KEEP_DAILY).forEach(f => f.setTrashed(true));
}

// A spreadsheet copy of your wines, so you can browse them in Drive.
// It's rewritten on every change, so edits made in the sheet itself are not kept.
function writeSheet(folder, wines) {
  const props = PropertiesService.getScriptProperties();
  let ss = null;
  const id = props.getProperty('SHEET_ID');
  if (id) { try { ss = SpreadsheetApp.openById(id); } catch (err) { ss = null; } }
  if (!ss) {
    ss = SpreadsheetApp.create(SHEET_NAME);
    DriveApp.getFileById(ss.getId()).moveTo(folder);
    props.setProperty('SHEET_ID', ss.getId());
  }
  const sheet = ss.getSheets()[0];
  sheet.clearContents();
  const rows = [COLUMNS].concat(wines.map(w => COLUMNS.map(c => cell(w[c]))));
  sheet.getRange(1, 1, rows.length, COLUMNS.length).setValues(rows);
  sheet.setFrozenRows(1);
}

function cell(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string' && /^[=+\-@]/.test(v)) return "'" + v; // keep text as text
  return v;
}

function reply(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// Run this once from the editor to grant access and create the folder and spreadsheet.
function testSetup() {
  if (!PropertiesService.getScriptProperties().getProperty('SECRET')) {
    throw new Error('Add a script property named SECRET first (Project Settings → Script Properties).');
  }
  const folder = getFolder();
  writeSheet(folder, readData().wines);
  Logger.log('Ready. Folder: ' + folder.getUrl());
}
