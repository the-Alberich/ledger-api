import app from './app.js';
import { config, configSummary } from './config.js';
import { initStore } from './storage/index.js';

void (async () => {
  await initStore();

  // eslint-disable-next-line no-console
  console.log(`Config: ${configSummary}`);

  app.listen(config.port, () => {
    // eslint-disable-next-line no-console
    console.log(`Ledger API running on http://localhost:${config.port}`);
  });
})();
