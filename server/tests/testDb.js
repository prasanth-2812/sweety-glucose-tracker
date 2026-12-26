const EXPECTED_TEST_DB_NAME = 'sweety_test';

function assertSafeTestDatabaseUrl(testUrl, devUrl) {
  if (!testUrl) {
    throw new Error(
      'TEST_DATABASE_URL is required to run database integration tests.'
    );
  }

  let parsed;
  try {
    parsed = new URL(testUrl);
  } catch {
    throw new Error('TEST_DATABASE_URL is not a valid PostgreSQL connection URL.');
  }

  const dbName = parsed.pathname.replace(/^\//, '');
  if (dbName !== EXPECTED_TEST_DB_NAME) {
    throw new Error(
      `Refusing to run database tests against "${dbName || '(empty)'}". Expected "${EXPECTED_TEST_DB_NAME}".`
    );
  }

  if (devUrl && testUrl === devUrl) {
    throw new Error('TEST_DATABASE_URL must not match DATABASE_URL.');
  }
}

module.exports = {
  EXPECTED_TEST_DB_NAME,
  assertSafeTestDatabaseUrl,
};
