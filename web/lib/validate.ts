/** A megtisztított név, vagy null, ha nem használható. */
export function cleanUsername(value: string): string | null {
  const name = value.normalize('NFC').trim();
  return /^[\p{L}\p{N}][\p{L}\p{N}._-]{2,31}$/u.test(name) ? name : null;
}

/** A hiba szövege, vagy null, ha a jelszó megfelel. */
export function passwordProblem(password: string, username = ''): string | null {
  if (password.length < 10) return 'A jelszó legalább 10 karakter legyen.';
  if (password.length > 200) return 'A jelszó legfeljebb 200 karakter lehet.';
  if (username && password.toLowerCase().includes(username.toLowerCase())) return 'A jelszóban ne legyen benne a felhasználónév.';
  if (new Set(password).size < 5) return 'Ez a jelszó túl könnyen kitalálható.';
  return null;
}

/** A megtisztított cím, vagy null, ha hibás. */
export function cleanEmail(value: string): string | null {
  const email = value.trim();
  return email.length <= 254 && /^[^\s@<>,;:"()\\]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(email) ? email : null;
}
