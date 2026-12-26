# Stack

Avy's net worth tracker, part of **The Hideaway** (inside The Avenue).
Live: https://apsframes12.github.io/stack/ · Sample data: https://apsframes12.github.io/stack/?demo

- **Net worth** with growth over time, one balance per account: Fidelity, Chase, Venmo, Cash App, cash on hand, and Bell.
- **Invest:** Fidelity ETFs and index funds (value, gain, share of the account) and swing trades (open, closed, realized gain, win rate, average hold).
- **Bell** is Alpaca paper money, so it's shown but not counted in net worth unless turned on.
- **Activity** timeline, this month's money in and out, where-it-sits donut.
- **Tell Stack** box and **Jarvis**: "I just got $100 cash", "Chase is 842", "moved 50 from cash to Chase".

## Where the data lives
Only on the device, in the shared Hideaway store (IndexedDB `hideaway`, collections `stack.*`), behind the
same device passcode as The Avenue. Optional backup and sync to Avy's own Google Drive (hidden app folder),
plus a backup file. No server, no database, nothing in this repo. Alpaca and Finnhub keys stay on the
device (store meta) and are never synced or backed up.

Stack only tracks. It never signs in to a bank or brokerage, stores no passwords, and cannot move money or place trades.
Alpaca calls are read-only GETs to the paper API.

## Getting data in
- Type balances, or use the Tell Stack box.
- CSV imports, read in the browser: Fidelity positions + activity, Chase checking/savings and card, Venmo statement, Cash App activity, or any spreadsheet.
- Live prices: Alpaca market data with Bell's paper key, or a free Finnhub key. Otherwise prices come from the last import.

## Jarvis / other apps
Put a record in `hideaway.actions` with `target: 'stack'`, `status: 'pending'`, `type`, `payload`. Stack applies it next time it's open
(or right away if it's open) and writes back `status` and `result.say`. Verbs are listed in `js/actions.js`:
`stack.add_cash`, `stack.add_money`, `stack.spend`, `stack.set_balance`, `stack.move`, `stack.log_trade`, `stack.summary`.

## Files
`index.html`, `css/stack.css`, `js/` (app, model = money math, store, actions, say = sentence parser, importers, charts, demo),
`kit/` (shared Hideaway kit, copied from the Docket thread), `sw.js` (offline shell), `icons/`.
