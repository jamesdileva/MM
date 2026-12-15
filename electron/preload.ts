import { contextBridge, ipcRenderer } from 'electron';
import {
  DbPingChannel,
  OpportunitiesListChannel,
  ScrapersRunChannel,
  type MoneyOSBridge,
} from '../shared/ipc';

const bridge: MoneyOSBridge = {
  pingDb: () => ipcRenderer.invoke(DbPingChannel),
  listOpportunities: () => ipcRenderer.invoke(OpportunitiesListChannel),
  runScrapers: () => ipcRenderer.invoke(ScrapersRunChannel),
};

contextBridge.exposeInMainWorld('moneyOS', bridge);
