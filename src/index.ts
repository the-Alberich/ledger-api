import app from './app.js';
import { config, configSummary } from './config.js';
import logger from './logger.js';

logger.info(`Config: ${configSummary}`);

app.listen(config.port, () => {
  logger.info(`Ledger API running on http://localhost:${config.port}`);
});
