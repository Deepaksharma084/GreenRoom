import express from 'express';
import cors from 'cors';
import path from "path";
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import cookieParser from "cookie-parser";
import http from "http";
import { Server } from "socket.io";

dotenv.config();

import { initializeSocket } from "../socket/socketServer.js";
import pool from "../db.js";
import passport from "../config/passport.js";
import authRoutes from "../routes/authRoutes.js";
import meetingRoutes from "../routes/meetingRoutes.js";
import { createRateLimiter } from "../middleware/rateLimiter.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set("trust proxy", 1);

const normalizeOrigin = (url) => (url ? url.trim().replace(/\/+$/, "") : "");

const extraOrigins = (process.env.ALLOWED_ORIGINS || "")
    .split(",")
    .map(normalizeOrigin)
    .filter(Boolean);

const allowedOrigins = Array.from(
    new Set([
        'http://localhost:5173',
        normalizeOrigin(process.env.CLIENT_URL),
        normalizeOrigin(process.env.RENDER_EXTERNAL_URL),
        ...extraOrigins
    ].filter(Boolean))
);

const corsDelegate = (req, callback) => {
    const origin = normalizeOrigin(req.header("Origin"));
    const corsConfig = {
        origin: true,
        credentials: true,
        methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'Authorization', 'Cache-Control', 'Pragma', 'Expires']
    };

    if (!origin) {
        return callback(null, corsConfig);
    }

    const host = req.header("x-forwarded-host") || req.header("host");
    const protocol = (req.header("x-forwarded-proto") || req.protocol || "https").split(",")[0].trim();
    const sameOrigin = host ? normalizeOrigin(`${protocol}://${host}`) : "";

    if (origin === sameOrigin || allowedOrigins.includes(origin)) {
        return callback(null, corsConfig);
    }

    return callback(new Error('The CORS policy for this site does not allow access from the specified Origin.'), { origin: false });
};

app.use(cors(corsDelegate));
app.use(cookieParser());
app.use(express.json());
app.use(passport.initialize());

// Phase 27: Rate limiting against DDoS and brute-force
const apiLimiter = createRateLimiter({
    windowMs: 60000,
    max: 120,
    message: "Too many requests. Please slow down."
});
app.use(apiLimiter);

app.get('/health', (req, res) => {
    res.status(200).send('Server is alive and running!');
});

app.use("/auth", authRoutes);
app.use("/meeting", meetingRoutes);

// Serve React production build
const clientDistPath = path.resolve(__dirname, "../../client/dist");

app.use(express.static(clientDistPath));

// React Router fallback (never intercept missing static asset files)
app.use((req, res, next) => {
    if (
        req.method !== "GET" ||
        req.path.startsWith("/auth") ||
        req.path.startsWith("/meeting") ||
        req.path.startsWith("/socket.io") ||
        req.path.startsWith("/assets")
    ) {
        return next();
    }

    res.sendFile(
        path.join(clientDistPath, "index.html"),
        (err) => {
            if (err) next(err);
        }
    );
});

// Http server and socket.io setup
const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: (origin, callback) => {
            const normalized = normalizeOrigin(origin);
            if (!normalized || allowedOrigins.includes(normalized)) {
                return callback(null, true);
            }
            return callback(new Error('Not allowed by CORS'));
        },
        credentials: true
    }
});

// Initialize socket.io
initializeSocket(io);
app.set("io", io);

const PORT = process.env.PORT || 5000;

server.listen(PORT, "0.0.0.0", async () => {
    console.log(`Server is running on port ${PORT}`);
    try {
        await pool.query("SELECT 1");
        console.log("PostgreSQL connection verified");
    } catch (err) {
        console.error("PostgreSQL connection check failed:", err);
    }
});
