import { createContext, useContext } from "react";

/** True when the app is opened from another device (a phone): read-only, no editing pages. */
export const RemoteContext = createContext(false);
export const useRemote = () => useContext(RemoteContext);

/** Who is signed in (only when the app login is turned on). */
export interface AuthInfo { enabled: boolean; username: string | null; signOut: () => void; refresh: () => void }
export const AuthContext = createContext<AuthInfo>({ enabled: false, username: null, signOut: () => undefined, refresh: () => undefined });
export const useAuth = () => useContext(AuthContext);
