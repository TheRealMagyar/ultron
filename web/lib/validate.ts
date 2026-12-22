/** The cleaned name, or null if it cannot be used. */
export function cleanUsername(value: string): string | null {
  const name = value.normalize('NFC').trim();
  return /^[\p{L}\p{N}][\p{L}\p{N}._-]{2,31}$/u.test(name) ? name : null;
}

/** The error text, or null if the password is fine. */
export function passwordProblem(password: string, username = ''): string | null {
  if (password.length < 10) return 'The password must be at least 10 characters.';
  if (password.length > 200) return 'The password can be at most 200 characters.';
  if (username && password.toLowerCase().includes(username.toLowerCase())) return 'The password must not contain the username.';
  if (new Set(password).size < 5) return 'This password is too easy to guess.';
  return null;
}

/** The cleaned address, or null if it is invalid. */
export function cleanEmail(value: string): string | null {
  const email = value.trim();
  return email.length <= 254 && /^[^\s@<>,;:"()\\]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(email) ? email : null;
}
