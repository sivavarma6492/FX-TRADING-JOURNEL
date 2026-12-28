import { useSyncExternalStore } from "react";
import { scopeStore, type Scope } from "../store/scopeStore";

/** `accountId` is "" for all accounts, otherwise the chosen account's id (ready to send to the API). */
export function useScope(): { scope: Scope; accountId: string; setScope: (s: Scope) => void } {
  const scope = useSyncExternalStore(scopeStore.subscribe, scopeStore.get);
  return { scope, accountId: scope === "all" ? "" : String(scope), setScope: scopeStore.set };
}
