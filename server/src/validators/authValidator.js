const { normalizeEmail } = require('../utils/readingConstants');

const NAME_MIN_LENGTH = 2;
const NAME_MAX_LENGTH = 100;
const EMAIL_MAX_LENGTH = 255;
const PASSWORD_MIN_LENGTH = 8;
// bcrypt ignores bytes beyond 72 UTF-8 bytes.
const PASSWORD_MAX_BYTES = 72;

const EMAIL_FORMAT_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function validateRegisterInput(body) {
  const input = isPlainObject(body) ? body : {};
  const errors = {};

  if (Object.prototype.hasOwnProperty.call(input, 'role')) {
    errors.role = 'Role cannot be set during registration.';
  }

  let name = '';
  if (typeof input.name !== 'string') {
    errors.name = 'Please enter your name.';
  } else {
    name = input.name.trim();
    if (name.length === 0) {
      errors.name = 'Please enter your name.';
    } else if (name.length < NAME_MIN_LENGTH) {
      errors.name = `Name must contain at least ${NAME_MIN_LENGTH} characters.`;
    } else if (name.length > NAME_MAX_LENGTH) {
      errors.name = `Name must not exceed ${NAME_MAX_LENGTH} characters.`;
    }
  }

  let email = '';
  if (typeof input.email !== 'string') {
    errors.email = 'Please enter a valid email address.';
  } else {
    email = normalizeEmail(input.email);
    if (
      email.length === 0 ||
      email.length > EMAIL_MAX_LENGTH ||
      !EMAIL_FORMAT_REGEX.test(email)
    ) {
      errors.email = 'Please enter a valid email address.';
    }
  }

  let password = '';
  if (typeof input.password !== 'string' || input.password.length === 0) {
    errors.password = 'Please enter a password.';
  } else {
    password = input.password;
    if (password.length < PASSWORD_MIN_LENGTH) {
      errors.password = `Password must contain at least ${PASSWORD_MIN_LENGTH} characters.`;
    } else if (Buffer.byteLength(password, 'utf8') > PASSWORD_MAX_BYTES) {
      errors.password = `Password must not exceed ${PASSWORD_MAX_BYTES} bytes.`;
    }
  }

  return {
    data: { name, email, password },
    errors,
    isValid: Object.keys(errors).length === 0,
  };
}

function validateLoginInput(body) {
  const input = isPlainObject(body) ? body : {};
  const errors = {};

  let email = '';
  if (typeof input.email !== 'string') {
    errors.email = 'Please enter a valid email address.';
  } else {
    email = normalizeEmail(input.email);
    if (
      email.length === 0 ||
      email.length > EMAIL_MAX_LENGTH ||
      !EMAIL_FORMAT_REGEX.test(email)
    ) {
      errors.email = 'Please enter a valid email address.';
    }
  }

  let password = '';
  if (typeof input.password !== 'string' || input.password.length === 0) {
    errors.password = 'Please enter your password.';
  } else {
    password = input.password;
  }

  return {
    data: { email, password },
    errors,
    isValid: Object.keys(errors).length === 0,
  };
}

module.exports = {
  PASSWORD_MIN_LENGTH,
  PASSWORD_MAX_BYTES,
  validateRegisterInput,
  validateLoginInput,
};
