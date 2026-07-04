# Ledger — household budget & bills

A small, private budget tracker for your household accounts and recurring bills.
Everything runs in your browser and your data never leaves your device.

**Live app:** https://kanibusrex.github.io/Ledger/

## What it does

- **Accounts** — checking, savings, cash, investments, credit cards, and loans,
  with a running **net position** (assets minus what you owe) and a balance
  sparkline per account.
- **Bills** — track recurring bills (monthly, weekly, biweekly, quarterly,
  yearly, or one-time) with categories, due dates, autopay flags, and a pay-from
  account. "Mark paid" logs the payment, adjusts the linked account, and rolls
  the due date forward.
- **Due-date alerts** — color-coded "due soon / overdue" badges, plus optional
  browser/OS notifications when you install it.
- **Private & offline** — a installable PWA; all data is stored locally in your
  browser. Export/import a JSON backup anytime from Settings.

## Install

Open the live app and choose **Install** / **Add to Home Screen** from your
browser to run it like a native app (this also enables notifications).

## Privacy

There is no server and no account. Your accounts, bills, and settings live only
in your browser's local storage. The optional bank-balance sync (via a local
[SimpleFIN](https://www.simplefin.org/) helper) only appears when the app is run
locally over `http://localhost` — it is intentionally hidden on this hosted site,
since a hosted page can't reach a local backend.
