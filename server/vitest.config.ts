import { defineConfig } from 'vitest/config';
export default defineConfig({ test: { environment: 'node', env: { SNAGLY_DB: ':memory:' } } });
