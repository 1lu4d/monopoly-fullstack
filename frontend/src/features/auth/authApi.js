import { http } from "../../lib/http.js";

export const loginAsGuest = () => http("/auth/guest", { method: "POST" });
export const login = (body) => http("/auth/login", { method: "POST", body });
export const register = (body) =>
  http("/auth/register", { method: "POST", body });
