# Device Catalog walkthrough

[Watch or download the video](guide.mp4) · 2:28 · [Project instructions](../../README.md)

Compare devices and follow a simulated order through checkout. The walkthrough includes English narration and optional captions. The final reference chapters from **01:40** are silent. All steps and commands are listed below. If the app is running, skip to **0:26**.

[Transcript and reference text](transcript.md) · [English captions](captions.vtt) · [Workflows and device checks](../WORKFLOWS.md)

## What you need

[Node.js 24](https://nodejs.org/en/download) or newer with npm and a browser. Downloading the source requires access to this repository. Allow internet access for the first dependency install. Use sample data. A new copy starts without your local records or credentials.

All orders and visits are simulations. No money changes hands. Use a second account for staff actions.

## 00:05 · Open a fresh copy

On GitHub, choose Code and Download ZIP. Extract the archive. Open Terminal in the folder that contains README.md.

- 01 · Code
- 02 · Download ZIP
- 03 · Extract and open folder

## 00:15 · Start the app

Install Node.js 24 with npm. Run both commands in the project folder. Keep the terminal open while you use the site.

~~~sh
npm ci
npm start
~~~

Open [the local app](http://127.0.0.1:4182/).

## 00:26 · Pick two phones

Open the local shop. Check Compare on Camera Phone and Travel Phone. Use Compare to open the side-by-side view.

## 00:35 · Compare the specs

Check price, storage and stock. Close the panel. Register a fictional customer under Account to manage visits and orders.

## 00:45 · Book a demo

Open Camera Phone and choose a time under Book a store demo. Check the time zone, then select Confirm visit.

## 00:55 · Reserve for pickup

Select Add to cart. In Cart, adjust the quantity, choose Pickup and review the subtotal. Confirm reservation creates a simulated order.

## 01:05 · Find your receipt

Orders shows the demo visit and the reservation separately. Check the collection deadline. Guests should keep their recovery details private.

## 01:16 · Set up staff access

In a separate browser profile, create the account counter. Run the command below in a second terminal, then reload the store and sign in again.

~~~sh
node server/staff.js grant counter
~~~

## 01:28 · Hand over the order

Open Account, then Store operations. Mark the order Ready for pickup. The customer refreshes Orders. Verify their six-digit code before Confirm pickup.

## On-screen reference

Pause these silent chapters to follow the instructions.

## 01:40 · Skip registration

Select Confirm as guest. Guest access lasts seven days. Register from the same guest session before it expires to retain its history.

- Checkout · Confirm as guest
- Session · 7 days
- Keep history · Register here

## 01:52 · Keep a receipt

In Orders, choose Keep this receipt after guest access ends. Create a 30-day receipt code and keep it private. Follow the [receipt recovery steps](../WORKFLOWS.md#keep-or-recover-a-receipt).

- Orders · Keep this receipt
- Recovery code · 30 days
- After expiry · Recover a guest receipt

## 02:04 · Start a return

After pickup or delivery, choose Start a return within 14 days. Enter the device, quantity and reason. Staff match the code and inspect the items under Returns.

- Customer · Start a return
- Staff · Review return
- Deadline · 14 days

## 02:16 · Recover access

Verify the account owner independently. Run the command and enter their username. Share the code privately. The customer uses Forgot password? on the sign-in screen.

~~~sh
node server/recovery.js
~~~

## Stop and restart

Press Ctrl+C in the server terminal. Use `npm start` in the same project folder to return.
