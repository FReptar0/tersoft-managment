import { Resend } from "resend"

// Initialize Resend with API key from environment
const resend = new Resend(process.env.RESEND_API_KEY)

type SendWelcomeEmailParams = {
  to: string
  name: string
  email: string
  temporaryPassword: string
  role: string
}

/**
 * Sends a welcome email to a newly created user with their temporary login credentials.
 * User will be required to change their password on first login.
 */
export async function sendWelcomeEmail({
  to,
  name,
  email,
  temporaryPassword,
  role,
}: SendWelcomeEmailParams) {
  try {
    const roleNames = {
      ADMIN: "Administrador",
      SUPERVISOR: "Supervisor",
      CONSULTANT: "Consultor",
    }

    const roleName = roleNames[role as keyof typeof roleNames] || role

    await resend.emails.send({
      from: "Tersoft Management <noreply@tersoft.mx>",
      to,
      subject: "Bienvenido a Tersoft Management - Tus credenciales de acceso",
      html: `
        <!DOCTYPE html>
        <html>
          <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Bienvenido a Tersoft Management</title>
          </head>
          <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
            <div style="background-color: #f4f4f4; padding: 20px; border-radius: 10px;">
              <h1 style="color: #428BCA; margin-bottom: 20px;">¡Bienvenido a Tersoft Management!</h1>

              <p>Hola <strong>${name}</strong>,</p>

              <p>Se ha creado una cuenta para ti en Tersoft Management con el rol de <strong>${roleName}</strong>.</p>

              <div style="background-color: #fff; padding: 20px; border-radius: 5px; margin: 20px 0;">
                <h2 style="color: #428BCA; margin-top: 0;">Tus credenciales de acceso:</h2>
                <p style="margin: 10px 0;">
                  <strong>Email:</strong> ${email}
                </p>
                <p style="margin: 10px 0;">
                  <strong>Contraseña temporal:</strong> <code style="background-color: #f4f4f4; padding: 5px 10px; border-radius: 3px; font-size: 16px;">${temporaryPassword}</code>
                </p>
              </div>

              <div style="background-color: #fff3cd; border-left: 4px solid #ffc107; padding: 15px; margin: 20px 0;">
                <p style="margin: 0;"><strong>⚠️ Importante:</strong></p>
                <p style="margin: 10px 0 0 0;">Por razones de seguridad, deberás cambiar esta contraseña temporal en tu primer inicio de sesión.</p>
              </div>

              <p style="margin-top: 30px;">
                <a href="${process.env.AUTH_URL || process.env.NEXTAUTH_URL || "http://localhost:3000"}/login"
                   style="background-color: #428BCA; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; display: inline-block; font-weight: bold;">
                  Iniciar Sesión
                </a>
              </p>

              <hr style="border: none; border-top: 1px solid #ddd; margin: 30px 0;">

              <p style="color: #666; font-size: 12px; margin: 0;">
                Si no solicitaste esta cuenta, por favor contacta al administrador del sistema.
              </p>

              <p style="color: #666; font-size: 12px; margin: 10px 0 0 0;">
                © ${new Date().getFullYear()} Tersoft Management. Todos los derechos reservados.
              </p>
            </div>
          </body>
        </html>
      `,
    })

    return { success: true }
  } catch (error) {
    console.error("Error sending welcome email:", error)
    return { success: false, error }
  }
}

/**
 * Sends a password reset email to a user with their new temporary password.
 * User will be required to change their password on next login.
 */
export async function sendPasswordResetEmail({
  to,
  name,
  temporaryPassword,
  role,
}: {
  to: string
  name: string
  temporaryPassword: string
  role: string
}) {
  try {
    const roleNames = {
      ADMIN: "Administrador",
      SUPERVISOR: "Supervisor",
      CONSULTANT: "Consultor",
    }

    const roleName = roleNames[role as keyof typeof roleNames] || role

    await resend.emails.send({
      from: "Tersoft Management <noreply@tersoft.mx>",
      to,
      subject: "Tu contraseña ha sido restablecida - Tersoft Management",
      html: `
        <!DOCTYPE html>
        <html>
          <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Contraseña Restablecida</title>
          </head>
          <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
            <div style="background-color: #f4f4f4; padding: 20px; border-radius: 10px;">
              <h1 style="color: #428BCA; margin-bottom: 20px;">Contraseña Restablecida</h1>

              <p>Hola <strong>${name}</strong>,</p>

              <p>Tu contraseña de Tersoft Management ha sido restablecida por un administrador.</p>

              <div style="background-color: #fff; padding: 20px; border-radius: 5px; margin: 20px 0;">
                <h2 style="color: #428BCA; margin-top: 0;">Tu nueva contraseña temporal:</h2>
                <p style="margin: 10px 0;">
                  <strong>Contraseña:</strong> <code style="background-color: #f4f4f4; padding: 5px 10px; border-radius: 3px; font-size: 16px;">${temporaryPassword}</code>
                </p>
              </div>

              <div style="background-color: #fff3cd; border-left: 4px solid #ffc107; padding: 15px; margin: 20px 0;">
                <p style="margin: 0;"><strong>⚠️ Importante:</strong></p>
                <p style="margin: 10px 0 0 0;">Por razones de seguridad, deberás cambiar esta contraseña temporal en tu próximo inicio de sesión.</p>
              </div>

              <p style="margin-top: 30px;">
                <a href="${process.env.AUTH_URL || process.env.NEXTAUTH_URL || "http://localhost:3000"}/login"
                   style="background-color: #428BCA; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; display: inline-block; font-weight: bold;">
                  Iniciar Sesión
                </a>
              </p>

              <hr style="border: none; border-top: 1px solid #ddd; margin: 30px 0;">

              <p style="color: #666; font-size: 12px; margin: 0;">
                Si no solicitaste este cambio de contraseña, por favor contacta al administrador del sistema inmediatamente.
              </p>

              <p style="color: #666; font-size: 12px; margin: 10px 0 0 0;">
                © ${new Date().getFullYear()} Tersoft Management. Todos los derechos reservados.
              </p>
            </div>
          </body>
        </html>
      `,
    })

    return { success: true }
  } catch (error) {
    console.error("Error sending password reset email:", error)
    return { success: false, error }
  }
}

/**
 * Generates a random temporary password for new users.
 * Password will be 12 characters long with mix of uppercase, lowercase, numbers, and symbols.
 */
export function generateTemporaryPassword(): string {
  const uppercase = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
  const lowercase = "abcdefghijklmnopqrstuvwxyz"
  const numbers = "0123456789"
  const symbols = "!@#$%&*"

  const allChars = uppercase + lowercase + numbers + symbols

  let password = ""

  // Ensure at least one of each type
  password += uppercase[Math.floor(Math.random() * uppercase.length)]
  password += lowercase[Math.floor(Math.random() * lowercase.length)]
  password += numbers[Math.floor(Math.random() * numbers.length)]
  password += symbols[Math.floor(Math.random() * symbols.length)]

  // Fill the rest randomly
  for (let i = 4; i < 12; i++) {
    password += allChars[Math.floor(Math.random() * allChars.length)]
  }

  // Shuffle the password
  return password.split("").sort(() => Math.random() - 0.5).join("")
}
