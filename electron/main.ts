import { app, BrowserWindow, ipcMain } from 'electron';
import { join } from 'node:path';
import type Database from 'better-sqlite3';
import { getSchemaVersion, initializeDatabase } from '../backend/database';
import { rescoreAll } from '../backend/engine';
import { listOpportunities } from '../backend/opportunities';
import { loadSeedOpportunities } from '../backend/seed';
import { DbPingChannel, OpportunitiesListChannel } from '../shared/ipc';

let db: Database.Database | null = null;

function createWindow(): void {
  const win = new BrowserWindow({
    width: 1100,
    height: 750,
    show: false,
    backgroundColor: '#0f1115',
    webPreferences: {
      preload: join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  win.once('ready-to-show', () => win.show());

  const devUrl = process.env.ELECTRON_DEV_URL;
  if (devUrl) {
    void win.loadURL(devUrl);
  } else {
    void win.loadFile(join(__dirname, '../../dist/renderer/index.html'));
  }
}

app.whenReady().then(() => {
  const dbPath = join(app.getPath('userData'), 'money-os.db');
  db = initializeDatabase(dbPath);
  const seedSummary = loadSeedOpportunities(db);
  console.info(
    `[money-os] seed loaded: ${seedSummary.inserted} inserted, ${seedSummary.duplicates} duplicates, ${seedSummary.failures.length} failures`,
  );
  const rescoreSummary = rescoreAll(db);
  console.info(
    `[money-os] scores: ${rescoreSummary.scored} scored, ${rescoreSummary.unscored} unscored, ${rescoreSummary.updated} updated`,
  );

  ipcMain.handle(DbPingChannel, () => ({
    initialized: db !== null,
    schemaVersion: db ? getSchemaVersion(db) : 0,
  }));

  ipcMain.handle(OpportunitiesListChannel, () => (db ? listOpportunities(db) : []));

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('quit', () => {
  db?.close();
  db = null;
});
