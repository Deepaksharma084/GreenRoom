import dns from "dns";
import { Pool } from "pg";
import dotenv from "dotenv";

dotenv.config();

// Prefer IPv4 on hosts without outbound IPv6 routing (e.g. Render -> cloud Postgres)
if (typeof dns.setDefaultResultOrder === "function") {
    dns.setDefaultResultOrder("ipv4first");
}

const isProduction = process.env.NODE_ENV === "production";

const buildDatabaseUrlConfig = (rawUrl) => {
    try {
        const parsed = new URL(rawUrl);
        const sslMode = parsed.searchParams.get("sslmode");
        if (sslMode === "disable") {
            return { connectionString: rawUrl, ssl: false };
        }
        // Remove sslmode so pg-connection-string does not overwrite rejectUnauthorized: false
        parsed.searchParams.delete("sslmode");
        return {
            connectionString: parsed.toString(),
            ssl: { rejectUnauthorized: false }
        };
    } catch {
        return {
            connectionString: rawUrl,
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