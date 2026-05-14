import 'dotenv/config';

export type IdValidation = 'uuid' | 'any';

interface AppConfig {
  port: string | number;
  idValidation: IdValidation;
  databaseUrl?: string;
}

function source(envKey: string): string {
  return process.env[envKey] !== undefined ? 'env' : 'default';
}

const idValidation: IdValidation =
  process.env.ID_VALIDATION === 'any' ? 'any' : 'uuid';

const port: string | number = process.env.PORT ?? 5000;

const databaseUrl = process.env.DATABASE_URL;

export const config: AppConfig = {
  port,
  idValidation,
  ...(databaseUrl && { databaseUrl }),
};

/**
 * Human-readable summary of effective configuration values and their sources.
 * Logged at startup by index.ts. Sensitive values are masked.
 */
export const configSummary = [
  `PORT=${String(port)} (${source('PORT')})`,
  `ID_VALIDATION=${idValidation} (${source('ID_VALIDATION')})`,
  `DATABASE_URL=${databaseUrl ? '[set]' : '(unset)'} (${source('DATABASE_URL')})`,
].join(', ');
