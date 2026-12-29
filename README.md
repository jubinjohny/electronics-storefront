# Electronics Storefront

Explore five fictional phones and laptops and compare up to three at once. You can save favorites on this browser, leave a review with a local account, book a store demo, or reserve items for pickup or delivery. The checkout and visits are simulations. No payments, shipments or external bookings occur.

## Start

Install Node.js 24 or later and npm. From the project root run

```sh
npm ci
npm start
```

Open [the local shop](http://127.0.0.1:4182/). The server binds to the loopback interface. Set `PORT` before starting to use another port. Keep the hostname and port consistent for browser storage.

- `npm run dev` watches the server and runs the Vue client through Vite with hot reload.
- `npm run build` builds the browser app into `dist/`. Run `npm run serve` to serve that build.
- `npm test` runs the server, persistence and client tests. The tests build the client and create isolated databases, leaving your sample store untouched.
- `npm run test:watch` repeats tests during development.

## Try the main workflows

1. Search by specification, choose **Phones** or **Laptops**, and narrow the results by storage, maximum price and availability. Expand **Filters** on a small screen. **Clear filters** keeps the category and search. Use **Save** and open **Saved** to find a device again. The header logo resets the whole catalog.
2. Select **Compare** on two products. Open the comparison, check the specifications, then choose a product to inspect its gallery. On a phone, scroll sideways within the table to see more models. Press Escape, use the close button or click the backdrop to dismiss the comparison or side drawer.
3. Choose a visit time and check **Orders**. Reschedule or cancel there. If another tab changes the appointment first, review the updated time before trying again. The store shares a single appointment calendar across customers. Slots use the server’s local time, Monday to Saturday over the next seven days.
4. Change a cart quantity, choose pickup or delivery and confirm. The subtotal is in Canadian dollars. Both pickup and delivery holds expire after 72 hours. Orders shows the deadline in local time. The server releases expired inventory before showing stock or processing checkout, including after a restart. Try cancelling the reservation and check the stock count. If a response was interrupted, use **Recover receipt** to retrieve the original reservation.
5. Guests can create a local account before their session ends to keep their receipts, visits and cart. Ending a guest session, letting it expire or signing in to an existing account cancels active guest reservations and releases demo times. Signing in transfers the basket and selections. Members can sign out without losing reservations. Use test credentials only.

## Data and scope

`catalog.json` defines sample products, prices in cents, illustrations by product ID and starting quantities. On first use, the server initializes SQLite at `.data/store.sqlite`. Subsequent launches keep inventory, orders, reviews, visits and accounts. Passwords use a separate salt per account. Session cookies expire after seven days. Local browser storage keeps the cart, comparison and saved list per account on this device.

Each local account or guest session can reserve at most two of each model and eight devices in total across all active pickup and delivery holds. Cancelling a reservation or reaching its deadline frees that allowance. Another account or guest session has its own allowance. If a previously saved cart exceeds a limit, reduce its quantities before checking out.

The checkout transaction validates the limits and inventory and calculates totals on the server. A retry key prevents duplicate orders. If you sign in to an account with an interrupted checkout, recover its receipt first. The new cart waits separately and reappears after recovery. The integration tests cover rollback, repeated cancellation, sign-in isolation, interrupted responses at the per-model limit and reopening the database. The compiled client test uses a simulated DOM, so test actual device layouts separately.

The [older services](legacy/README.md) remain for reference. This app does not import their records automatically. Review historical data before any migration. Keep this local demo separate from real customer data and production systems.

The illustrations are local SVGs. The browser bundle includes the [Vue and Lucide notices](public/NOTICE.txt).
