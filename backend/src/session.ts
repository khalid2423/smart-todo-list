import "dotenv/config";
import { createHash, randomBytes } from "node:crypto";
import jwt from "jsonwebtoken";

export const refreshLifetimeMs = 7 * 24 * 60 * 60 * 1000;
export const refreshCookieName = "refresh_token";

export const refreshCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/auth",
};

export function signAccessToken(userId: string): string {
  const secret = process.env.JWT_SECRET;

  if (!secret) {
    throw new Error("JWT_SECRET is missing");
  }

  return jwt.sign({}, secret, {
    algorithm: "HS256",
    subject: userId,
    issuer: "smart-todo",
    audience: "smart-todo-api",
    expiresIn: "15m",
  });
}

export function hashRefreshToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function generateRefreshToken(): string {
  return randomBytes(32).toString("base64url");
}

export function verifyAccessToken(token: string): string {
  const secret = process.env.JWT_SECRET;

  if (!secret) {
    throw new Error("JWT_SECRET is missing");
  }

  const claims = jwt.verify(token, secret, {
    algorithms: ["HS256"],
    issuer: "smart-todo",
    audience: "smart-todo-api",
  });

  if (
    typeof claims === "string" ||
    typeof claims.sub !== "string" ||
    typeof claims.exp !== "number"
  ) {
    throw new Error("Invalid access token claims");
  }

  return claims.sub;
}
