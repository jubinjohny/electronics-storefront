# Device Catalog walkthrough

[Start with one easy task](walkthrough/README.md#try-this-first) · [Follow the video step by step](walkthrough/README.md)

Customers can follow a demo at **00:53** and a pickup at **01:03**. Staff hand over an order at **01:36**. Guest checkout starts at **01:48** and returns at **02:12**. For accounts, see sign-up at **02:36**, sign-out at **02:56**, sign-in at **03:06**, recovery at **03:11** and staff access at **03:26**.

Use [Start](../README.md#start) to run the demo, then open [the catalog](http://127.0.0.1:4182/). Use fictional accounts. All shopping, shipments and store visits are simulated. No payment, address or real appointment is required.

## Choose a role

| Role | Where to start |
| --- | --- |
| Visitor | Search, save and compare devices without signing in. |
| Guest | Book a demo or select **Confirm as guest** at checkout. A guest session lasts seven days. |
| Member | Register in **Account** to keep your orders across sign-ins and post reviews. |
| Store staff | Use a separate browser profile, a registered account and an operator grant. |
| Operator | Manage access and recovery from a private terminal at the project root. There is no browser admin login. |

## Shop, visit and reserve

1. Filter **Phones** or **Laptops** by storage, maximum price and availability. Sort the list. **Clear filters** keeps your category and search. Select the logo to reset everything in the catalog view.
2. Choose **Save** and open **Saved**. Compare two or three devices. Scroll sideways in the comparison table on small screens and select a product image. Inspect the four views. A signed-in member can rate from 1–5 and save 2–500 characters. Saving again updates that review. The username is visible.
3. Pick a demo time and **Confirm visit**. Check **Orders** to reschedule or cancel. The store offers 30-minute appointments over the next seven days, Monday through Saturday, in the displayed store time zone. If someone takes the slot, refresh before choosing another.
4. **Add to cart**, change quantities, select pickup or delivery and check the CAD subtotal. Confirm once. If the response drops, **Recover receipt** retries the original checkout. Check **Orders** before making another reservation.
5. At most two of each model and eight devices total can be reserved per customer or guest session. Shipped units still count until delivered. Reduce the cart if stock changes. Cancel an unshipped order to release stock. Uncollected and unshipped holds expire after 72 hours, including those marked ready.

## Keep or recover a receipt

Register **from the guest session** before it ends to keep its history. Ending it early or signing in to an existing account cancels upcoming guest visits and unshipped holds. Shipments already sent continue. Guest history becomes inaccessible and saved codes are revoked.

To preserve one receipt before natural expiry, open **Orders → Keep this receipt after guest access ends → Create 30-day receipt code**. Store the code privately. After expiry and completed pickup or delivery, sign in as a customer and choose **Orders → Recover a guest receipt**. Verify the account, then select **Add receipt to my orders**. This permanently moves one receipt and its returns. The original deadlines remain. A used, replaced, revoked or expired code fails. After six failed attempts wait ten minutes.

## Practice both sides of an order

Register `counter` in the staff profile. In another terminal, the operator runs `node server/staff.js grant counter`. Sign in again and choose **Your username → Store operations**. Use **Refresh staff queue** and the customer’s **Refresh orders** after each change. Staff cannot process their own records.

| Task | Staff actions | Expected customer result |
| --- | --- | --- |
| Pickup | Choose **Ready for pickup**. Ask for the six-digit collection code in **Orders**, enter it and choose **Confirm pickup**. | The order shows **Picked up**. A wrong code leaves it open. |
| Delivery | **Ship order → Confirm dispatch**, then **Mark delivered → Confirm delivery**. | A simulated tracking reference appears. Cancellation stops at dispatch. |
| Visit | In **Demos**, start during the scheduled window. Choose **Finish demo** and confirm. | Only one demo runs at a time. A missed window shows **Missed**. Staff can also cancel a booking. |
| Inventory | **Adjust** the available count from 0–999, excluding holds. Choose **Received**, **Removed** or **Recount** and **Save count**. | A stale count is rejected. Refresh and start again if stock changed. |

For returns, choose **Orders → Start a return** within 14 days of collection or delivery. Select the device, quantity and reason. **Withdraw return** is available until inspection. In **Returns**, match the code and quantity, select **Review return** and confirm an outcome. Resellable units return to stock once. Keep damaged or faulty items off the shelf. A decline needs a reason. Timely requests can still be reviewed after the deadline.

## Access and privacy

- Register a 3–32 character username and a unique 10–128 character test password. For **Forgot password?**, the operator verifies the account owner independently, then runs `node server/recovery.js`. Enter the username at the prompt. Privately share the one-time code. Reset within ten minutes using a different password, then sign in again. Resetting ends previous sessions.
- Run `node server/staff.js revoke counter` when staff access is no longer needed. Role changes invalidate sessions. Use the same `STORE_DB` as the server for all commands.
- Members can use **Your username → Close my account** after resolving orders, visits, returns and eligible return windows. Enter the current password and confirm permanent closure. Historical records retain an internal identifier. Staff access requires operator review.
- Never publish credentials, recovery or collection codes, or the local SQLite database. Browser selections and the database have separate lifetimes. See [data and scope](../README.md#data-and-scope).

## Automated coverage

Run `npm test` and [browser verification](../README.md#browser-verification). The clean checkout passed tests for guest and member checkout, pickup, shipping, returns, account closure and separate staff sessions. On macOS, Chrome, Firefox and Playwright WebKit preserved the comparison and two-unit delivery cart across 320×568, 568×320, 768×1024 and 884×1104 windows, including reversed orientations, then confirmed one order.

## Device checks to repeat manually

Use an authorized [HTTPS demo](../README.md#host-the-demonstration-behind-https) for separate devices. A phone’s loopback address points to the phone itself. Keep test credentials and codes out of recordings.

- **macOS and Windows** — In Safari or Edge and a second browser, try 200% zoom. Use Tab and Shift+Tab, toggle a comparison with Space, and dismiss with Escape or an outside click.
- **iPhone and Android phones** — Rotate between portrait and landscape during checkout. Verify that the quantity, handoff and confirmation remain reachable with the keyboard open.
- **iPad and Android tablets** — Resize a split window while inspecting a return. Keep the reason and selected quantity visible.
- **Foldables** — Compare two devices on the cover display. Open the inner screen, rotate and fold back. Verify table scrolling, focus, preserved selections and a single receipt.

Browser viewport checks do not establish physical device support. Repeat with touch, a hardware keyboard and the device’s screen reader.
