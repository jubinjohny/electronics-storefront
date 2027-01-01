# Device Catalog transcript

[Video](guide.mp4) · [Written steps](README.md) · [Captions](captions.vtt)

The sections marked “On screen” contain written instructions without speech.

## 00:00 · From search to pickup

Can't decide between two phones? Compare them before you visit. Customers can set one aside, and store staff can follow the order through pickup.

## 00:13 · Open a fresh copy

In the project on GitHub, choose Code, then Download ZIP. Extract the files. Open a terminal in the folder with the README.

## 00:23 · Start the app

Install Node version 24 with npm. Run the two commands shown and open the local shop in your browser. Leave the terminal running.

## 00:34 · Pick two phones

Check Compare for Camera Phone and Travel Phone. Open the comparison to view both at once.

## 00:43 · Compare the specs

Compare storage, price, and stock. Close this panel and use Account to register a fictional customer for visits and orders.

## 00:53 · Book a demo

Open Camera Phone. Under Book a store demo, choose a time. Check the time zone, then confirm the visit.

## 01:03 · Reserve for pickup

Add the phone to your cart. Check the quantity and choose pickup. Review the subtotal before selecting Confirm reservation. No payment is taken.

## 01:13 · Find your receipt

Orders lists the visit separately from the reservation. Check the pickup deadline. If you reserved as a guest, keep your recovery details private.

## 01:24 · Set up staff access

For the staff side, create a second account called counter in another browser profile. Run the command shown, reload the store, and sign in again.

## 01:36 · Hand over the order

Under Account, open Store operations. Mark the order ready for pickup. The customer refreshes Orders. Verify their six-digit code and confirm pickup.

## 01:48 · Skip registration

**On screen** · Choose Confirm as guest. Guest access lasts seven days. To keep your history, register in the same browser before it ends.

## 02:00 · Keep a receipt

**On screen** · In Orders, save a private receipt code before guest access ends. After pickup or delivery and the end of guest access, recover the receipt within 30 days of issue.

## 02:12 · Start a return

**On screen** · After pickup or delivery, choose Start a return within 14 days. Enter the device, quantity and reason. Staff match the code and inspect the items under Returns.

## 02:24 · Recover access

**On screen** · Verify the account owner independently. Run the command and enter their username. Share the code privately. The customer uses Forgot password? on the sign-in screen.

## 02:36 · Open the account form

**On screen** · Choose Account, then Create an account. Pick a test username of 3 to 32 characters. Use a new password of 10 to 128 characters.

## 02:46 · Create a customer

**On screen** · Enter the details for visitor and choose Create account. Look for Signed in as visitor and your name on the top bar.

## 02:56 · Sign out

**On screen** · Open your name and choose Orders and visits to check your activity. Choose Sign out to leave. Look for Signed out.

## 03:06 · Return to your account

**On screen** · Choose Account, enter your username and password, then choose Sign in.

## 03:11 · Ask for a reset

**On screen** · While signed out, open Account and choose Forgot password? Ask the local operator to verify your identity.

## 03:16 · Reset the password

**On screen** · The operator runs node server/recovery.js and enters the verified username. Enter the private code and the new password twice. Choose Reset password.

## 03:26 · Create a staff account

**On screen** · Use a separate browser profile. Open Account, then Create an account. Register counter and sign out. It starts as a customer account.

## 03:36 · Grant staff access

**On screen** · In the project folder, the operator runs node server/staff.js grant counter. Reload and sign in again as counter.

## 03:41 · Open the staff desk

**On screen** · Open counter on the top bar. Choose Store operations. Refresh the queue to see new requests. This example has no orders yet.
