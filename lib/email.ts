import { Resend } from "resend"

// TODO: Update email addresses to @nexwork.app when ready to rebrand for external use
const resend = new Resend(process.env.RESEND_API_KEY)

export async function sendAccessGrantedEmail(
  to: string,
  name: string,
  temporaryPassword: string,
  isReset = false
) {
  try {
    const subject = isReset
      ? "Portal Access Restored - Nexwork"
      : "Portal Access Granted - Nexwork"

    const title = isReset
      ? "Your Portal Access Has Been Restored"
      : "Welcome to the Client Portal"

    const message = isReset
      ? "Your access to the Nexwork client portal has been restored."
      : "You have been granted access to the Nexwork client portal."

    await resend.emails.send({
      from: process.env.EMAIL_FROM || "noreply@tersoft.com",
      to,
      subject,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h1 style="color: #333;">${title}</h1>
          <p>Hi ${name},</p>
          <p>${message}</p>
          <p>Your temporary password is: <strong style="font-size: 18px; color: #0066cc;">${temporaryPassword}</strong></p>
          <p style="color: #d9534f;"><strong>Important:</strong> Please log in and change your password immediately for security.</p>
          <p><a href="${process.env.NEXT_PUBLIC_URL}/login" style="display: inline-block; padding: 10px 20px; background-color: #0066cc; color: white; text-decoration: none; border-radius: 5px;">Login to Portal</a></p>
          <hr style="margin: 20px 0; border: none; border-top: 1px solid #eee;">
          <p style="color: #666; font-size: 12px;">If you did not expect this email, please contact your account administrator.</p>
        </div>
      `,
    })
  } catch (error) {
    console.error("Failed to send access granted email:", error)
    // Don't throw - allow the operation to continue even if email fails
  }
}

export async function sendPasswordResetEmail(
  to: string,
  name: string,
  temporaryPassword: string
) {
  try {
    await resend.emails.send({
      from: process.env.EMAIL_FROM || "noreply@tersoft.com",
      to,
      subject: "Password Reset - Nexwork",
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h1 style="color: #333;">Password Reset</h1>
          <p>Hi ${name},</p>
          <p>Your password has been reset as requested.</p>
          <p>Your temporary password is: <strong style="font-size: 18px; color: #0066cc;">${temporaryPassword}</strong></p>
          <p style="color: #d9534f;"><strong>Important:</strong> Please log in and change your password immediately for security.</p>
          <p><a href="${process.env.NEXT_PUBLIC_URL}/login" style="display: inline-block; padding: 10px 20px; background-color: #0066cc; color: white; text-decoration: none; border-radius: 5px;">Login to Portal</a></p>
          <hr style="margin: 20px 0; border: none; border-top: 1px solid #eee;">
          <p style="color: #666; font-size: 12px;">If you did not request this password reset, please contact your account administrator immediately.</p>
        </div>
      `,
    })
  } catch (error) {
    console.error("Failed to send password reset email:", error)
    // Don't throw - allow the operation to continue even if email fails
  }
}
