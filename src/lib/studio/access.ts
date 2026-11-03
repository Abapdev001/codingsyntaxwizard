export const TRIAL_DAYS = 14;
export const LIFETIME_EMAILS = ["jamaladeoye075@gmail.com", "jamiu2009@gmail.com"] as const;
export function studioAccess(
  email: string | null,
  confirmed: boolean,
  status: string | null,
  expires: string | null,
  now = Date.now(),
) {
  const lifetime = confirmed && LIFETIME_EMAILS.some((value) => value === email?.toLowerCase());
  if (lifetime || status === "active" || status === "lifetime")
    return { allowed: true, lifetime, daysLeft: null };
  const left = expires ? Date.parse(expires) - now : 0;
  return {
    allowed: Number.isFinite(left) && left > 0,
    lifetime: false,
    daysLeft: Math.max(0, Math.ceil(left / 86400000)),
  };
}
