/**
 * "Beni Hatırla": the session itself is kept by the auth client. When the student leaves the box
 * unticked, the choice is noted here and the session is dropped the next time the browser is opened
 * again (a fresh tab group has no `sk-tab` mark), so a shared computer does not stay signed in.
 */
const CHOICE = "sk-remember";
const TAB = "sk-tab";

export function saveRememberChoice(remember: boolean) {
  try {
    localStorage.setItem(CHOICE, remember ? "1" : "0");
    sessionStorage.setItem(TAB, "1");
  } catch {
    /* storage unavailable */
  }
}

/** True when a not-remembered session survived a browser restart and must be closed. */
export function shouldDropSession(): boolean {
  try {
    const drop = localStorage.getItem(CHOICE) === "0" && sessionStorage.getItem(TAB) !== "1";
    sessionStorage.setItem(TAB, "1");
    if (drop) localStorage.removeItem(CHOICE);
    return drop;
  } catch {
    return false;
  }
}
