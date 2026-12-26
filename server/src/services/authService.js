const crypto = require('crypto');
const bcrypt = require('bcrypt');
const db = require('../config/db');
const { signAccessToken } = require('../utils/jwt');
const { PASSWORD_MAX_BYTES } = require('../validators/authValidator');

const BCRYPT_SALT_ROUNDS = 12;
const INVALID_CREDENTIALS_MESSAGE = 'Invalid email or password.';

let dummyHashPromise = null;

function getDummyHash() {
  if (!dummyHashPromise) {
    // Generated lazily once per process to equalize timing when a login email does not exist.
    dummyHashPromise = bcrypt.hash(crypto.randomBytes(32).toString('hex'), BCRYPT_SALT_ROUNDS);
  }
  return dummyHashPromise;
}

function createHttpError(statusCode, message, details) {
  const error = new Error(message);
  error.statusCode = statusCode;
  if (details) {
    error.details = details;
  }
  return error;
}

async function registerUser({ name, email, password }) {
  const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);

  try {
    // Public registration always creates patient accounts.
    const result = await db.query(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ($1, $2, $3, 'patient')
       RETURNING id, name, email, role`,
      [name, email, passwordHash]
    );

    const user = result.rows[0];
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    };
  } catch (error) {
    if (error.code === '23505' && error.constraint === 'uq_users_email') {
      throw createHttpError(409, 'An account with this email already exists.');
    }
    throw error;
  }
}

async function loginUser({ email, password }) {
  const result = await db.query(
    `SELECT id, name, email, role, password_hash
     FROM users
     WHERE email = $1`,
    [email]
  );

  const user = result.rows[0];
  const passwordWithinByteLimit = Buffer.byteLength(password, 'utf8') <= PASSWORD_MAX_BYTES;

  if (!user) {
    await bcrypt.compare(password, await getDummyHash());
    throw createHttpError(401, INVALID_CREDENTIALS_MESSAGE);
  }

  const passwordMatches = await bcrypt.compare(password, user.password_hash);
  if (!passwordWithinByteLimit || !passwordMatches) {
    throw createHttpError(401, INVALID_CREDENTIALS_MESSAGE);
  }

  const token = signAccessToken(user.id);

  return {
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    },
  };
}

async function getCurrentUser(userId) {
  const result = await db.query(
    `SELECT id, name, email, role, created_at
     FROM users
     WHERE id = $1`,
    [userId]
  );

  const user = result.rows[0];
  if (!user) {
    throw createHttpError(401, 'Authentication required. Please log in.');
  }

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.created_at instanceof Date ? user.created_at.toISOString() : user.created_at,
  };
}

module.exports = {
  BCRYPT_SALT_ROUNDS,
  createHttpError,
  registerUser,
  loginUser,
  getCurrentUser,
};
