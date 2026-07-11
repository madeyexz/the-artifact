"use node";

import { v } from "convex/values";
import { internalAction } from "./_generated/server";

export const sendMagicLinkEmail = internalAction({
  args: {
    to: v.string(),
    verificationUrl: v.string(),
  },
  handler: async (_ctx, args) => {
    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) {
      console.warn("[Email] RESEND_API_KEY not set — skipping email send");
      return;
    }
    const from = process.env.RESEND_FROM_EMAIL;
    if (!from) {
      console.warn("[Email] RESEND_FROM_EMAIL not set — skipping email send");
      return;
    }

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [args.to],
        subject: "Your sign-in link for The Artifact",
        html: `
          <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 480px; margin: 0 auto; padding: 40px 20px;">
            <h2 style="color: #111; margin-bottom: 16px;">Sign in to The Artifact</h2>
            <p style="color: #555; line-height: 1.6;">Click the button below to sign in. This link expires in 15 minutes.</p>
            <a href="${args.verificationUrl}" style="display: inline-block; background: #2563eb; color: #fff; padding: 12px 24px; border-radius: 6px; text-decoration: none; font-weight: 500; margin: 24px 0;">Sign in</a>
            <p style="color: #999; font-size: 13px; margin-top: 24px;">If you didn't request this, you can safely ignore this email.</p>
            <hr style="border: none; border-top: 1px solid #eee; margin: 24px 0;" />
            <p style="color: #bbb; font-size: 12px;">The Artifact — One-request static hosting for agents</p>
          </div>
        `,
      }),
    });

    if (!res.ok) {
      const body = await res.text();
      console.error(`[Email] Resend API error: ${res.status} ${body}`);
    }
  },
});
