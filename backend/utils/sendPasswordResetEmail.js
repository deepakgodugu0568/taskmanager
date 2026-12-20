async function sendPasswordResetEmail({ recipient, resetUrl }) {
  const { RESEND_API_KEY: apiKey, RESEND_FROM_EMAIL: from } = process.env;
  if (!apiKey || !from) {
    throw new Error("RESEND_API_KEY and RESEND_FROM_EMAIL must be configured.");
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [recipient],
      subject: "Reset your TaskFlow password",
      text: `Use this link to reset your TaskFlow password: ${resetUrl}\n\nThis link expires in 30 minutes. If you did not request a reset, you can ignore this email.`,
      html: `<p>We received a request to reset your TaskFlow password.</p><p><a href="${resetUrl}">Reset your password</a></p><p>This link expires in 30 minutes. If you did not request a reset, you can ignore this email.</p>`,
    }),
    signal: AbortSignal.timeout(10000),
  });

  if (!response.ok) {
    throw new Error(`Resend rejected the password reset email (HTTP ${response.status}).`);
  }
}

module.exports = { sendPasswordResetEmail };
