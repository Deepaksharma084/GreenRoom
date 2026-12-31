import pool from "../db.js";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import { sanitizeString } from "../utils/validators.js";

export const guestLogin = async (req, res) => {
    const { name } = req.body || {};
    const displayName = sanitizeString(name, 60);

    // Validate the name
    if (!displayName) {
        return res.status(400).json({
            error: "Name is required"
        });
    }

    try {
        const jti = crypto.randomUUID();

        const token = jwt.sign(
            {
                jti,
                type: "guest",
                name: displayName
            },
            process.env.JWT_SECRET,
            {
                expiresIn: "24h"
            }
        );

        // Calculate database expiry
        const decoded = jwt.decode(token);
        const expiresAt = new Date(decoded.exp * 1000);

        const result = await pool.query(
            `
            INSERT INTO guest_sessions
            (display_name, jwt_id, expires_at)
            VALUES ($1, $2, $3)
            RETURNING *
            `,
            [displayName, jti, expiresAt]
        );

        // Send JWT as HttpOnly cookie
        const cookieOptions = {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
            maxAge: 24 * 60 * 60 * 1000, // 24 hours in milliseconds
            path: "/"
        };

        res.cookie("accessToken", token, cookieOptions);

        return res.status(201).json({
            message: "Guest login successful",
            guest: {
                id: result.rows[0].id,
                name: result.rows[0].display_name
            }
        });

    } catch (err) {
        console.error("Guest login error:", err);
        return res.status(500).json({ error: "Internal server error" });
    }
};

export const googleCallback = async (req, res) => {
    try {

        const {
            id: googleId,
            displayName,
            emails,
            photos
        } = req.user;

        const email = emails?.[0]?.value ?? null;
        const avatarUrl = photos?.[0]?.value ?? null;

        const existingUser = await pool.query(
            `
            SELECT *
            FROM users
            WHERE google_id = $1
            `,
            [googleId]
        );

        let user;

        if (existingUser.rows.length === 0) {

            const newUser = await pool.query(
                `
                INSERT INTO users
                (google_id, name, email, avatar_url)
                VALUES ($1, $2, $3, $4)
                RETURNING *
                `,
                [
                    googleId,
                    displayName,
                    email,
                    avatarUrl
                ]
            );

            user = newUser.rows[0];

        } else {

            const updatedUser = await pool.query(
                `
                UPDATE users
                SET
                    name = $1,
                    email = COALESCE($2, email),
                    avatar_url = COALESCE($3, avatar_url)
                WHERE id = $4
                RETURNING *
                `,
                [
                    displayName,
                    email,
                    avatarUrl,
                    existingUser.rows[0].id
                ]
            );

            user = updatedUser.rows[0];

        }

        const token = jwt.sign(
            {
                type: "user",
                userId: user.id,
                name: user.name,
                email: user.email
            },
            process.env.JWT_SECRET,
            {
                expiresIn: "7d"
            }
        );

        const cookieOptions = {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
            maxAge: 7 * 24 * 60 * 60 * 1000,
            path: "/"
        };

        res.cookie("accessToken", token, cookieOptions);

        return res.redirect(process.env.CLIENT_URL);

    } catch (err) {

        console.error(err);

        return res.status(500).json({
            error: "Internal server error"
        });

    }
};

export const logout = async (req, res) => {
    try {
        const cookieOptions = {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
            path: "/"
        };

        res.clearCookie("accessToken", cookieOptions);
        return res.status(200).json({ message: "Logged out successfully" });
    } catch (err) {
        console.error(err);
        return res.status(500).json({ error: "Internal server error" });
    }
};

export const getCurrentUser = async (req, res) => {
    try {

        // Guest user
        if (req.user.type === "guest") {

            const result = await pool.query(
                `
                SELECT
                    id,
                    display_name,
                    created_at
                FROM guest_sessions
                WHERE jwt_id = $1
                `,
                [req.user.jti]
            );

            if (result.rows.length === 0) {
                return res.status(404).json({
                    error: "Guest not found"
                });
            }

            const guest = result.rows[0];

            return res.status(200).json({
                user: {
                    id: guest.id,
                    type: "guest",
                    name: guest.display_name,
                    email: null,
                    avatar_url: null,
                    created_at: guest.created_at
                }
            });
        }

        // Google user
        const result = await pool.query(
            `
            SELECT
                id,
                name,
                email,
                avatar_url,
                created_at
            FROM users
            WHERE id = $1
            `,
            [req.user.userId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                error: "User not found"
            });
        }

        const user = result.rows[0];

        return res.status(200).json({
            user: {
                id: user.id,
                type: "user",
                name: user.name,
                email: user.email,
                avatar_url: user.avatar_url,
                created_at: user.created_at
            }
        });

    } catch (err) {

        console.error(err);

        return res.status(500).json({
            error: "Internal server error"
        });

    }
};