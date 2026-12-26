const { checkConnection } = require('../config/db');

function getHealth(req, res) {
  res.status(200).json({
    status: 'ok',
    service: 'sweety-api',
  });
}

async function getDatabaseHealth(req, res) {
  try {
    await checkConnection();
    return res.status(200).json({
      status: 'ok',
      database: 'connected',
    });
  } catch (error) {
    return res.status(503).json({
      status: 'error',
      database: 'unavailable',
    });
  }
}

module.exports = {
  getHealth,
  getDatabaseHealth,
};
