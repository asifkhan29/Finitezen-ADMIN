import { apiClient } from "./apiClient";

/** What a recruiter told us in the welcome pop-up. */
export interface OnboardingAnswer {
  userId: string;
  email: string | null;
  name: string | null;
  company: string | null;
  role: string | null;
  industries: string[];
  hiringProblems: string | null;
  /** "India, Saudi Arabia": the countries they hire for. Older servers send none. */
  hiringCountries?: string | null;
  /** "LinkedIn post": how they heard about us. Null when they weren't asked. */
  heardFrom?: string | null;
  at: string | null;
}

export interface OnboardingIndustry {
  key: string;
  label: string;
  people: number;
}

export interface OnboardingAnswers {
  industries: OnboardingIndustry[];
  answers: OnboardingAnswer[];
  total: number;
  page: number;
  pageSize: number;
  /** Where people heard about us, all of them. Older servers send none. */
  heardFrom?: OnboardingIndustry[];
}

export const adminOnboardingApi = {
  list: async (industry: string | null, page: number): Promise<OnboardingAnswers> => {
    const q = new URLSearchParams({ page: String(page) });
    if (industry) q.set("industry", industry);
    const res = await apiClient(`/api/admin/onboarding-answers?${q}`, { method: "GET" });
    if (!res.ok) throw new Error("What recruiters told us couldn't be loaded.");
    return res.json();
  },
};
