import { contextBridge, ipcRenderer } from 'electron';
import {
  DbPingChannel,
  OpportunitiesListChannel,
  OpportunitiesSearchChannel,
  OpportunitiesSetStatusChannel,
  ScrapersRunChannel,
  type MoneyOSBridge,
} from '../shared/ipc';

const bridge: MoneyOSBridge = {
  pingDb: () => ipcRenderer.invoke(DbPingChannel),
  listOpportunities: () => ipcRenderer.invoke(OpportunitiesListChannel),
  searchOpportunities: (filter) => ipcRenderer.invoke(OpportunitiesSearchChannel, filter),
  setOpportunityStatus: (id, status) =>
    ipcRenderer.invoke(OpportunitiesSetStatusChannel, id, status),
  runScrapers: () => ipcRenderer.invoke(ScrapersRunChannel),
};

contextBridge.exposeInMainWorld('moneyOS', bridge);
