# Electronics Storefront

Device Catalog is an independent shopping demo. It has no retail or manufacturer affiliation. Explore five fictional phones and laptops and compare up to three at once. You can save favorites on this browser, leave a review with a local account, book a store demo, or reserve items for pickup or delivery. The checkout and visits are simulations. No payments, shipments or external bookings occur.

## Compare phones and prepare a pickup order

**Desktop and mobile browsers**

[Watch the narrated walkthrough (3:51)](docs/walkthrough/guide.mp4) · [Try one easy task](docs/walkthrough/README.md#try-this-first) · [Setup and steps](docs/walkthrough/README.md#what-you-need) · [Transcript](docs/walkthrough/transcript.md) · [Workflows and device checks](docs/WORKFLOWS.md)

Setup starts at **00:13**. Compare phones at **00:34** or follow a pickup at **01:03**. See customer sign-up at **02:36**, recovery at **03:11** and staff setup at **03:26**. The video switches to written steps at **01:48** for guest receipts, returns and accounts.

If the video does not play here, download it and open it locally. You can turn on the English captions or [download them separately](docs/walkthrough/captions.vtt).

## First visit

1. Open the running site in a browser. Pick **Compare** on two phones, choose **Compare 2 / 3** and select the picture of a phone. Pick a store demo time and confirm it. **Orders** lets you change or cancel the visit.
2. Select **Add to cart**, check the count and choose pickup or delivery. Guests can reserve without creating an account. Use **Account** to register with fictional credentials if you want to keep your history or write a review.
3. Use a separate profile for the [staff walkthrough](#pickup-delivery-and-store-demos). Staff can prepare an order, confirm collection, receive returns and manage stock. Use **Refresh staff queue** to see an order placed in the other window.

## Start

Use [Node.js](https://nodejs.org/en/download) 24 or later with npm and a browser with JavaScript enabled. Node includes the SQLite engine. The install below provides Vue, Vite and all test tools except the browser binaries. You can run the local demo without an API key, a separate database server or an environment file.

With repository access, select **Code → Download ZIP** on GitHub and extract the archive, or clone the repository with Git. Open a terminal in the directory containing `package.json`. The first install needs a connection to the npm registry.

```sh
node --version
npm --version
npm ci
npm start
```

Open [Device Catalog](http://127.0.0.1:4182/) on the same computer. You should see five items and prices in Canadian dollars. Keep the terminal running. Press Ctrl+C to stop and use `npm start` to restart. Opening `index.html` directly skips the server and its API.

A fresh checkout seeds a new `.data/store.sqlite` from the fictional catalogue. To keep existing accounts, bookings and inventory, stop the server and back up the database privately before removing an older checkout. If you set `STORE_DB`, back up that file instead. Keep the same browser profile, hostname and port to reuse browser preferences. Git does not save those preferences or the database.

If the port is busy, start with `PORT=4192 npm start` on macOS or Linux. In PowerShell set `$env:PORT = '4192'` before `npm start`. Open the address printed by the server.

### Development and tests

- `npm run dev` watches the server and runs the Vue client through Vite with hot reload.
- `npm run build` builds the browser app into `dist/`. Run `npm run serve` to serve that build.
- `npm test` runs the server, persistence and client tests. The tests build the client and create isolated databases, leaving your sample store untouched.
- `npm run test:watch` repeats tests during development.

### Browser verification

Run `npm run test:browser` with Playwright WebKit installed (`npx playwright install webkit` if missing). Set `STORE_BROWSER=firefox` or `STORE_BROWSER=chromium` to use another installed Playwright engine, or `STORE_BROWSER=chrome` to use installed Google Chrome.

Each run builds the web app and opens independent customer and staff browser contexts against temporary loopback servers. The tests switch the phone and desktop roles, check home and dialog navigation, create and change an appointment, cancel it, place a reservation, reload the receipt and complete a two-unit pickup with a collection code. A guest also reserves a delivery and registers after dispatch. The shopper signs in from a fresh browser context, verifies the receipt and tracking reference and returns a damaged item for inspection. These browser viewport checks do not cover physical devices.

## Try the main workflows

1. Search by specification, choose **Phones** or **Laptops**, and narrow the results by storage, maximum price and availability. Expand **Filters** on a small screen. **Clear filters** keeps the category and search. Use **Save** and open **Saved** to find a device again. The header logo resets the whole catalog.
2. Select **Compare** on two products. Open the comparison, check the specifications, then choose a product to inspect its gallery. On a phone, scroll sideways within the table to see more models. Press Escape, use the close button or click the backdrop to dismiss the comparison or side drawer.
3. Choose a visit time and check **Orders**. Reschedule or cancel there. If another tab changes the appointment first, review the updated time before trying again. The store shares a single appointment calendar across customers. Slots use the store's time zone, Monday to Saturday over the next seven days. Set the server's `TZ` to the store location, for example `America/Toronto`. Customers travelling elsewhere still see the store's hours.
4. Change a cart quantity, choose pickup or delivery and confirm. The subtotal is in Canadian dollars. Uncollected pickups and orders awaiting dispatch expire after 72 hours. Orders shows the deadline in store time. The server releases expired inventory before showing stock or processing checkout, including after a restart. Try cancelling the reservation and check the stock count. If a response was interrupted, use **Recover receipt** to retrieve the original reservation.
5. Guests can create a local account before their session ends to keep their receipts, visits and cart. Ending a guest session, letting it expire or signing in to an existing account cancels unshipped guest holds and releases upcoming demo times. Already dispatched shipments continue but the guest loses access to their receipts. Signing in transfers the basket and selections. Members can sign out without losing reservations. Use test credentials only.

If the catalog changes while checkout is interrupted, **Recover receipt** keeps the original product names and quoted prices. Item IDs, quantities and handoff method must still match the reservation.

## Pickup, delivery and store demos

Use two separate browser profiles pointed at this store. The customer and staff member need separate sessions. For an isolated practice run, set `STORE_DB` to a new absolute SQLite path before starting the server. Use the same path for every staff command. The default is `.data/store.sqlite` in this project.

1. In the staff browser, use **Account** to create a local account such as `counter`. The browser cannot grant itself staff access.
2. From a second terminal at the project root, grant that username access. Restarting the server is unnecessary.

   ```sh
   node server/staff.js grant counter
   ```

3. Reload the store, sign back in and open **Your username → Store operations**. Use the refresh button to see changes from the other browser. Staff cannot process their own orders or demos.
4. In the customer browser, place a pickup order. In **Orders**, the staff member selects **Ready for pickup**. The customer opens **Orders → Refresh orders** and shares the six-digit collection code. Enter it in the staff queue and choose **Confirm pickup**. Preparing a reservation keeps its original deadline. Cancellation and expiry return the held stock once. Completed pickups consume the reserved units.
5. For a delivery, staff select **Ship order** and confirm dispatch. The customer sees a simulated tracking reference. Choose **Mark delivered** and confirm delivery to finish. A dispatched shipment cannot be cancelled or restored to inventory. No address, carrier or payment service is used.

In **Demos**, start a store demo during its scheduled 30-minute window. Select **Finish demo** and confirm when the session ends. Only one appointment can be in progress at a time. An appointment without a check-in becomes **Missed** when the window ends. Staff can also cancel a future appointment, releasing its time. The customer can refresh **Orders** to see the result. Demo stock is separate from devices for sale.

In **Inventory**, select **Adjust** and enter the new available quantity from 0 to 999. Exclude active holds. Choose **Received** for additions, **Removed** for reductions or **Recount** for a correction. The change history records the staff member, reason, previous quantity and new count. If another reservation, cancellation or adjustment changes that item's inventory, select **Adjust** again and recount before saving. This applies even when availability returns to the original number.

To remove staff access, run `node server/staff.js revoke counter`. Granting or revoking access ends that account’s current sessions. Keep access to the local database and terminal private. The code exchange is a simulated handoff and provides no independent identity verification.

## Return a device

The demo uses a 14-day window measured from pickup or delivery, including weekends. No money changes hands. Guest access lasts seven days from the start of the session, even if the return deadline is later. Check the access deadline in **Orders** and choose **Create an account to keep guest history** before it expires. This keeps shipments, receipts and returns available after signing back in. For a single receipt you can also save a code before expiry.

1. Open **Orders → Start a return** on a completed order. Choose a device, how many units to return and a reason. **Request return** creates a reference for the simulated returns counter. Only one request per model on that order can be open at a time.
2. The original receipt stays intact. Use **Withdraw return** before inspection to release the requested quantity for a new request. Refresh to see decisions from the other browser.
3. A different staff account opens **Store operations → Returns**, refreshes the queue and matches the return number, model and quantity. Choose **Review return** and record the result. A resellable device re-enters inventory once. Keep faulty or damaged units off the shelf for separate inspection. A decline requires a reason visible to the customer.
4. A timely request can still be reviewed after the deadline. Completed returns reduce the eligible quantity. Withdrawals and declines allow another request during the original window.

The browser suite exercises a partial return, withdrawal, inspection and stock update. API tests cover a guest delivery across restart, competing staff decisions, account separation, deadlines and damaged goods.

## Recover a guest receipt

1. While the guest session is active, open **Orders → Keep this receipt after guest access ends** on the order and choose **Create 30-day receipt code**. Save it privately. Anyone who has the code can claim that receipt after expiry. The app shows it once and keeps only a digest on the server. Replace a lost code or revoke it in the same panel.
2. Let the original session expire. Ending it early or signing in to another account revokes the code. Registering from that guest session keeps its history directly and also revokes the code. Cancellation and hold expiry clear outstanding codes.
3. After pickup or delivery, sign in to a customer account and choose **Orders → Recover a guest receipt**. Check the account name and paste the code. This permanently adds that receipt, tracking and return history to the account. It does not restore any other orders or appointments. Staff accounts cannot claim receipts.

Codes last 30 days from creation. Each works once. A receipt number alone cannot recover an order. A successful claim leaves the original 14-day return deadline unchanged. The service allows six attempts per customer account in ten minutes and clears the count on success. Protect the deployment with the proxy limits described above.

## Recover a local account

1. Open **Account → Forgot password?** on the sign-in screen. If you are a guest, first choose **Already registered? Sign in**. Keep the guest session open until you decide whether to sign in.
2. Ask the trusted operator of this local store for a recovery code. The operator must independently verify the account owner before issuing one. This demo has no automated identity check or email service.
3. In a private terminal at the project root, the operator runs the command below with the same `STORE_DB` setting as the server and enters the username at the prompt.

   ```sh
   node server/recovery.js
   ```

4. Share the code privately with the verified owner. Keep it out of logs and screenshots. The code works once for that account and expires after 10 minutes. Issuing another code or changing staff access invalidates the earlier code. SQLite stores only a digest of the code.
5. Enter the username and code, then choose and confirm a different password of 10–128 characters. Select **Reset password** and sign in again. Resetting ends every session for that account and preserves its records. Other accounts and the current guest session are unaffected.

## Data and scope

`catalog.json` defines sample products, prices in cents, illustrations by product ID and starting quantities. On first use, the server initializes SQLite at `.data/store.sqlite`. Subsequent launches keep inventory, orders, reviews, visits and accounts. Passwords use a separate salt per account. Session cookies expire after seven days. Local browser storage keeps the cart, comparison and saved list per account on this device.

Each local account or guest session can reserve at most two of each model and eight devices in total across all active pickup and delivery holds, including shipped devices until delivery is confirmed. Cancelling a reservation or reaching its deadline frees that allowance. Another account or guest session has its own allowance. If a previously saved cart exceeds a limit, reduce its quantities before checking out.

The checkout transaction validates the limits and inventory and calculates totals on the server. A retry key prevents duplicate orders. If you sign in to an account with an interrupted checkout, recover its receipt first. The new cart waits separately and reappears after recovery. The integration tests cover staff authorization, simulated shipments, collection codes, appointment completion, stock checks, rollback, repeated cancellation, sign-in isolation, interrupted responses at the per-model limit and reopening the database. The compiled client test uses a simulated DOM, so test actual device layouts separately.

The [older services](legacy/README.md) remain for reference. This app does not import their records automatically. Review historical data before any migration. Keep this local demo separate from real customer data and production systems.

The illustrations are local SVGs. The browser bundle includes the [Vue and Lucide notices](public/NOTICE.txt).

## Close a demo customer account

Open **Your username → Close my account**. Supply the current password and confirm permanent closure. Finish or cancel outstanding orders and visits first. Active returns and unused return rights also block closure. Staff accounts stay under operator control.

The server removes the username, password verifier, reset codes, sessions and published reviews. Historical activity stays linked to a random internal identifier. Registering the same name creates a different account. Local selections are removed from the current browser when storage is available. Close other tabs and clear site data on other devices separately. Operators must manage backups, record retention and access requests before using real customer data.

## Host the demonstration behind HTTPS

The default is local only. To serve a built demo from a dedicated HTTPS origin, place a trusted TLS reverse proxy on the same machine. Route the entire site including `/api/` to the loopback listener and preserve the browser's `Host` and `Origin` headers. Redirect plain HTTP at the proxy. Disable response caching for `/api/` and apply registration, sign-in and write rate limits there. Keep the database in a private persistent directory outside the web root. Start a single instance with a dedicated database and port.

```sh
npm ci
npm run build
STORE_ORIGIN=https://devices.example STORE_DB="$HOME/.local/share/electronics-storefront/store.sqlite" npm run serve
```

Replace the example with the exact HTTPS origin including any nonstandard port, without a path or trailing slash. Supply the same `STORE_DB` to staff and recovery commands. Serving this mode directly over HTTP will prevent sign-in. The server requires matching hosts and same-origin writes, uses secure host-only session cookies and rejects development middleware. Keep this fictional demo separate from real customer records and transactions.
