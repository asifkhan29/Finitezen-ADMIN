import { apiClient } from "./apiClient";

export type VisitCount = { name: string; people: number };

/** A source: its visitors, and who signed up, started the trial and first paid in the period. Older servers send only the visitors. */
export type SourceRow = VisitCount & { signups?: number; trials?: number; paid?: number };

/** Unique visitors of the public site, and where they came from. */
export type SiteVisits = {
  days: number;
  people: number;
  today: number;
  sources: SourceRow[];
  byDay: Record<string, number>;
  /** Sites without a name of their own in `sources`, links' own marks, and the first page opened: the ten biggest. */
  sites: VisitCount[];
  campaigns: VisitCount[];
  pages: VisitCount[];
};

export const adminVisitsApi = {
  get: async (days: number): Promise<SiteVisits> => {
    const res = await apiClient(`/api/admin/visits?days=${days}`, { method: "GET" });
    if (!res.ok) throw new Error("The visitors couldn't be loaded.");
    return res.json();
  },
};
