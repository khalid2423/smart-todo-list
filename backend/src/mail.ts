import "dotenv/config";
import nodemailer from "nodemailer";

const production = process.env.NODE_ENV === "production";
const resendApiKey = process.env.RESEND_API_KEY;
const from = process.env.MAIL_FROM;

if (production && (!resendApiKey || !from)) {
  throw new Error("RESEND_API_KEY and MAIL_FROM are required in production");
}

const mailpit = nodemailer.createTransport({
  host: process.env.SMTP_HOST ?? "127.0.0.1",
  port: Number(process.env.SMTP_PORT ?? 1025),
  secure: false,
});

export async function sendVerificationEmail(email: string, code: string) {
  const message = {
    from: from ?? "Smart To-Do <no-reply@smart-todo.test>",
    to: email,
    subject: "Your Smart To-Do verification code",
    text: `Your verification code is ${code}. It expires in 5 minutes.`,
  };

  if (!production) {
    await mailpit.sendMail(message);
    return;
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${resendApiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(message),
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) {
    throw new Error(`Resend returned HTTP ${response.status}`);
  }
}
