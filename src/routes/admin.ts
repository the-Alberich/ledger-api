import { Router } from 'express';
import { NotFoundError } from '../errors.js';
import { serializeAccount, serializeTransaction } from '../serializers.js';
import { accounts, transactions } from '../storage/memory.js';

const router = Router();

const LINE_WIDTH = 70;
const SEP = '═'.repeat(LINE_WIDTH);

function section(title: string): string {
  const prefix = `── ${title} `;
  return prefix + '─'.repeat(Math.max(0, LINE_WIDTH - prefix.length));
}

function dollars(amount: number): string {
  return `$${amount.toFixed(2)}`;
}

router.get('/dump', (req, res, next) => {
  if (process.env.NODE_ENV === 'production') {
    return next(new NotFoundError('Not found'));
  }

  const allAccounts = Array.from(accounts.values());
  const allTransactions = Array.from(transactions.values());
  const serializedAccounts = allAccounts.map(serializeAccount);
  const serializedTransactions = allTransactions.map(serializeTransaction);

  if (req.query.format === 'json') {
    const data = {
      summary: {
        timestamp: new Date().toISOString(),
        accounts: allAccounts.length,
        transactions: allTransactions.length,
      },
      accounts: serializedAccounts,
      transactions: serializedTransactions,
    };
    return res.type('application/json').send(JSON.stringify(data, null, 2));
  }

  // ── Human-readable text ───────────────────────────────────────────────────

  // Build a name lookup for annotating transaction entries.
  const accountNames = new Map(allAccounts.map((a) => [a.id, a.name]));

  const lines: string[] = [];

  lines.push(SEP);
  lines.push(`  Ledger Admin Dump  ·  ${new Date().toISOString()}`);
  lines.push(SEP);
  lines.push('');

  // Accounts
  lines.push(section(`Accounts (${allAccounts.length})`));
  lines.push('');

  if (serializedAccounts.length === 0) {
    lines.push('  (none)');
  } else {
    const nameWidth = Math.max(...serializedAccounts.map((a) => a.name?.length ?? 0), 4);
    for (const a of serializedAccounts) {
      const name = (a.name ?? '').padEnd(nameWidth);
      const dir = a.direction.padEnd(6);
      const bal = dollars(a.balance).padStart(12);
      lines.push(`  ${name}  ${dir}  ${bal}  ${a.id}`);
    }
  }

  lines.push('');

  // Transactions
  lines.push(section(`Transactions (${allTransactions.length})`));

  if (serializedTransactions.length === 0) {
    lines.push('');
    lines.push('  (none)');
  } else {
    for (const tx of serializedTransactions) {
      lines.push('');
      const header = tx.name ? `${tx.name}  [${tx.id}]` : tx.id;
      lines.push(`  ${header}`);
      for (const e of tx.entries) {
        const dir = e.direction.padEnd(6);
        const amt = dollars(e.amount).padStart(10);
        const acctName = accountNames.get(e.account_id);
        const suffix = acctName ? `  (${acctName})` : '';
        lines.push(`    ${dir}  ${amt}  ${e.account_id}${suffix}`);
      }
    }
  }

  lines.push('');
  lines.push(section('Summary'));
  lines.push('');
  lines.push(`  Accounts:     ${allAccounts.length}`);
  lines.push(`  Transactions: ${allTransactions.length}`);
  lines.push('');

  return res.type('text/plain').send(lines.join('\n'));
});

export default router;
