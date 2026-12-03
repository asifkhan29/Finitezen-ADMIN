// The key apiClient, Login and Protected use. It was "finitezen_token", so
// signing out cleared nothing and the old token stayed signed in.
const TOKEN_KEY = "token";
export const getToken = () => (typeof window !== "undefined" ? localStorage.getItem(TOKEN_KEY) : null);
export const setToken = (t: string) => localStorage.setItem(TOKEN_KEY, t);
export const clearToken = () => localStorage.removeItem(TOKEN_KEY);
