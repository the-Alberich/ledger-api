import 'dotenv/config';

export type IdValidation = 'uuid' | 'any';

interface AppConfig {
  port: string | number;
  idValidation: IdValidation;
  logLevel: string;
}

function source(envKey: string): string {
  return process.env[envKey] !== undefined ? 'env' : 'default';
}

const idValidation: IdValidation =
  process.env.ID_VALIDATION === 'any' ? 'any' : 'uuid';

const port: string | number = process.env.PORT ?? 5000;

const logLevel = process.env.LOG_LEVEL ?? 'info';

export const config: AppConfig = { port, idValidation, logLevel };

/**
 * Human-readable summary of effective configuration values and their sources.
 * Logged at startup by index.ts. Add sensitive keys here with masked values if needed.
 */
export const configSummary = [
  `PORT=${String(port)} (${source('PORT')})`,
  `ID_VALIDATION=${idValidation} (${source('ID_VALIDATION')})`,
  `LOG_LEVEL=${logLevel} (${source('LOG_LEVEL')})`,
].join(', ');
