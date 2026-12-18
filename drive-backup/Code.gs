// Bouquet → Google Drive backup
// Paste this into a new project at script.google.com. Setup steps are in README.md next to this file.

const SECRET = 'Lunamocha17';          // ← change to a long secret, and enter the same one in Bouquet
const FOLDER_NAME = 'Bouquet backups';
const SHEET_NAME = 'Bouquet wines';
const KEEP_DAILY = 30;               // how many dated snapshot files to keep

const COLUMNS = ['name', 'type', 'vintage', 'varietal', 'region', 'producer', 'rating',
                 'status', 'notes', 'created_at', 'updated_at', 'id'];

// Bouquet sends every request as a POST with {secret, action, ...}.
function doPost(e) {
  let body;
  try { body = JSON.parse(e.postData.contents); } catch (err) { return reply({ ok: false, error: 'Bad request' }); }
  if (SECRET === 'CHANGE-ME') return reply({ ok: false, error: 'Set SECRET in the Apps Script code first' });
  if (body.secret !== SECRET) return reply({ ok: false, error: 'Wrong secret key' });

  if (body.action === 'load') return reply({ ok: true, wines: readLatest() });
  if (body.action === 'save') return reply(save(body.wines));
  return reply({ ok: false, error: 'Unknown action' });
}

function save(wines) {
  if (!Array.isArray(wines)) return { ok: false, error: 'No wines in request' };
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    // Never let an empty phone wipe out a backup that has wines in it.
    if (wines.length === 0 && readLatest().length > 0) {
      return { ok: false, error: 'Refusing to replace your Drive backup with an empty list' };
    }
    const folder = getFolder();
    const savedAt = new Date().toISOString();
    const json = JSON.stringify({ app: 'bouquet', version: 1, exported_at: savedAt, wines: wines }, null, 2);
    writeFile(folder, 'bouquet-latest.json', json);
    const day = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
    writeFile(folder, 'bouquet-' + day + '.json', json);
    pruneSnapshots(folder);
    writeSheet(folder, wines);
    return { ok: true, count: wines.length, saved_at: savedAt };
  } finally {
    lock.releaseLock();
  }
}

function readLatest() {
  const files = getFolder().getFilesByName('bouquet-latest.json');
  if (!files.hasNext()) return [];
  try { return JSON.parse(files.next().getBlob().getDataAsString()).wines || []; } catch (err) { return []; }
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

// A spreadsheet copy of the wines table, so you can browse it in Drive.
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
  const folder = getFolder();
  writeSheet(folder, readLatest());
  Logger.log('Ready. Folder: ' + folder.getUrl());
}
