const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const env = require('./config/env');
const healthRoutes = require('./routes/healthRoutes');
const createAuthRouter = require('./routes/authRoutes');
const createReadingRouter = require('./routes/readingRoutes');
const createReportRouter = require('./routes/reportRoutes');
const reminderRoutes = require('./routes/reminderRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const createDoctorRouter = require('./routes/doctorRoutes');
const notFound = require('./middleware/notFound');
const errorHandler = require('./middleware/errorHandler');

function createApp(options = {}) {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.clientUrl,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '10kb' }));

  app.use('/api/health', healthRoutes);
  app.use('/api/auth', createAuthRouter(options));
  app.use('/api/readings', createReadingRouter({ now: options.now, timezone: options.timezone }));
  app.use('/api/reports', createReportRouter({ now: options.now, timezone: options.timezone }));
  app.use('/api/reminders', reminderRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/doctor', createDoctorRouter({ now: options.now, timezone: options.timezone }));

  app.use(notFound);
  app.use(errorHandler);

  return app;
}

const app = createApp();

module.exports = app;
module.exports.createApp = createApp;
