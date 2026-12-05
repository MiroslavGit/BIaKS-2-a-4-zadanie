import { createApp } from './app.js';
import { openDatabase } from './modules/sql-injection/database.js';
import { openInferenceDatabase } from './modules/inference-attack/database.js';

const sqlInjectionDb = openDatabase();
let inferenceDb;
let app;
try {
  inferenceDb = openInferenceDatabase();
  app = createApp({ sqlInjectionDb, inferenceDb });
} catch (error) {
  closeDatabases();
  throw error;
}
const server = app.listen(3000, '127.0.0.1', () => {
  console.log('Bezpečnostné laboratórium BIaKS → http://localhost:3000');
  console.log('Server počúva iba na 127.0.0.1. Zámerne zraniteľné školské prostredie.');
});

server.on('error', (error) => {
  console.error(error.code === 'EADDRINUSE' ? 'Port 3000 je obsadený. Ukončite druhý server a skúste to znova.' : error);
  closeDatabases();
  process.exitCode = 1;
});

function closeDatabases() {
  if (inferenceDb?.open) inferenceDb.close();
  if (sqlInjectionDb.open) sqlInjectionDb.close();
}

function shutdown() {
  server.close(closeDatabases);
  server.closeIdleConnections();
}
process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
