/**
 * Self-service signup is off unless explicitly enabled. Reads a NEXT_PUBLIC_
 * variable so the same check works in the login UI and in the server action —
 * hiding the form is not the only thing standing between a stranger and an
 * account.
 *
 * This lives outside the "use server" module because every export of a server
 * actions file has to be an async function.
 */
export function signupsEnabled() {
  return process.env.NEXT_PUBLIC_ALLOW_SIGNUP === "true";
}
