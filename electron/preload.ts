import { contextBridge, ipcRenderer } from 'electron';
import { DbPingChannel, type MoneyOSBridge } from '../shared/ipc';

const bridge: MoneyOSBridge = {
  pingDb: () => ipcRenderer.invoke(DbPingChannel),
};

contextBridge.exposeInMainWorld('moneyOS', bridge);
