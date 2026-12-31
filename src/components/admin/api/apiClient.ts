import { forgetToken, getToken } from "@/lib/auth";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "https://finitezenapiai.tech";

export const apiClient = async (endpoint: string, options: RequestInit = {}) => {
  const token = getToken();
  
  const baseHeaders: Record<string, string> = {
    "Content-Type": "application/json",
    ...(token && { Authorization: `Bearer ${token}` }),
  };

  const finalHeaders: Record<string, string> = {
    ...baseHeaders,
    ...(options.headers as Record<string, string>),
  };

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers: finalHeaders,
  });

  // Signed out or the token expired: back to the sign-in page. Not for the
  // sign-in call itself - a wrong password is a 401 too, and its message has
  // to reach the form - nor for signing out, which leaves the page anyway.
  if (response.status === 401 && !endpoint.startsWith("/api/auth/admin/")) {
    forgetToken(token);
    if (window.location.pathname !== "/login") window.location.href = "/login?ended=1";
    throw new Error("Your admin session has ended. Please sign in again.");
  }
  
  return response;
};
