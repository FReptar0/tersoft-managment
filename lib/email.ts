import { Resend } from "resend"

const resend = new Resend(process.env.RESEND_API_KEY)

export async function sendAccessGrantedEmail(
  to: string,
  name: string,
  temporaryPassword: string
) {
  try {
    await resend.emails.send({
      from: process.env.EMAIL_FROM || "noreply@tersoft.com",
      to,
      subject: "Portal Access Granted - Tersoft Management",
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h1 style="color: #333;">Welcome to the Client Portal</h1>
          <p>Hi ${name},</p>
          <p>You have been granted access to the Tersoft Management client portal.</p>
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
