const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_PASSWORD_BYTES = 72;

export function validateEmail(value) {
  const email = value.trim();
  if (!email) return 'Enter your email address.';
  if (email.length > 254 || !EMAIL_PATTERN.test(email)) return 'Enter a valid email address.';
  return '';
}

export function validateLogin({ email, password }) {
  const errors = {};
  const emailError = validateEmail(email);
  if (emailError) errors.email = emailError;
  if (!password) errors.password = 'Enter your password.';
  else if (new TextEncoder().encode(password).length > MAX_PASSWORD_BYTES) {
    errors.password = 'Password must be no more than 72 UTF-8 bytes.';
  }
  return errors;
}

export function validateRegistration({ name, email, password }) {
  const errors = {};
  const trimmedName = name.trim();
  const emailError = validateEmail(email);

  if (!trimmedName) errors.name = 'Enter your name.';
  else if (trimmedName.length > 120) errors.name = 'Name must be 120 characters or fewer.';
  if (emailError) errors.email = emailError;
  if (password.length < 8) errors.password = 'Password must be at least 8 characters.';
  else if (new TextEncoder().encode(password).length > MAX_PASSWORD_BYTES) {
    errors.password = 'Password must be no more than 72 UTF-8 bytes.';
  }
  return errors;
}
