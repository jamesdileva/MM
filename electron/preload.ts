import { contextBridge, ipcRenderer } from 'electron';
import {
  BackupExportChannel,
  DbPingChannel,
  OpportunitiesExportChannel,
  OpportunitiesImportChannel,
  OpportunitiesListChannel,
  OpportunitiesSearchChannel,
  OpportunitiesSetStatusChannel,
  OpportunitiesSetProbabilityChannel,
  ScrapersRunChannel,
  ScrapersListChannel,
  ScrapersSetEnabledChannel,
  SchedulerStatusChannel,
  AnalyticsGetChannel,
  RecommendationsGetChannel,
  DuplicatesListChannel,
  DuplicatesDismissChannel,
  TrendsGetChannel,
  ContentCreateCandidateChannel,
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
  setOpportunityProbability: (id, probability) =>
    ipcRenderer.invoke(OpportunitiesSetProbabilityChannel, id, probability),
  runScrapers: () => ipcRenderer.invoke(ScrapersRunChannel),
  listScrapers: () => ipcRenderer.invoke(ScrapersListChannel),
  setSourceEnabled: (id, enabled) => ipcRenderer.invoke(ScrapersSetEnabledChannel, id, enabled),
  getSchedulerStatus: () => ipcRenderer.invoke(SchedulerStatusChannel),
  getAnalytics: () => ipcRenderer.invoke(AnalyticsGetChannel),
  getRecommendations: () => ipcRenderer.invoke(RecommendationsGetChannel),
  listPossibleDuplicates: () => ipcRenderer.invoke(DuplicatesListChannel),
  dismissPossibleDuplicate: (fingerprint) =>
    ipcRenderer.invoke(DuplicatesDismissChannel, fingerprint),
  getTrends: () => ipcRenderer.invoke(TrendsGetChannel),
  createContentCandidate: (candidate) =>
    ipcRenderer.invoke(ContentCreateCandidateChannel, candidate),
  getSettings: () => ipcRenderer.invoke(SettingsGetChannel),
  setSettings: (partial) => ipcRenderer.invoke(SettingsSetChannel, partial),
  exportDatabaseBackup: () => ipcRenderer.invoke(BackupExportChannel),
  exportOpportunitiesJson: () => ipcRenderer.invoke(OpportunitiesExportChannel),
  importOpportunitiesJson: () => ipcRenderer.invoke(OpportunitiesImportChannel),
};

contextBridge.exposeInMainWorld('moneyOS', bridge);
