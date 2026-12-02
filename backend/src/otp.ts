import "dotenv/config";
import { createHmac, randomInt } from "node:crypto";

export function generateOtp(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, "0");
}

export function hashOtp(email: string, code: string): string {
  const secret = process.env.OTP_SECRET;

  if (!secret) {
    throw new Error("OTP_SECRET is missing");
  }

  return createHmac("sha256", secret)
    .update(JSON.stringify([email, code]))
    .digest("hex");
}
