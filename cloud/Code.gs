/**
 * Keeps the notebook's progress in this Google Sheet. How to set it up: see README, "Online saving".
 * @OnlyCurrentDoc
 *
 * One row per person on "Progress". Before the first save of each day, the previous copy is added to
 * "Daily copies". This script never deletes anything.
 */
var CELL = 45000;      // a cell holds 50,000 characters, so long progress is spread over several
var BIGGEST = 4000000; // characters in one save
var MOST_PEOPLE = 50;

function doGet() { return ContentService.createTextOutput('The notebook is switched on.'); }

function doPost(e) {
  var lock = LockService.getScriptLock(), out;
  if (!lock.tryLock(20000)) return reply({ error: 'busy' });
  try { out = handle(JSON.parse(e.postData.contents)); SpreadsheetApp.flush(); }
  catch (err) { out = { error: String(err && err.message || err) }; }
  finally { lock.releaseLock(); }
  return reply(out);
}
function reply(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function handle(ask) {
  var name = String(ask.name || '').normalize('NFC').trim().replace(/\s+/g, ' '), key = name.toLowerCase();
  if (!/^[\p{L}\p{N}][\p{L}\p{M}\p{N} .'’-]{0,39}$/u.test(name)) return { error: 'name' };
  var sheet = tab('Progress', ['Key', 'Name', 'Version', 'Saved', 'Parts', 'Length', 'Progress (do not edit)']), old = find(sheet, key);

  if (ask.do === 'read') return old ? { found: true, name: old.name, version: old.version, data: old.text } : { found: false };
  if (ask.do !== 'save') return { error: 'unknown request' };

  /* Someone else saved since this browser last looked: it must read again and join first */
  if ((old ? old.version : 0) !== ask.version) return { clash: true };
  if (typeof ask.data !== 'string' || ask.data.length > BIGGEST) return { error: 'too big' };
  if (JSON.parse(ask.data).v !== 2) return { error: 'not a notebook' };
  if (!old && sheet.getLastRow() > MOST_PEOPLE) return { error: 'too many names' };

  var now = new Date();
  if (old && day(new Date(old.saved)) !== day(now)) {
    var copies = tab('Daily copies', ['Key', 'Name', 'Version', 'Saved', 'Parts', 'Length', 'Progress (do not edit)']);
    write(copies, copies.getLastRow() + 1, old.key, old.name, old.version, old.saved, old.text);
  }
  var version = (old ? old.version : 0) + 1;
  write(sheet, old ? old.row : sheet.getLastRow() + 1, key, old ? old.name : name, version, now.toISOString(), ask.data);
  return { version: version };
}

function day(d) { return Utilities.formatDate(d, Session.getScriptTimeZone(), 'yyyy-MM-dd'); }

function tab(title, heads) {
  var book = SpreadsheetApp.getActiveSpreadsheet(), sheet = book.getSheetByName(title);
  if (!sheet) { sheet = book.insertSheet(title); sheet.getRange(1, 1, 1, heads.length).setValues([heads]); sheet.setFrozenRows(1); }
  return sheet;
}

function find(sheet, key) {
  var last = sheet.getLastRow();
  if (last < 2) return null;
  var keys = sheet.getRange(2, 1, last - 1, 1).getValues();
  for (var i = 0; i < keys.length; i++) if (String(keys[i][0]) === key) {
    var r = sheet.getRange(i + 2, 1, 1, sheet.getLastColumn()).getValues()[0];
    var text = r.slice(6, 6 + Number(r[4])).map(function (part) { return String(part).slice(1); }).join('');
    /* Damaged by hand? Stop, so that it is never saved over. */
    if (!text || text.length !== Number(r[5])) throw new Error('the saved copy in the sheet looks damaged');
    return { row: i + 2, key: key, name: String(r[1]), version: Number(r[2]), saved: String(r[3]), text: text };
  }
  return null;
}

function write(sheet, row, key, name, version, saved, text) {
  /* Plain letters only, and a "~" in front, so Sheets can't mistake a piece for a formula or a number */
  text = text.replace(/[\u007f-\uffff]/g, function (c) { return '\\u' + ('000' + c.charCodeAt(0).toString(16)).slice(-4); });
  var parts = [];
  for (var i = 0; i < text.length; i += CELL) parts.push('~' + text.slice(i, i + CELL));
  var cells = [key, name, String(version), saved, String(parts.length), String(text.length)].concat(parts);
  var width = Math.max(cells.length, sheet.getLastColumn());
  while (cells.length < width) cells.push('');
  if (sheet.getMaxColumns() < width) sheet.insertColumnsAfter(sheet.getMaxColumns(), width - sheet.getMaxColumns());
  if (sheet.getMaxRows() < row) sheet.insertRowsAfter(sheet.getMaxRows(), row - sheet.getMaxRows());
  sheet.getRange(row, 1, 1, width).setNumberFormat('@').setValues([cells]);
}
