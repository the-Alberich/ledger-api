import pino from 'pino';
import { config } from './config.js';

/**
 * Application-wide pino logger. Outputs structured JSON to stdout.
 *
 * For human-readable output during local development, pipe through pino-pretty:
 *   npm run dev:pretty
 */
const logger = pino({ level: config.logLevel });

export default logger;
