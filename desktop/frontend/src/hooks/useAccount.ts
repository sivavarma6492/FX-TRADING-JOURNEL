import { useSyncExternalStore } from "react";
import { accountService, type AccountState } from "../services/accountService";

/** Everything the app knows about the active account and the live MT5 connection. */
export function useAccountState(): AccountState {
  return useSyncExternalStore(accountService.subscribe, accountService.getState);
}

/** Just the active journal account (null while loading or when none exists yet). */
export function useActiveAccount() {
  const s = useAccountState();
  return { account: s.live?.active_account ?? null, loaded: s.loaded, backendError: s.backendError };
}
