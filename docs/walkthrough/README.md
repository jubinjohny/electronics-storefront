# Device Catalog walkthrough

[Watch or download the video](guide.mp4) · 2:28 · [Project instructions](../../README.md)

Compare two phones. Pick one and try a pretend pickup. There is no charge. The video has spoken English and optional captions. The final reference chapters from **01:40** are silent. If the app is already open, start watching at **0:26**.

[Transcript and reference text](transcript.md) · [English captions](captions.vtt) · [Workflows and device checks](../WORKFLOWS.md)

## Try this first

**Compare two phones**

1. Find **Camera Phone**. Tick its **Compare** box.
2. Tick **Compare** on **Travel Phone** too.
3. Choose **Compare 2 / 3** to see the phones together.

**What you should see**

Both names appear in the comparison. Look at price and storage. You can stop here without an account.

If one is missing, close the comparison. Clear your search and check the box on each phone.

## Before you set up the app

If the app is already open, you can skip setup. To start from the files on GitHub, you need access to this project and an internet connection for the first download. Use made-up details.

The ZIP contains the project files. Your browser may remember earlier choices. Use a fresh browser profile for a clean practice run.

## What you need

[Node.js 24](https://nodejs.org/en/download) or newer with npm and a browser.

This is a practice shop. No money changes hands. Use a second account for staff actions.

## 00:05 · Open a fresh copy

On GitHub, select Code, then Download ZIP. Unzip it. Open a terminal in the folder with package.json.

A ZIP packs many files into one download. On Windows, right-click it and choose **Extract All**. On a Mac, double-click it. Open the folder inside.

A terminal is a window where you type instructions. On a Mac, open Terminal, type `cd` and a space, drag the project folder into the window and press Return. On Windows, open that folder in File Explorer, type `powershell` in the address bar and press Enter. On Linux, open a terminal in the project folder.

Run one command at a time. Copy the whole line even if it wraps on screen. Press Enter. Wait for it to finish before the next command.

The last command keeps running. Leave it open. Open the web address in a browser on the same computer. If the page does not open, check that the command is still running and use the address it printed. The tool called npm downloads the pieces the app needs.

- 01 · Code
- 02 · Download ZIP
- 03 · Extract and open folder

## 00:15 · Start the app

Install Node.js 24 with npm. Run the first two lines one at a time. Keep the window open. Open the web address in your browser.

~~~sh
npm ci
npm start
~~~

Open [the local app](http://127.0.0.1:4182/).

## 00:26 · Pick two phones

Find Camera Phone and Travel Phone. Tick Compare on each. Choose Compare to see the phones side by side.

## 00:35 · Compare the specs

Compare price, storage and stock. Close the panel. Open Account and create a practice customer account.

## 00:45 · Book a demo

Open Camera Phone and choose a time under Book a store demo. Check the time zone, then select Confirm visit.

The visit appears in **Orders**. This only books time to see the phone. To set a phone aside, follow the next step.

## 00:55 · Reserve for pickup

Close Orders. On Camera Phone choose Add to cart. Open Cart. Check the number of phones, pick Pickup and choose Confirm reservation.

The video uses two Camera Phones at $899 each. If you chose just one, your total will be lower.

## 01:05 · Find your receipt

In Orders, find the visit and the order. They are separate. Check when to pick up the phone. Keep any guest codes private.

## 01:16 · Set up staff access

Create counter in another browser profile. Run this command in a second terminal. Reload the shop and sign in again.

~~~sh
node server/staff.js grant counter
~~~

## 01:28 · Hand over the order

In Account, open Store operations. Mark the order Ready for pickup. Ask the customer to refresh Orders. Check their six digits before Confirm pickup.

If a new order is missing, refresh the staff list. Use a second browser profile to keep the customer signed in.

## On-screen reference

These last chapters have no voice. Pause the video to read each step.

## 01:40 · Skip registration

Choose Confirm as guest. Guest access lasts seven days. To keep your history, register in the same browser before it ends.

- Checkout · Confirm as guest
- Session · 7 days
- Keep history · Register here

## 01:52 · Keep a receipt

Before guest access ends, save a private receipt code in Orders. After access ends and you get your item, use the code within its 30 days.

Choose **Keep this receipt after guest access ends** and save the code privately. Let guest access end on its own. After pickup or delivery, sign in as a customer and choose **Recover a guest receipt** before the code runs out. Registering from that guest session instead keeps the history and cancels the code. See [receipt recovery](../WORKFLOWS.md#keep-or-recover-a-receipt).

- Orders · Keep this receipt
- Recovery code · 30 days
- After guest access ends · Recover a guest receipt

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
