const express = require('express');
const requireAuth = require('../middleware/requireAuth');
const {
  getNotifications,
  readNotification,
  readAllNotifications,
} = require('../controllers/reminderController');

const router = express.Router();

router.use(requireAuth);
router.get('/', getNotifications);
router.patch('/read-all', readAllNotifications);
router.patch('/:id/read', readNotification);

module.exports = router;
