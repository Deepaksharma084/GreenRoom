const ICE_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

let cachedIceServers = null;
let cacheExpiresAt = 0;

export const clearIceServersCache = () => {
    cachedIceServers = null;
    cacheExpiresAt = 0;
};

export const getIceServers = async ({ forceRefresh = false } = {}) => {
    if (!forceRefresh && cachedIceServers && Date.now() < cacheExpiresAt) {
        return cachedIceServers;
    }

    try {
        const response = await fetch("/meeting/ice-servers", {
            credentials: "include"
        });

        if (response.ok) {
            const data = await response.json();
            if (Array.isArray(data.iceServers) && data.iceServers.length > 0) {
                cachedIceServers = data.iceServers;
                cacheExpiresAt = Date.now() + ICE_CACHE_TTL_MS;
                return cachedIceServers;
            }
        }
    } catch (err) {
        console.warn("Could not retrieve server ICE configuration, using default STUN:", err.message);
    }

    // Default public STUN fallback
    return [
        { urls: "stun:stun.l.google.com:19302" },
        { urls: "stun:stun1.l.google.com:19302" }
    ];
};
