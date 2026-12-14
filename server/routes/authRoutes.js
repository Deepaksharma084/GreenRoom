import express from "express";
import passport from "passport";
import verifyJWT from "../middleware/verifyJWT.js";
import { createRateLimiter } from "../middleware/rateLimiter.js";

import {
    guestLogin,
    googleCallback,
    logout,
    getCurrentUser
} from "../controllers/authController.js";

const router = express.Router();

const authLimiter = createRateLimiter({
    windowMs: 60000,
    max: 15,
    message: "Too many login attempts. Please wait a moment."
});

router.post("/guest", authLimiter, guestLogin);

router.get(
    "/google",
    passport.authenticate("google", {
        scope: ["profile", "email"]
    })
);

router.get(
    "/google/callback",
    passport.authenticate("google", {
        session: false
    }),
    googleCallback
);

router.post("/logout", verifyJWT, logout);

router.get("/me", verifyJWT, getCurrentUser);

export default router;