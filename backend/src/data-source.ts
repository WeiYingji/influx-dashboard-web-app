import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { SnakeNamingStrategy } from 'typeorm-naming-strategies';

const {
  DB_HOST = 'localhost',
  DB_PORT = '3306',
  DB_USER = 'root',
  DB_PASSWORD = 'rootpassword',
  DB_NAME = 'appdb',
  NODE_ENV = 'development',
} = process.env;

export const AppDataSource = new DataSource({
  type: 'mysql',
  host: DB_HOST,
  port: Number(DB_PORT),
  username: DB_USER,
  password: DB_PASSWORD,
  database: DB_NAME,
  // IMPORTANT: use migrations in real envs; keep sync off
  // FIXME: synchronize is true for dev convenience; turn off in production
  synchronize: true,
  logging: NODE_ENV !== 'production',
  entities: [__dirname + '/entities/**/*.{ts,js}'],
  migrations: [__dirname + '/migrations/**/*.{ts,js}'],
  migrationsTableName: 'typeorm_migrations',
  namingStrategy: new SnakeNamingStrategy(),
  extra: {
    // recommended defaults
    charset: 'utf8mb4_unicode_ci',
  },
});
