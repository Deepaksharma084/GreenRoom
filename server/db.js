import { Pool } from "pg";
import dotenv from "dotenv";

dotenv.config();

const isProduction = process.env.NODE_ENV === "production";

const poolConfig = process.env.DATABASE_URL
    ? {
          connectionString: process.env.DATABASE_URL,
          ssl: { rejectUnauthorized: false }
      }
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