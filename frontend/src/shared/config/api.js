/**
 * URL base del backend API.
 * En Vite/Docker se configura vía VITE_API_URL; en desarrollo local y tests usa http://localhost:3000.
 */
const envUrl =
  typeof import.meta !== "undefined" && import.meta.env && import.meta.env.VITE_API_URL
    ? String(import.meta.env.VITE_API_URL).replace(/\/+$/, "")
    : "";

export const API_URL = envUrl || "http://localhost:3000";
