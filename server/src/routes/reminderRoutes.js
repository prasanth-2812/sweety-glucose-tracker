const express = require('express');
const requireAuth = require('../middleware/requireAuth');
const { getPreferences, savePreferences } = require('../controllers/reminderController');

const router = express.Router();

router.use(requireAuth);
router.get('/preferences', getPreferences);
router.put('/preferences', savePreferences);

module.exports = router;
