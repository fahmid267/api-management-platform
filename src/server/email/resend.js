import "server-only";
import { Resend } from "resend";
import { getAppUrl, getResendConfig } from "@/server/config/env";

let resendClient = null;

function getClient() {
  const { apiKey } = getResendConfig();
  if (!apiKey) {
    const err = new Error(
      "RESEND_API_KEY is not configured. Add RESEND_API_KEY and EMAIL_FROM to your .env file."
    );
    err.status = 503;
    err.code = "EMAIL_NOT_CONFIGURED";
    throw err;
  }
  if (!resendClient) {
    resendClient = new Resend(apiKey);
  }
  return resendClient;
}

function renderEmailShell({ title, preview, bodyHtml }) {
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>${title}</title></head>
<body style="margin:0;padding:0;background:#09090b;color:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <div style="display:none;max-height:0;overflow:hidden;">${preview}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:40px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="520" cellspacing="0" cellpadding="0" style="max-width:520px;width:100%;background:#111114;border:1px solid #27272a;border-radius:12px;padding:32px;">
          <tr>
            <td>
              <div style="font-size:13px;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;color:#a1a1aa;margin-bottom:16px;">
                Keynest
              </div>
              <h1 style="margin:0 0 12px 0;font-size:20px;font-weight:600;color:#fafafa;">${title}</h1>
              ${bodyHtml}
              <hr style="border:none;border-top:1px solid #27272a;margin:24px 0;" />
              <p style="margin:0;font-size:12px;line-height:1.5;color:#71717a;">
                If you did not initiate this request, secure your account immediately by rotating your password and revoking active sessions.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function createVerificationEmailError() {
  const err = new Error(
    "Your account may have been created, but the verification email could not be sent. Check the Resend API key and verified sender address in deployment settings, then try again."
  );
  err.status = 503;
  err.code = "EMAIL_DELIVERY_FAILED";
  return err;
}

export async function sendVerificationCodeEmail({ to, code }) {
  const client = getClient();
  const { from } = getResendConfig();

  const html = renderEmailShell({
    title: "Verify your email address",
    preview: "Your 6-digit verification code for Keynest",
    bodyHtml: `
      <p style="margin:0 0 20px 0;font-size:14px;line-height:1.6;color:#d4d4d8;">
        Enter the following single-use verification code to verify your email address. This code expires in <strong>10 minutes</strong>.
      </p>
      <div style="background:#18181b;border:1px solid #3f3f46;border-radius:8px;padding:16px 24px;text-align:center;margin:0 0 20px 0;">
        <span style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:28px;font-weight:700;letter-spacing:0.35em;color:#fafafa;">${code}</span>
      </div>
      <p style="margin:0;font-size:13px;line-height:1.5;color:#a1a1aa;">
        Never share this code with anyone. Our team will never ask you for your verification code.
      </p>
    `,
  });

  let result;
  try {
    result = await client.emails.send({
      from,
      to,
      subject: "Verify your email — Keynest",
      html,
      text: `Your Keynest verification code is: ${code}\n\nThis code expires in 10 minutes and can only be used once.`,
    });
  } catch (err) {
    console.error(
      "[email] Verification delivery failed:",
      err?.name || "UNKNOWN",
      err?.statusCode || err?.code || "UNKNOWN"
    );
    throw createVerificationEmailError();
  }

  if (result?.error) {
    console.error(
      "[email] Verification delivery rejected:",
      result.error.name || "UNKNOWN",
      result.error.statusCode || result.error.code || "UNKNOWN"
    );
    throw createVerificationEmailError();
  }
  return result;
}

export async function sendPasswordResetEmail({ to, resetToken }) {
  const client = getClient();
  const { from } = getResendConfig();
  const resetUrl = `${getAppUrl()}/reset-password?token=${encodeURIComponent(resetToken)}`;

  const html = renderEmailShell({
    title: "Reset your password",
    preview: "Single-use password reset link for Keynest",
    bodyHtml: `
      <p style="margin:0 0 20px 0;font-size:14px;line-height:1.6;color:#d4d4d8;">
        We received a request to reset the password for your account. Click the button below to choose a new password. This link expires in <strong>30 minutes</strong> and can only be used once.
      </p>
      <div style="margin:0 0 20px 0;">
        <a href="${resetUrl}" style="display:inline-block;background:#fafafa;color:#09090b;text-decoration:none;font-size:14px;font-weight:600;padding:10px 20px;border-radius:8px;">
          Reset Password
        </a>
      </div>
      <p style="margin:0;font-size:12px;line-height:1.5;color:#a1a1aa;word-break:break-all;">
        Or copy and paste this URL into your browser:<br />
        <span style="color:#d4d4d8;">${resetUrl}</span>
      </p>
    `,
  });

  const result = await client.emails.send({
    from,
    to,
    subject: "Password reset request — Keynest",
    html,
    text: `Reset your Keynest password using this single-use link (expires in 30 minutes):\n\n${resetUrl}`,
  });

  if (result?.error) {
    throw new Error(result.error.message || "Failed to send password reset email.");
  }
  return result;
}

export async function sendSecurityNotificationEmail({ to, eventTitle, eventDetails }) {
  const { apiKey, from } = getResendConfig();
  if (!apiKey) {
    // Non-blocking for security notification emails if email service isn't configured in dev
    return null;
  }

  const client = new Resend(apiKey);
  const html = renderEmailShell({
    title: eventTitle,
    preview: eventTitle,
    bodyHtml: `
      <p style="margin:0 0 16px 0;font-size:14px;line-height:1.6;color:#d4d4d8;">
        ${eventDetails}
      </p>
      <p style="margin:0;font-size:12px;color:#a1a1aa;">
        Timestamp: ${new Date().toISOString()}
      </p>
    `,
  });

  try {
    return await client.emails.send({
      from,
      to,
      subject: `Security alert: ${eventTitle} — Keynest`,
      html,
      text: `${eventTitle}\n\n${eventDetails}\nTimestamp: ${new Date().toISOString()}`,
    });
  } catch (err) {
    console.error("[email] Security notification failed:", err?.message || "UNKNOWN");
    return null;
  }
}
