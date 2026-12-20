/** Remembers, on this device, where a visitor came from and where to send them back after sign-in. */
import { readVisit, safeReturnPath } from "./growth";

const SOURCE = "rn-kaynak", INVITE = "rn-davet", RETURN = "rn-donus";
const DAY = 86_400_000;

type Stored<T> = { value: T; at: number };

function put<T>(key: string, value: T) {
  try { localStorage.setItem(key, JSON.stringify({ value, at: Date.now() } satisfies Stored<T>)); } catch { /* storage unavailable */ }
}
function take(key: string, maxAge: number): unknown {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    localStorage.removeItem(key);
    const parsed = JSON.parse(raw) as Partial<Stored<unknown>>;
    return typeof parsed.at === "number" && Date.now() - parsed.at <= maxAge ? parsed.value : null;
  } catch {
    return null;
  }
}

/** Called once per page load; the first source wins so a later visit does not overwrite it. */
export function captureVisit(pathname: string, search: string) {
  const visit = readVisit(pathname, search);
  try {
    if (visit.source && !localStorage.getItem(SOURCE)) put(SOURCE, { source: visit.source, campaign: visit.campaign });
  } catch { /* storage unavailable */ }
  if (visit.invite) put(INVITE, visit.invite);
}

export function takeSource(): { source: string; campaign: string } | null {
  const v = take(SOURCE, 30 * DAY);
  if (!v || typeof v !== "object") return null;
  const { source, campaign } = v as { source?: unknown; campaign?: unknown };
  return typeof source === "string" && source ? { source, campaign: typeof campaign === "string" ? campaign : "" } : null;
}
export function takeInvite(): string | null {
  const v = take(INVITE, 30 * DAY);
  return typeof v === "string" && v ? v : null;
}

export function saveReturnTo(path: string) {
  const safe = safeReturnPath(path);
  if (safe) put(RETURN, safe);
}
export function takeReturnTo(): string | null {
  return safeReturnPath(take(RETURN, DAY));
}
