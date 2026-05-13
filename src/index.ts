import app from './app.js';

const PORT = process.env.PORT ?? 5000;

app.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`Ledger API running on http://localhost:${PORT}`);
});
