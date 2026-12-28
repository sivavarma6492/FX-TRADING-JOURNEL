export interface AppInfo {
  name: string;
  version: string;
  electron: string;
  chrome: string;
  node: string;
  platform: string;
  arch: string;
  hostname: string;
  userDataPath: string;
  isDev: boolean;
}

export type WindowAction = "minimize" | "maximize" | "close";

export interface SivaahoBridge {
  mt5Launch: (action: "get" | "choose" | "off") => Promise<string>;
  getAppInfo: () => Promise<AppInfo>;
  windowControl: (action: WindowAction) => Promise<void>;
}

declare global {
  interface Window {
    /** Present only when running inside Electron. */
    sivaaho?: SivaahoBridge;
  }
}
