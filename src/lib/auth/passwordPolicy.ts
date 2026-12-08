/**
 * Password complexity policy, shared by the sign-up / reset / change-password forms and the
 * API routes behind them. The routes are the real enforcement (mobile clients call them
 * directly); the forms check the same rules so users see the error before submitting.
 */
export const PASSWORD_MIN_LENGTH = 8;

const REQUIRED_CHARACTER_CLASSES = [
  /\p{Lu}/u, // uppercase letter
  /\p{Ll}/u, // lowercase letter
  /\p{N}/u, // number
  /[^\p{L}\p{N}\s]/u, // special character: anything but a letter, number or whitespace
];

export function isStrongPassword(password: string): boolean {
  return (
    password.length >= PASSWORD_MIN_LENGTH && REQUIRED_CHARACTER_CLASSES.every((pattern) => pattern.test(password))
  );
}

export const PASSWORD_POLICY_MESSAGE =
  'Password must be at least 8 characters and include an uppercase letter, a lowercase letter, a number and a special character';
