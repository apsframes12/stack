# Stack

Avy's net worth tracker, part of **The Hideaway** (inside The Avenue).
Live: https://apsframes12.github.io/stack/ · Sample data: https://apsframes12.github.io/stack/?demo

- **Net worth** with growth over time, one balance per account: Fidelity, Chase, Venmo, Cash App, cash on hand, and your real Alpaca account.
- **Invest:** Fidelity ETFs and index funds (value, gain, share of the account) and swing trades (open, closed, realized gain, win rate, average hold).
- **Alpaca** is your real account, read live with a key kept only on your device and counted in net worth. Bell's paper account isn't shown in Stack.
- **Activity** timeline, this month's money in and out, where-it-sits donut.
- **Tell Stack** box: "I just got $100 cash", "Chase is 842", "moved 50 from cash to Chase".

## Where the data lives
Only on the device, in the shared Hideaway store (IndexedDB `hideaway`, collections `stack.*`), behind the
same device passcode as The Avenue. Optional backup and sync to Avy's own Google Drive (hidden app folder),
plus a backup file. No server, no database, nothing in this repo. Alpaca and Finnhub keys stay on the
device (store meta) and are never synced or backed up.

Stack only tracks. It never signs in to a bank or brokerage, stores no passwords, and cannot move money or place trades.
Alpaca calls are read-only GETs to api.alpaca.markets (account, positions, portfolio history, fills). Stack never places, changes or cancels orders.

## Getting data in
- Type balances, or use the Tell Stack box.
- CSV imports, read in the browser: Fidelity positions + activity, Chase checking/savings and card, Venmo statement, Cash App activity, or any spreadsheet.
- Live prices: Alpaca market data with your Alpaca key, or a free Finnhub key. Otherwise prices come from the last import.

## Other Hideaway apps
Put a record in `hideaway.actions` with `target: 'stack'`, `status: 'pending'`, `type`, `payload`. Stack applies it next time it's open
(or right away if it's open) and writes back `status` and `result.say`. Verbs are listed in `js/actions.js`:
`stack.add_cash`, `stack.add_money`, `stack.spend`, `stack.set_balance`, `stack.move`, `stack.log_trade`, `stack.summary`.

## Files
`index.html`, `css/stack.css`, `js/` (app, model = money math, store, actions, say = sentence parser, importers, charts, demo),
`kit/` (shared Hideaway kit, copied from the Docket thread), `sw.js` (offline shell), `icons/`.

## Snap updates from your phone

Stack takes balances handed in by link, reads them once, saves them on the device and cleans the link:

- `?snap=venmo:123.45` or several at once: `?snap=venmo:123.45,cashapp:$1,040.20`
- `?acct=chase&bal=842.10`

Known names: venmo, cashapp, chase, fidelity, cash. Anything else, or a number Stack can't read, is skipped and noted in Updates. A Fidelity snap is the account's total and wins over older imported holdings. Alpaca stays on its live link.

An iPhone Shortcut per app does the reading on the phone (no email, nothing leaves the device but the link to Stack): Open App, Wait, Take Screenshot, Extract Text from Image, Match Text `\$[\d,]+\.\d{2}`, Get Item from List, then Open URLs with `https://apsframes12.github.io/stack/?snap=<name>:<number>`. The screenshot is never saved to Photos.

## Wishlist links

Paste a product link on a wishlist item (or paste the link in Updates) and Stack looks up the product's photo, name and, when the page shows it, the price, through Microlink's free public preview API. Only the product link is sent. The photo is saved as a link on the device; if a site shares nothing or the photo stops loading, the card falls back to a letter tile and you can add your own photo. Tapping the photo opens the product page.

## Reset gains and corrections

- **Reset gains** (under the Home chart, or Accounts → Reset gains) starts the chart and the amount and percent gained over from now. Balances don't change. Each reset is kept in a list, and the last one can be undone.
- **Fixing it, not a gain** on the balance screen changes a balance without counting the change as growth. It's on by default for an account's first balance and for the starting balances screen.
