const { Worker } = require('bullmq');
const env = require('./config/env');
const { closePool } = require('./config/db');
const {
  createBullConnection,
  enqueueReminderJob,
  closeReminderQueue,
} = require('./services/reminderQueue');
const {
  processReminderJob,
  enqueueDueReminders,
} = require('./services/reminderService');

const SCHEDULER_INTERVAL_MS = 60 * 1000;

let worker = null;
let workerConnection = null;
let schedulerTimer = null;

async function startWorker() {
  if (!env.redisEnabled) {
    console.log('REDIS_ENABLED is false; reminder worker is exiting cleanly.');
    return;
  }

  workerConnection = createBullConnection(env.redisUrl);

  worker = new Worker(
    env.reminderQueueName,
    async (job) => {
      return processReminderJob(job.data);
    },
    {
      connection: workerConnection,
      concurrency: 5,
    }
  );

  worker.on('completed', (job, result) => {
    console.log(`Reminder job ${job.id} completed: ${result?.status || 'ok'}`);
  });

  worker.on('failed', (job, error) => {
    console.error(`Reminder job ${job?.id || 'unknown'} failed:`, error.code || error.message);
  });

  const runSchedule = async () => {
    try {
      await enqueueDueReminders((payload) => enqueueReminderJob(payload));
    } catch (error) {
      console.error('Reminder scheduler tick failed:', error.code || error.message);
    }
  };

  await runSchedule();
  schedulerTimer = setInterval(runSchedule, SCHEDULER_INTERVAL_MS);

  console.log(`Sweety reminder worker listening on queue "${env.reminderQueueName}"`);
}

async function shutdown(signal) {
  console.log(`Worker received ${signal}. Shutting down gracefully...`);
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
  }
  if (worker) {
    await worker.close();
    worker = null;
  }
  if (workerConnection) {
    try {
      await workerConnection.quit();
    } catch {
      workerConnection.disconnect();
    }
    workerConnection = null;
  }
  await closeReminderQueue();
  await closePool();
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

if (require.main === module) {
  startWorker().catch((error) => {
    console.error('Worker startup failed:', error.code || error.message);
    process.exit(1);
  });
}

module.exports = { startWorker };
