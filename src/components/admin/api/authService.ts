import { apiClient } from "./apiClient";

export const adminAuthApi = {
  /**
   * The name and password go in the request BODY (form-encoded, which the
   * backend's @RequestParam reads). They used to go in the address, and
   * addresses are what proxy and server logs keep.
   *
   * Answers { accessToken }, or { codeNeeded: true } when the password was
   * right and the authenticator app's code is still missing.
   */
  login: async (username: string, password: string, code?: string): Promise<{ accessToken?: string; codeNeeded?: boolean }> => {
    const response = await apiClient(`/api/auth/admin/login`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ username, password, ...(code ? { code } : {}) }).toString(),
    });

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      throw new Error(errData.error || errData.message || "Authentication failed.");
    }

    return response.json();
  },

  /**
   * Ends this token on the server too, so a copy of it stops working at once.
   * Best effort: the browser forgets the token either way.
   */
  logout: async () => {
    try {
      await apiClient(`/api/auth/admin/logout`, { method: "POST" });
    } catch {
      // Already signed out, or offline: nothing more to do.
    }
  },
};
