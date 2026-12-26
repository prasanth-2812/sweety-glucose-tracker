const { createHttpError } = require('../services/authService');
const {
  validateReadingInput,
  validateReadingListQuery,
  validateReadingId,
} = require('../validators/readingValidator');
const {
  createReading,
  listReadings,
  getReadingById,
  updateReading,
  deleteReading,
} = require('../services/readingService');

function createReadingController(options = {}) {
  const validationOptions = {
    now: options.now,
    timezone: options.timezone,
  };

  async function create(req, res) {
    res.set('Cache-Control', 'no-store');

    const validation = validateReadingInput(req.body, validationOptions);
    if (!validation.isValid) {
      throw createHttpError(400, validation.message, validation.errors);
    }

    const reading = await createReading(req.user.id, validation.data);

    return res.status(201).json({
      message: 'Reading added successfully.',
      reading,
    });
  }

  async function list(req, res) {
    res.set('Cache-Control', 'no-store');

    const validation = validateReadingListQuery(req.query);
    if (!validation.isValid) {
      throw createHttpError(400, validation.message, validation.errors);
    }

    const result = await listReadings(req.user.id, validation.filters);

    return res.status(200).json(result);
  }

  async function getById(req, res) {
    res.set('Cache-Control', 'no-store');

    const idValidation = validateReadingId(req.params.id);
    if (!idValidation.isValid) {
      throw createHttpError(400, idValidation.message);
    }

    const reading = await getReadingById(req.user.id, req.params.id);

    return res.status(200).json({ reading });
  }

  async function update(req, res) {
    res.set('Cache-Control', 'no-store');

    const idValidation = validateReadingId(req.params.id);
    if (!idValidation.isValid) {
      throw createHttpError(400, idValidation.message);
    }

    const validation = validateReadingInput(req.body, validationOptions);
    if (!validation.isValid) {
      throw createHttpError(400, validation.message, validation.errors);
    }

    const reading = await updateReading(req.user.id, req.params.id, validation.data);

    return res.status(200).json({
      message: 'Reading updated successfully.',
      reading,
    });
  }

  async function remove(req, res) {
    res.set('Cache-Control', 'no-store');

    const idValidation = validateReadingId(req.params.id);
    if (!idValidation.isValid) {
      throw createHttpError(400, idValidation.message);
    }

    await deleteReading(req.user.id, req.params.id);

    return res.status(200).json({
      message: 'Reading deleted successfully.',
    });
  }

  return {
    create,
    list,
    getById,
    update,
    remove,
  };
}

module.exports = createReadingController;
