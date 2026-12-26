import { apiClient } from "./apiClient";

/** Where a request is. "Resolved" is shown as Done (help requests) or Read (feedback). */
export type FeedbackStatus = "Pending" | "Working" | "Resolved";

export interface AdminFeedbackDto {
  id: string;
  email: string;
  role: string;
  message: string;
  /** Only an older server sends the pictures with the list; now imageCount says how many there are. */
  images: string[] | null;
  status: string;
  ts: string;
  rating?: number | null; // 1-5, or null
  source?: string | null; // SIDEBAR, LOGOUT, SUPPORT (old records: none, also support)
  userId?: string | null;
  /** The number to call back on; none on feedback and on requests from before it was asked. */
  phone?: string | null;
  imageCount?: number;
  /** When the status last changed, and which admin did it. */
  statusAt?: string | null;
  statusBy?: string | null;
}

/** "support": the Support page. "feedback": stars and words from the Feedback page or on signing out. */
export type FeedbackKind = "support" | "feedback";

/** The server's own words when it has some ("This request isn't there any more."). */
async function problem(res: Response, fallback: string): Promise<Error> {
  try {
    const body = await res.json();
    const said = body?.message || body?.error;
    if (typeof said === "string" && said.trim() && res.status < 500) return new Error(said);
  } catch {
    // Not JSON: the plain words.
  }
  return new Error(`${fallback} (code ${res.status})`);
}

export const adminFeedbackApi = {
  getFeedbacks: async (kind?: FeedbackKind): Promise<AdminFeedbackDto[]> => {
    const res = await apiClient(kind ? `/api/admin/feedback?kind=${kind}` : "/api/admin/feedback", { method: "GET" });
    if (!res.ok) throw await problem(res, "The list couldn't be loaded. Please try again.");
    return res.json();
  },

  /** One request's screenshots, read when they are opened. */
  getImages: async (id: string): Promise<string[]> => {
    const res = await apiClient(`/api/admin/feedback/${encodeURIComponent(id)}/images`, { method: "GET" });
    if (!res.ok) throw await problem(res, "The screenshots couldn't be loaded. Please try again.");
    return res.json();
  },

  setStatus: async (id: string, status: FeedbackStatus): Promise<void> => {
    const res = await apiClient(`/api/admin/feedback/${encodeURIComponent(id)}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
    if (!res.ok) throw await problem(res, "That couldn't be saved. Please try again.");
  },
};
