# Device Catalog walkthrough

[Watch or download the video](guide.mp4) · 3:51 · [Project instructions](../../README.md)

[Transcript and written steps](transcript.md) · [English captions](captions.vtt) · [Workflows and device checks](../WORKFLOWS.md)

## 00:00 · From search to pickup

Compare phones and try a store demo. Customers reserve items and staff check each pickup and return. You can compare devices without an account, try a guest reservation or register to keep your history. This practice store takes no payment.

Setup starts at **00:13**. Compare phones at **00:34** or follow a pickup at **01:03**. See customer sign-up at **02:36**, recovery at **03:11** and staff setup at **03:26**.

English narration continues until **01:48**. The remaining steps are silent. Pause as needed to follow along.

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

Use separate customer and staff accounts for the two sides of the example.

## 00:13 · Open a fresh copy

On GitHub, select Code, then Download ZIP. Unzip it. Open a terminal in the folder with package.json.

A ZIP packs many files into one download. On Windows, right-click it and choose **Extract All**. On a Mac, double-click it. Open the folder inside.

A terminal is a window where you type instructions. On a Mac, open Terminal, type `cd` and a space, drag the project folder into the window and press Return. On Windows, open that folder in File Explorer, type `powershell` in the address bar and press Enter. On Linux, open a terminal in the project folder.

Run one command at a time. Copy the whole line even if it wraps on screen. Press Enter. Wait for it to finish before the next command.

The last command keeps running. Leave it open. Open the web address in a browser on the same computer. If the page does not open, check that the command is still running and use the address it printed. The tool called npm downloads the pieces the app needs.

- 01 · Code
- 02 · Download ZIP
- 03 · Extract and open folder

## 00:23 · Start the app

Install Node.js 24 with npm. Run the first two lines one at a time. Keep the window open. Open the web address in your browser.

~~~sh
npm ci
npm start
~~~

Open [the local app](http://127.0.0.1:4182/).

## 00:34 · Pick two phones

Find Camera Phone and Travel Phone. Tick Compare on each. Choose Compare to see the phones side by side.

## 00:43 · Compare the specs

Compare price, storage and stock. Close the panel. Open **Account** and create a practice customer account. For the sign-up form, see **02:36**.

## 00:53 · Book a demo

Open Camera Phone and choose a time under Book a store demo. Check the time zone, then select Confirm visit.

The visit appears in **Orders**. This only books time to see the phone. To set a phone aside, follow the next step.

## 01:03 · Reserve for pickup

Close Orders. On Camera Phone choose Add to cart. Open Cart. Check the number of phones, pick Pickup and choose Confirm reservation.

The video uses two Camera Phones at $899 each. If you chose just one, your total will be lower.

## 01:13 · Find your receipt

In Orders, find the visit and the order. They are separate. Check when to pick up the phone. Keep any guest codes private.

## 01:24 · Set up staff access

Create counter in another browser profile. Run this command in a second terminal. Reload the shop and sign in again.

~~~sh
node server/staff.js grant counter
~~~

## 01:36 · Hand over the order

Choose your username, then **Store operations**. Mark the order Ready for pickup. Ask the customer to refresh Orders. Check their six digits before Confirm pickup.

If a new order is missing, refresh the staff list. Use a second browser profile to keep the customer signed in.

## On-screen steps

Pause the video to follow the written instructions for guest receipts, returns and accounts.

## 01:48 · Skip registration

Choose Confirm as guest. Guest access lasts seven days. To keep your history, register in the same browser before it ends.

- Checkout · Confirm as guest
- Session · 7 days
- Keep history · Register here

## 02:00 · Keep a receipt

Before guest access ends, save a private receipt code in Orders. After access ends and you get your item, use the code within its 30 days.

Choose **Keep this receipt after guest access ends** and save the code privately. Let guest access end on its own. After pickup or delivery, sign in as a customer and choose **Recover a guest receipt** before the code runs out. Registering from that guest session instead keeps the history and cancels the code. See [receipt recovery](../WORKFLOWS.md#keep-or-recover-a-receipt).

- Orders · Keep this receipt
- Recovery code · 30 days
- After guest access ends · Recover a guest receipt

## 02:12 · Start a return

After pickup or delivery, choose Start a return within 14 days. Enter the device, quantity and reason. Staff match the code and inspect the items under Returns.

- Customer · Start a return
- Staff · Review return
- Deadline · 14 days

## 02:24 · Recover access

Verify the account owner independently. Run the command and enter their username. Share the code privately. The customer uses Forgot password? on the sign-in screen.

~~~sh
node server/recovery.js
~~~

## 02:36 · Open the account form

For a new customer, open **Account → Create an account**. Choose a username with 3–32 letters, digits, dots, dashes or underscores. Use a unique test password of 10–128 characters. If you already registered, choose **Already registered? Sign in**.

## 02:46 · Create a customer

The example uses `visitor`. Enter your test username and password and choose **Create account**. Look for your username at the top. If it is taken, pick another or sign in with the existing account.

## 02:56 · Sign out

Choose your name at the top. **Orders and visits** opens your activity. Return to your name and choose **Sign out**. The top bar shows **Account** again.

## 03:06 · Return to your account

Open **Account**. Enter your username and password and choose **Sign in**. Check the name at the top before making a booking.

## 03:11 · Ask for a reset

While signed out, choose **Account → Forgot password?**. Ask the local operator to verify your identity. Keep the private code out of screenshots.

## 03:16 · Reset the password

In a private terminal in the project folder, the operator runs `node server/recovery.js` using the same database as the server and enters the verified username. Use the one-time code within ten minutes. Enter your username and the code, type a different password in both password fields, then select **Reset password**. Earlier sessions end. Sign in with the new password.

## 03:26 · Create a staff account

Open a separate browser profile so the customer can stay signed in. Choose **Account → Create an account** and register **counter** with its own password. This starts as a customer account. Sign out. If you made this account earlier, skip registration.

## 03:36 · Grant staff access

Only the local operator can grant access. In the project folder, use the same database as the server. Skip this step if access was granted earlier.

~~~sh
node server/staff.js grant counter
~~~

Reload the page, open **Account** and sign in as **counter**.

## 03:41 · Open the staff desk

Choose **counter → Store operations** and refresh the queue. The account example starts with an empty queue. Use the other profile for customer actions. Staff cannot handle their own requests.

## Stop and restart

Press Ctrl+C in the server terminal. Use `npm start` in the same project folder to return.
