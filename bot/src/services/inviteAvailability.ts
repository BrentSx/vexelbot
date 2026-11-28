/**
 * Vexel's REST API has no invite endpoints (no GET/POST/DELETE .../invites,
 * no vanity URL route) and its gateway doesn't send INVITE_CREATE or
 * INVITE_DELETE. Real attribution (who invited whom, invite codes/uses) is
 * therefore impossible today — this isn't a bug, it's a platform gap.
 * Keep this one string centralized so every stub command says the same
 * thing, and so there's exactly one place to update once Vexel adds it.
 */
export const INVITE_TRACKING_UNAVAILABLE =
  "Invite tracking isn't available yet — Vexel doesn't expose invite data (no invite endpoints or create/delete events). " +
  "Bonus invites (`/invite-add`, `/invite-remove`, `/invite-reset`) still work since those don't need it.";
