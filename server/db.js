import dns from "dns";
import { Pool } from "pg";
import dotenv from "dotenv";

dotenv.config();

// Prefer IPv4 on hosts without outbound IPv6 routing (e.g. Render -> cloud Postgres)
if (typeof dns.setDefaultResultOrder === "function") {
    dns.setDefaultResultOrder("ipv4first");
}

const isProduction = process.env.NODE_ENV === "production";

const safeDecode = (value) => {
    try {
        return decodeURIComponent(value);
    } catch {
        return value;
    }
};

const buildDatabaseUrlConfig = (rawUrl) => {
    const cleaned = rawUrl.trim().replace(/^['"]|['"]$/g, "");
    const schemeMatch = cleaned.match(/^(postgres(?:ql)?):\/\/(.+)$/i);

    if (!schemeMatch) {
        return {
            connectionString: cleaned,
            ssl: { rejectUnauthorized: false }
        };
    }

    const rest = schemeMatch[2];
    const atIndex = rest.lastIndexOf("@");

    // Parse auth and host separately so unencoded special chars in password (e.g. @, #, /) don't throw ERR_INVALID_URL
    if (atIndex !== -1) {
        const authPart = rest.slice(0, atIndex);
        const hostAndPath = rest.slice(atIndex + 1);
        const colonIndex = authPart.indexOf(":");

        const user = colonIndex !== -1 ? safeDecode(authPart.slice(0, colonIndex)) : safeDecode(authPart);
        const password = colonIndex !== -1 ? safeDecode(authPart.slice(colonIndex + 1)) : "";

        try {
            const hostUrl = new URL(`postgres://${hostAndPath}`);
            const sslMode = hostUrl.searchParams.get("sslmode");
            const database = safeDecode(hostUrl.pathname.replace(/^\/+/, "")) || "postgres";

            return {
                user,
                password,
                host: hostUrl.hostname,
                port: Number(hostUrl.port) || 5432,
                database,
                ssl: sslMode === "disable" ? false : { rejectUnauthorized: false }
            };
        } catch (err) {
            console.error("Invalid DATABASE_URL host/path format:", err.message);
        }
    }

    try {
        const parsed = new URL(cleaned);
        const sslMode = parsed.searchParams.get("sslmode");
        if (sslMode === "disable") {
            return { connectionString: cleaned, ssl: false };
        }
        parsed.searchParams.delete("sslmode");
        return {
            connectionString: parsed.toString(),
            ssl: { rejectUnauthorized: false }
        };
    } catch {
        return {
            connectionString: cleaned,
            ssl: { rejectUnauthorized: false }
        };
    }
};

const poolConfig = process.env.DATABASE_URL
    ? buildDatabaseUrlConfig(process.env.DATABASE_URL)
    : {
          user: process.env.DB_USER || "postgres",
          password: process.env.DB_PASSWORD || "root",
          host: process.env.DB_HOST || "localhost",
          port: Number(process.env.DB_PORT) || 5432,
          database: process.env.DB_NAME || "greenroom",
          ...(isProduction ? { ssl: { rejectUnauthorized: false } } : {})
      };

const pool = new Pool(poolConfig);

export default pool;