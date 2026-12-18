# Balance Records

A simple React (Vite) app to keep records of people's balances and attach files.

## Features
- Add a person: name, account number, starting balance, date
- Received: adds to total balance and remaining balance
- Paid out: subtracts from remaining balance
- Records table, transaction history, combined totals
- Attach files to a person (stored in the browser's IndexedDB until deleted)
- Records are saved in localStorage

## Run it
1. Install Node.js 18 or newer: https://nodejs.org
2. In this folder run:

       npm install
       npm run dev

3. Open the address shown in the terminal (usually http://localhost:5173)

## Build for hosting
    npm run build
Upload the `dist` folder to any static host (Netlify, Vercel, GitHub Pages, etc).

## Note
Data lives in the browser you use. It is not shared between devices, and
clearing site data erases it. A backend and database would be needed for that.
