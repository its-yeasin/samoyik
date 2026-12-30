import nodemailer, { type Transporter } from 'nodemailer';

let _transporter: Transporter | null = null;

function getTransporter(): Transporter {
  if (!_transporter) {
    const host = process.env.SMTP_HOST?.trim();
    const port = Number(process.env.SMTP_PORT ?? '587');
    const secureEnv = process.env.SMTP_SECURE?.trim().toLowerCase();
    const secure = secureEnv === 'true' || secureEnv === '1' || port === 465;
    const user = process.env.SMTP_USER?.trim();
    const pass = process.env.SMTP_PASS;

    if (!host) {
      throw new Error('Missing SMTP_HOST environment variable.');
    }

    _transporter = nodemailer.createTransport({
      host,
      port: Number.isFinite(port) ? port : 587,
      secure,
      auth: user && pass ? { user, pass } : undefined,
    });
  }
  return _transporter;
}

export async function sendAdminOtpEmail(
  toEmail: string,
  code: string,
  expiresMinutes = 10,
): Promise<void> {
  const from =
    process.env.SMTP_FROM?.trim() ||
    process.env.SMTP_USER?.trim() ||
    'no-reply@samoyik.local';

  const spacedCode = `${code.slice(0, 3)} ${code.slice(3)}`;
  const subject = `Your Samoyik Admin Code: ${code}`;

  const text = [
    'Samoyik — Admin Console Verification',
    '',
    `Your one-time login code is: ${code}`,
    '',
    `This code expires in ${expiresMinutes} minutes and can only be used once.`,
    'If you did not request this code, you can safely ignore this email.',
  ].join('\n');

  const html = `
<!DOCTYPE html>
<html lang="en">
  <body style="margin:0;padding:24px;background:#F5F2EB;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#141413;">
    <div style="max-width:460px;margin:0 auto;background:#FDFBF7;border:2px solid #1E1D1B;box-shadow:4px 4px 0 #141413;padding:28px;">
      <div style="display:inline-block;padding:4px 10px;border:1px solid #1E1D1B;background:#EFECE4;font-family:monospace;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;">
        SAMOYIK · ADMIN OTP
      </div>
      <h1 style="margin:18px 0 8px;font-size:22px;line-height:1.25;">Admin sign-in code</h1>
      <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#5C5953;">
        Use the one-time code below to unlock the Samoyik admin console. It expires in <strong>${expiresMinutes} minutes</strong>.
      </p>
      <div style="background:#141413;color:#FDFBF7;padding:18px 20px;text-align:center;font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:32px;font-weight:700;letter-spacing:0.24em;border:2px solid #141413;">
        ${spacedCode}
      </div>
      <p style="margin:20px 0 0;font-size:12px;line-height:1.5;color:#78746C;">
        Requested for <strong>${toEmail}</strong>. If you did not request this code, no action is needed.
      </p>
    </div>
  </body>
</html>`.trim();

  await getTransporter().sendMail({
    from,
    to: toEmail,
    subject,
    text,
    html,
  });
}
