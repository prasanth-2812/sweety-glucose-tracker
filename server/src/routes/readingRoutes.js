const express = require('express');
const requireAuth = require('../middleware/requireAuth');
const createReadingController = require('../controllers/readingController');

function createReadingRouter(options = {}) {
  const router = express.Router();
  const controller = createReadingController(options);

  router.use(requireAuth);

  router.post('/', controller.create);
  router.get('/', controller.list);
  router.get('/:id', controller.getById);
  router.put('/:id', controller.update);
  router.delete('/:id', controller.remove);

  return router;
}

module.exports = createReadingRouter;
