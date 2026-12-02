import * as Updates from "expo-updates";
import { useEffect } from "react";
import { AppState } from "react-native";

// Pulls a published update when the app opens and every time it comes back to the foreground
// (iOS keeps the app resident, so a check only at launch would almost never run).
export function useOtaUpdate() {
  useEffect(() => {
    if (__DEV__ || !Updates.isEnabled) return;
    let last = 0;
    const check = async () => {
      if (Date.now() - last < 60000) return;
      last = Date.now();
      try {
        const r = await Updates.checkForUpdateAsync();
        if (r.isAvailable) {
          await Updates.fetchUpdateAsync();
          await Updates.reloadAsync();
        }
      } catch {}
    };
    check();
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") check();
    });
    return () => sub.remove();
  }, []);
}
