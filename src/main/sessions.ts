// The app's three sessions, never sharing cookies or storage:
// staff (the admin, persistent), kiosk (a public screen, wiped at each start), local (the
// app's own pages: kiosk setup, exit code).
import { session, type Session } from "electron";
import { APP_VERSION } from "./env";

export interface AppSessions {
  staff: Session;
  kiosk: Session;
  local: Session;
}

let sessions: AppSessions | null = null;

export function appSessions(): AppSessions {
  if (sessions) return sessions;
  const staff = session.fromPartition("persist:staff");
  const kiosk = session.fromPartition("persist:kiosk");
  const local = session.fromPartition("local");
  for (const each of [staff, kiosk]) {
    // Identifies the app in server logs; the site detects it through window.loupeDesktop.
    each.setUserAgent(`${each.getUserAgent()} LoupeDesktop/${APP_VERSION}`);
  }
  sessions = { staff, kiosk, local };
  return sessions;
}

export type PageKind = "staff" | "kiosk" | "local";

export function pageKind(target: Session): PageKind {
  const { staff, kiosk } = appSessions();
  if (target === staff) return "staff";
  if (target === kiosk) return "kiosk";
  return "local";
}
