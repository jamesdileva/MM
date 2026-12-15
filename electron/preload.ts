import { contextBridge, ipcRenderer } from 'electron';
import {
  BackupExportChannel,
  DbPingChannel,
  OpportunitiesExportChannel,
  OpportunitiesImportChannel,
  OpportunitiesListChannel,
  OpportunitiesSearchChannel,
  OpportunitiesSetStatusChannel,
  ScrapersRunChannel,
  SettingsGetChannel,
  SettingsSetChannel,
  type MoneyOSBridge,
} from '../shared/ipc';

const bridge: MoneyOSBridge = {
  pingDb: () => ipcRenderer.invoke(DbPingChannel),
  listOpportunities: () => ipcRenderer.invoke(OpportunitiesListChannel),
  searchOpportunities: (filter) => ipcRenderer.invoke(OpportunitiesSearchChannel, filter),
  setOpportunityStatus: (id, status) =>
    ipcRenderer.invoke(OpportunitiesSetStatusChannel, id, status),
  runScrapers: () => ipcRenderer.invoke(ScrapersRunChannel),
  getSettings: () => ipcRenderer.invoke(SettingsGetChannel),
  setSettings: (partial) => ipcRenderer.invoke(SettingsSetChannel, partial),
  exportDatabaseBackup: () => ipcRenderer.invoke(BackupExportChannel),
  exportOpportunitiesJson: () => ipcRenderer.invoke(OpportunitiesExportChannel),
  importOpportunitiesJson: () => ipcRenderer.invoke(OpportunitiesImportChannel),
};

contextBridge.exposeInMainWorld('moneyOS', bridge);
