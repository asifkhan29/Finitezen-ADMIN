import { apiClient } from "./apiClient";

export interface AdminFeedbackDto {
  id: string;
  email: string;
  role: string;
  message: string;
  images: string[] | null;
  status: string;
  ts: string;
  rating?: number | null; // 1-5, or null
  source?: string | null; // SIDEBAR, LOGOUT, SUPPORT (old records: none, also support)
}

/** "support": the Support page. "feedback": stars and words from the Feedback page or on signing out. */
export type FeedbackKind = "support" | "feedback";

export const adminFeedbackApi = {
  getFeedbacks: async (kind?: FeedbackKind): Promise<AdminFeedbackDto[]> => {
    const res = await apiClient(kind ? `/api/admin/feedback?kind=${kind}` : "/api/admin/feedback", { method: "GET" });
    if (!res.ok) throw new Error("Failed to load feedback");
    return res.json();
  },
  
  resolve: async (id: string): Promise<void> => {
    const res = await apiClient(`/api/admin/feedback/${id}/resolve`, { method: "PATCH" });
    if (!res.ok) throw new Error("Failed to resolve feedback");
  }
};