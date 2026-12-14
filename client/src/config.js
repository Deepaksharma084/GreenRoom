export const API_BASE_URL =
    import.meta.env.VITE_API_BASE_URL ||
    (import.meta.env.PROD ? window.location.origin : `http://${window.location.hostname}:5000`);