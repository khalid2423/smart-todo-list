import {
  generateRefreshToken,
  hashRefreshToken,
  refreshCookieName,
  refreshCookieOptions,
  refreshLifetimeMs,
  signAccessToken,
} from "./session";
import { Router, json } from "express";
import { rateLimit } from "express-rate-limit";
import { sendVerificationEmail } from "./mail";
import { z } from "zod";
import { prisma } from "./db";
import { generateOtp, hashOtp } from "./otp";

export const authRouter = Router();

const requestLimiter = rateLimit({
  windowMs: 60_000,
  limit: 10,
  message: { error: "Too many requests. Try again shortly." },
});

const requestBody = z.object({
  email: z.string().trim().toLowerCase().max(254).email(),
});

authRouter.post(
  "/request-otp",
  requestLimiter,
  json({ limit: "2kb" }),
  async (req, res) => {
    const input = requestBody.safeParse(req.body);

    if (!input.success) {
      return res.status(400).json({ error: "Enter a valid email address." });
    }

    const { email } = input.data;
    const now = Date.now();
    const lifetime = 5 * 60_000;
    const code = generateOtp();
    const otp = {
      codeHash: hashOtp(email, code),
      expiresAt: new Date(now + lifetime),
      attempts: 0,
    };

    const updated = await prisma.otpCode.updateMany({
      where: {
        email,
        expiresAt: { lte: new Date(now + lifetime - 60_000) },
      },
      data: otp,
    });

    if (updated.count === 0) {
      const created = await prisma.otpCode.createMany({
        data: { email, ...otp },
        skipDuplicates: true,
      });

      if (created.count === 0) {
        return res.status(429).json({ error: "Wait before requesting another code." });
      }
    }

    try {
      await sendVerificationEmail(email, code);
    } catch {
      return res.status(503).json({ error: "Email could not be sent. Try again shortly." });
    }

    return res.status(202).json({ status: "sent" });
  },
);

const verifyBody = requestBody.extend({
  code: z.string().regex(/^\d{6}$/),
});

const verifyLimiter = rateLimit({
  windowMs: 60_000,
  limit: 20,
  message: { error: "Too many attempts. Try again shortly." },
});

authRouter.post(
  "/verify-otp",
  verifyLimiter,
  json({ limit: "2kb" }),
  async (req, res) => {
    const input = verifyBody.safeParse(req.body);

    if (!input.success) {
      return res.status(400).json({ error: "Enter a valid email and six-digit code." });
    }

    const { email, code } = input.data;
    const codeHash = hashOtp(email, code);
    const activeOtp = {
      email,
      expiresAt: { gt: new Date() },
      attempts: { lt: 5 },
    };

    const session = await prisma.$transaction(async (tx) => {
      const used = await tx.otpCode.deleteMany({
        where: { ...activeOtp, codeHash },
      });

      if (used.count === 0) {
        await tx.otpCode.updateMany({
          where: { ...activeOtp, codeHash: { not: codeHash } },
          data: { attempts: { increment: 1 } },
        });
        return null;
      }

      const user = await tx.user.upsert({
        where: { email },
        create: { email },
        update: {},
      });

      const accessToken = signAccessToken(user.id);
      const refreshToken = generateRefreshToken();

      await tx.refreshToken.create({
        data: {
          userId: user.id,
          tokenHash: hashRefreshToken(refreshToken),
          expiresAt: new Date(Date.now() + refreshLifetimeMs),
        },
      });

      return { accessToken, refreshToken };
    });

    if (!session) {
      return res.status(401).json({ error: "Invalid or expired code." });
    }

    res.cookie(refreshCookieName, session.refreshToken, {
      ...refreshCookieOptions,
      maxAge: refreshLifetimeMs,
    });

    return res.json({ status: "verified", accessToken: session.accessToken });
  },
);

import cookieParser from "cookie-parser";

const parseAuthCookies = cookieParser();

authRouter.post("/refresh", parseAuthCookies, async (req, res) => {
  const token = req.cookies[refreshCookieName];

  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(token)) {
    return res.status(401).json({ error: "Invalid or expired session." });
  }

  const session = await prisma.refreshToken.findUnique({
    where: { tokenHash: hashRefreshToken(token) },
    select: { userId: true, revoked: true, expiresAt: true },
  });

  if (!session || session.revoked || session.expiresAt <= new Date()) {
    return res.status(401).json({ error: "Invalid or expired session." });
  }

  res.set("Cache-Control", "no-store");
  return res.json({ accessToken: signAccessToken(session.userId) });
});

authRouter.post("/logout", parseAuthCookies, async (req, res) => {
  const token = req.cookies[refreshCookieName];

  if (typeof token === "string" && /^[A-Za-z0-9_-]{43}$/.test(token)) {
    await prisma.refreshToken.updateMany({
      where: { tokenHash: hashRefreshToken(token), revoked: false },
      data: { revoked: true },
    });
  }

  res.clearCookie(refreshCookieName, refreshCookieOptions);
  return res.status(204).end();
});
