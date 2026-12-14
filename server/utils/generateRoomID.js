import crypto from "crypto";
import pool from "../db.js";

export function createRoomCode(length = 6) {
    const characters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let roomId = "";

    for (let i = 0; i < length; i++) {
        roomId += characters[crypto.randomInt(characters.length)];
    }

    return roomId;
}

export async function generateRoomID(dbClient = pool, maxAttempts = 10) {
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
        const candidate = createRoomCode();
        const existing = await dbClient.query(
            "SELECT 1 FROM meetings WHERE room_id = $1 LIMIT 1",
            [candidate]
        );

        if (existing.rows.length === 0) {
            return candidate;
        }
    }

    throw new Error("Failed to generate a unique room ID");
}