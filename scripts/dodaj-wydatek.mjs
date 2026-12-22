// Użycie: OPIS="Pierniczki" KWOTA=208 DATA=18.12.2026 node scripts/dodaj-wydatek.mjs
import { readFile, writeFile } from 'node:fs/promises';
import { PLN } from '../js/utils.js';
import { createExpense, insertExpense } from './zbiorki.mjs';
import { run, report, setCommitMessage, EXPENSES } from './cli.mjs';

const { OPIS, KWOTA, DATA, PARAGON } = process.env;

await run(async () => {
    const expense = createExpense({ date: DATA, what: OPIS, amount: KWOTA, receipt: PARAGON });
    await writeFile(EXPENSES, insertExpense(await readFile(EXPENSES, 'utf8'), expense));

    await report([
        `### ✅ Dodano wydatek: ${expense.what}`,
        `- Kwota: **${PLN(expense.amount)}**`,
        `- Data: **${expense.date}**`,
        expense.receipt
            ? `- Paragon: ${expense.receipt}`
            : '- Bez paragonu (jeśli chcesz go podpiąć, dodaj plik do `receipts/` osobnym commitem i wpisz jego ścieżkę ręcznie w `expenses.json`).',
    ].join('\n'));
    await setCommitMessage(`Wydatek: ${expense.what} – ${PLN(expense.amount)}`);
}, { showCollections: false });
