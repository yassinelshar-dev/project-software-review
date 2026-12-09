/**
 * ACC-01 password rules, the same as the backend (auth/password.rules.ts), so
 * the user sees the problem before submitting. The backend still decides.
 */
export const PASSWORD_HINT = "At least 8 characters, including at least one letter and one digit.";

export function passwordProblem(pw: string): string | undefined {
  if (pw.length < 8) return "Password must be at least 8 characters long";
  if (pw.length > 72) return "Password must be at most 72 characters long";
  if (!/[A-Za-z]/.test(pw)) return "Password must contain at least one letter";
  if (!/\d/.test(pw)) return "Password must contain at least one digit";
  return undefined;
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}
