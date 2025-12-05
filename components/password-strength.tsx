interface PasswordStrengthProps {
  password: string
}

function calculateStrength(password: string): number {
  if (!password) return 0

  let strength = 0

  // Length check
  if (password.length >= 8) strength++
  if (password.length >= 12) strength++

  // Character variety checks
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) strength++
  if (/\d/.test(password)) strength++
  if (/[^a-zA-Z0-9]/.test(password)) strength++

  // Cap at 4
  return Math.min(strength, 4)
}

export function PasswordStrength({ password }: PasswordStrengthProps) {
  if (!password) return null

  const strength = calculateStrength(password)

  const colors = {
    1: "bg-red-500",
    2: "bg-orange-500",
    3: "bg-yellow-500",
    4: "bg-green-500",
  }

  const labels = {
    1: "Muy débil - Agrega más caracteres y variedad",
    2: "Débil - Agrega números o símbolos",
    3: "Aceptable - Considera agregar más caracteres",
    4: "Fuerte",
  }

  return (
    <div className="mt-2 space-y-2">
      <div className="flex gap-1">
        {[1, 2, 3, 4].map((level) => (
          <div
            key={level}
            className={`h-1 flex-1 rounded transition-colors ${
              level <= strength ? colors[strength as keyof typeof colors] : "bg-muted"
            }`}
          />
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        {labels[strength as keyof typeof labels]}
      </p>
    </div>
  )
}
