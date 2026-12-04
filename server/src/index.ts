import { env } from './config/env.js';
import { initDatabase } from './db/database.js';
import { seedDatabase } from './db/seed.js';
import { createApp } from './app.js';

async function start() {
  const db = initDatabase();
  await seedDatabase(db);

  const app = createApp(db);
  app.listen(env.PORT, () => {
    console.log(`CampusHub Phase 1 API listening on http://localhost:${env.PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
