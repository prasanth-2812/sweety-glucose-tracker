const {
  validateRegisterInput,
  validateLoginInput,
} = require('../validators/authValidator');
const {
  createHttpError,
  registerUser,
  loginUser,
  getCurrentUser,
} = require('../services/authService');

function getFirstErrorMessage(errors) {
  return Object.values(errors)[0];
}

async function register(req, res) {
  res.set('Cache-Control', 'no-store');

  const { data, errors, isValid } = validateRegisterInput(req.body);
  if (!isValid) {
    throw createHttpError(400, getFirstErrorMessage(errors), errors);
  }

  const user = await registerUser(data);

  return res.status(201).json({
    message: 'Account created successfully.',
    user,
  });
}

async function login(req, res) {
  res.set('Cache-Control', 'no-store');

  const { data, errors, isValid } = validateLoginInput(req.body);
  if (!isValid) {
    throw createHttpError(400, getFirstErrorMessage(errors), errors);
  }

  const { token, user } = await loginUser(data);

  return res.status(200).json({
    message: 'Login successful.',
    token,
    user,
  });
}

async function me(req, res) {
  res.set('Cache-Control', 'no-store');

  const user = await getCurrentUser(req.user.id);

  return res.status(200).json({
    user,
  });
}

module.exports = {
  register,
  login,
  me,
};
