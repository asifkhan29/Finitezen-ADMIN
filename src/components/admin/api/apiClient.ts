const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "https://finitezenapi.tech";

export const apiClient = async (endpoint: string, options: RequestInit = {}) => {
  const token = localStorage.getItem("token");
  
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
  // sign-in call itself - a wrong password is a 401 too, and its message
  // ("Invalid administrative credentials") has to reach the form.
  if (response.status === 401 && !endpoint.startsWith("/api/auth/admin/login")) {
    localStorage.removeItem("token");
    if (window.location.pathname !== "/login") window.location.href = "/login";
    throw new Error("Your admin session has ended. Please sign in again.");
  }
  
  return response;
};