import { defineConfig } from 'vitest/config';
import { config } from 'dotenv';
config({ path: '../../.env' });
process.env.NODE_ENV = 'test';
process.env.SESSION_SECRET = 'test-only-secret-with-at-least-32-characters';
export default defineConfig({
  test: { testTimeout: 30000, hookTimeout: 60000, fileParallelism: false },
});
