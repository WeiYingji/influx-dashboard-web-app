import 'reflect-metadata';
import { AppDataSource } from '../data-source';

let initialized = false;

export async function initDb() {
  if (!initialized) {
    try {
      await AppDataSource.initialize();
      console.log('[DB] DataSource initialized');
      initialized = true;
    } catch (err) {
      console.error('[DB] Failed to initialize DataSource:', err);
      throw err;
    }
  }
  return AppDataSource;
}

export { AppDataSource };
