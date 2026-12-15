import { contextBridge, ipcRenderer } from 'electron';
import {
  DbPingChannel,
  OpportunitiesListChannel,
  type MoneyOSBridge,
} from '../shared/ipc';

const bridge: MoneyOSBridge = {
  pingDb: () => ipcRenderer.invoke(DbPingChannel),
  listOpportunities: () => ipcRenderer.invoke(OpportunitiesListChannel),
};

contextBridge.exposeInMainWorld('moneyOS', bridge);
