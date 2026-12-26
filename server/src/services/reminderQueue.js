const { Queue } = require('bullmq');
const Redis = require('ioredis');
const env = require('../config/env');

let queueInstance = null;
let queueConnection = null;

function buildReminderJobId(userId, date, slot) {
  // BullMQ forbids colons inside custom job IDs.
  return `reminder__${userId}__${date}__${slot}`;
}

function createBullConnection(url = env.redisUrl) {
  const connection = new Redis(url, {
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
  });
  connection.on('error', () => {
    // Handled gracefully at the caller/worker layer without dumping credentials.
  });
  return connection;
}

function getReminderQueue() {
  if (!env.redisEnabled) {
    return null;
  }

  if (!queueInstance) {
    queueConnection = createBullConnection(env.redisUrl);
    queueInstance = new Queue(env.reminderQueueName, {
      connection: queueConnection,
      defaultJobOptions: {
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 5000,
        },
        removeOnComplete: 500,
        removeOnFail: 200,
      },
    });
  }

  return queueInstance;
}

async function enqueueReminderJob({ userId, date, slot }, targetQueue) {
  const queue = targetQueue || getReminderQueue();
  if (!queue) {
    return { queued: false, reason: 'redis_disabled' };
  }

  const jobId = buildReminderJobId(userId, date, slot);
  await queue.add('send-reminder', { userId, date, slot }, { jobId });
  return { queued: true, jobId };
}

async function closeReminderQueue() {
  if (queueInstance) {
    await queueInstance.close();
    queueInstance = null;
  }
  if (queueConnection) {
    try {
      await queueConnection.quit();
    } catch {
      queueConnection.disconnect();
    }
    queueConnection = null;
  }
}

module.exports = {
  buildReminderJobId,
  createBullConnection,
  getReminderQueue,
  enqueueReminderJob,
  closeReminderQueue,
};
