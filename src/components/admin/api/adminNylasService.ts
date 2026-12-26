import { apiClient } from "./apiClient";

/* MAILBOXES, for the admin pages: every one people connected, removing a full
   one at the mail provider, and setting up the light mailbox. */

export interface NylasGrantDto {
  id: string;
  /** The provider's own id. Null for a light mailbox. */
  grantId: string | null;
  hrId: string;
  ownerEmail: string;
  mailbox: string;
  country: string;
  /** FULL: their own inbox, billed to us every month. LIGHT: our address for CVs, free. */
  kind: "FULL" | "LIGHT";
  status: "Active" | "Paused" | "Plan ended" | "Receives only";
  /** We pay for it this month. */
  billed: boolean;
  /** When it was connected. */
  lastSync: string | null;
}

export interface NylasMonitorResponse {
  totalGrants: number;
  activeGrants: number;
  revokedGrants: number;
  grants: NylasGrantDto[];
}

export type Open = "OFF" | "TEST" | "ON";

export interface LightMailSetup {
  domain: string;
  /** Where the domain's mail has to go, first one first. */
  mxWanted: string[];
  mx: string[];
  mxOk: boolean;
  mxError: string | null;
  /** Whether Brevo passes the mail on to us. OTHER: it posts to another address. */
  hook: "OK" | "NONE" | "OTHER" | "NO_KEY";
  hookError: string | null;
  googleKeys: boolean;
  googleClientId: string;
  /** SEPARATE: a Google client of its own. LOGIN: the sign-in one. HALF: only one of its two values is set, so the sign-in one is used. Not sent by an older server. */
  googleClient?: "SEPARATE" | "LOGIN" | "HALF";
  googleRedirect: string;
  receiving: Open;
  gmail: Open;
  lastMailAt: string | null;
  people: number;
  withGmail: number;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await apiClient(path, init);
  const text = await res.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  if (!res.ok) {
    const b = body as Record<string, unknown> | null;
    throw new Error(String(b?.message || b?.error || `The server answered ${res.status}.`));
  }
  return body as T;
}

export const adminNylasApi = {
  getMonitorData: () => request<NylasMonitorResponse>("/api/admin/nylas"),
  remove: (id: string) => request<null>(`/api/admin/nylas/${encodeURIComponent(id)}`, { method: "DELETE" }),
};

export const adminLightMailApi = {
  setup: () => request<LightMailSetup>("/api/admin/light-mail"),
  save: (change: { receiving?: Open; gmail?: Open }) =>
    request<LightMailSetup>("/api/admin/light-mail", { method: "PUT", body: JSON.stringify(change) }),
  connect: () => request<LightMailSetup>("/api/admin/light-mail/connect", { method: "POST" }),
};
