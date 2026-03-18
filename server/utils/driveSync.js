/**
 * BharatBooks – Google Drive Sync
 * ---------------------------------
 * • On startup  : downloads latest DB from Drive if it is newer than local
 * • Every 10 min: uploads current DB to Drive (overwrites)
 * • On shutdown : final upload so nothing is lost
 *
 * Setup: place your Service-Account JSON file at
 *        server/data/drive-credentials.json
 * Share your Drive folder with the service-account email address.
 */

const { google } = require('googleapis');
const fs   = require('fs');
const path = require('path');

const DRIVE_FOLDER_ID   = '1ELwVu2vqTYdFZe-HQTLaSY3uisIjZMD9';
const DB_PATH           = path.join(__dirname, '../data/bharatbooks.db');
const CREDS_PATH        = path.join(__dirname, '../data/drive-credentials.json');
const SYNC_INTERVAL_MS  = 10 * 60 * 1000; // 10 minutes
const DB_FILENAME       = 'bharatbooks.db';

let drive        = null;
let syncTimer    = null;
let isSyncing    = false;

// ── init ──────────────────────────────────────────────────────────────────────
async function initDriveSync() {
  if (!fs.existsSync(CREDS_PATH)) {
    console.log('[Drive] drive-credentials.json not found – sync disabled.');
    console.log('[Drive] See GOOGLE_DRIVE_SETUP.txt for setup instructions.');
    return false;
  }

  try {
    const credentials = JSON.parse(fs.readFileSync(CREDS_PATH, 'utf8'));
    const auth = new google.auth.GoogleAuth({
      credentials,
      scopes: ['https://www.googleapis.com/auth/drive'],
    });
    drive = google.drive({ version: 'v3', auth });

    // Test the connection
    await drive.files.list({ q: `'${DRIVE_FOLDER_ID}' in parents`, pageSize: 1 });
    console.log('[Drive] Connected to Google Drive ✓');

    // Download latest DB if Drive version is newer
    await syncOnStartup();

    // Schedule regular uploads
    syncTimer = setInterval(() => uploadToDrive('auto-sync'), SYNC_INTERVAL_MS);

    // Upload on clean shutdown
    process.on('SIGINT',  () => shutdownSync('SIGINT'));
    process.on('SIGTERM', () => shutdownSync('SIGTERM'));

    return true;
  } catch (err) {
    console.error('[Drive] Init failed:', err.message);
    return false;
  }
}

// ── find file on Drive ────────────────────────────────────────────────────────
async function findOnDrive() {
  const res = await drive.files.list({
    q: `name='${DB_FILENAME}' and '${DRIVE_FOLDER_ID}' in parents and trashed=false`,
    fields: 'files(id,name,modifiedTime,size)',
    orderBy: 'modifiedTime desc',
    pageSize: 1,
  });
  return res.data.files[0] || null;
}

// ── startup: download if Drive is newer ──────────────────────────────────────
async function syncOnStartup() {
  try {
    const remote = await findOnDrive();
    if (!remote) {
      // Nothing on Drive yet — upload current local DB
      console.log('[Drive] No DB on Drive yet, uploading initial copy...');
      await uploadToDrive('initial');
      return;
    }

    const remoteTime = new Date(remote.modifiedTime).getTime();
    let localTime = 0;
    if (fs.existsSync(DB_PATH)) {
      localTime = fs.statSync(DB_PATH).mtimeMs;
    }

    if (remoteTime > localTime + 5000) {
      // Drive version is more than 5 seconds newer — download it
      console.log('[Drive] Newer DB found on Drive, downloading...');
      await downloadFromDrive(remote.id);
      console.log('[Drive] Database restored from Google Drive ✓');
    } else {
      console.log('[Drive] Local DB is up to date.');
      // Upload to Drive to make sure it has the latest
      await uploadToDrive('startup');
    }
  } catch (err) {
    console.error('[Drive] Startup sync error:', err.message);
  }
}

// ── upload local DB → Drive ───────────────────────────────────────────────────
async function uploadToDrive(reason = '') {
  if (!drive || isSyncing) return;
  if (!fs.existsSync(DB_PATH)) return;

  isSyncing = true;
  try {
    const existing = await findOnDrive();
    const media = {
      mimeType: 'application/x-sqlite3',
      body: fs.createReadStream(DB_PATH),
    };

    if (existing) {
      // Update existing file
      await drive.files.update({
        fileId: existing.id,
        media,
        fields: 'id,modifiedTime',
      });
    } else {
      // Create new file
      await drive.files.create({
        requestBody: {
          name: DB_FILENAME,
          parents: [DRIVE_FOLDER_ID],
        },
        media,
        fields: 'id,modifiedTime',
      });
    }
    const ts = new Date().toLocaleTimeString('en-IN');
    console.log(`[Drive] DB uploaded (${reason}) at ${ts} ✓`);
  } catch (err) {
    console.error('[Drive] Upload error:', err.message);
  } finally {
    isSyncing = false;
  }
}

// ── download Drive DB → local ─────────────────────────────────────────────────
async function downloadFromDrive(fileId) {
  const dest = fs.createWriteStream(DB_PATH);
  const res  = await drive.files.get(
    { fileId, alt: 'media' },
    { responseType: 'stream' }
  );
  return new Promise((resolve, reject) => {
    res.data
      .on('error', reject)
      .pipe(dest)
      .on('finish', resolve)
      .on('error', reject);
  });
}

// ── shutdown: final upload ────────────────────────────────────────────────────
async function shutdownSync(signal) {
  console.log(`\n[Drive] ${signal} received — uploading final DB backup...`);
  if (syncTimer) clearInterval(syncTimer);
  await uploadToDrive('shutdown');
  process.exit(0);
}

// ── manual trigger (for admin API) ───────────────────────────────────────────
async function manualSync() {
  if (!drive) return { ok: false, message: 'Drive not configured' };
  await uploadToDrive('manual');
  return { ok: true, message: 'Database synced to Google Drive' };
}

module.exports = { initDriveSync, manualSync };
