import 'dotenv/config';
import app from './app.js';
import { pool } from './db/database.js';

const port = Number(process.env.PORT ?? 3000);

async function startServer(): Promise<void> {
  await pool.query('SELECT 1');
  app.listen(port, () => {
    console.log(`Server running on http://localhost:${port}`);
  });
}

startServer().catch((error: unknown) => {
  console.error('Failed to start server:', error);
  process.exit(1);
});