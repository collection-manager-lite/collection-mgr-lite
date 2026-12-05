---
title: Scanning with a phone
summary: Recording objects in a stocktake with a phone camera, a photo, typing or a barcode scanner, with or without a connection.
section: Everyday tasks
order: 8.2
spectrum: Inventory
---
Open a stocktake that is in progress and press **Scan with phone**, or open the same page on your phone. The page is made for phones but works on any device.

![The scan page on a phone](screen:phone-scan)

## Scan

1. Choose **Checking in**: the stocktake's location, or the shelf or box you are working on. The phone remembers your choice.
2. Press **Start camera** and point it at a label. Both the barcode (the object number) and the QR code on the app's [labels](help:object-labels) work. The phone beeps or vibrates when it reads one.
3. The card under the camera shows what happened:
   - **Found**: the object is ticked off.
   - **Misplaced**: it is recorded somewhere else. It is flagged for review on the stocktake page.
   - **Already found**: someone has already recorded it.
   - **Unknown code**: no object has that number.
4. To note a problem, pick a **Condition** and add a **Note**, then press **Save condition and note**. When the stocktake finishes they become the object's condition and condition notes (unless your Admin has turned this off). **Undo** takes the tick off.

Other ways to record an object:

- **Take photo of label** takes a picture and reads the code in it. Use this when the live camera is not available.
- **Type or scan a number:** type an object number or accession number and press Record. A USB or Bluetooth barcode scanner types into this box for you.
- **To find** lists the objects not yet found. Search it, and press **Found** beside one to tick it.

## Without a connection

The page keeps working when the phone loses its connection, for example in a basement store. It keeps the list on the phone, records your scans there, and sends them when the connection comes back. Reopening the page offline keeps both your scans and the objects you have ticked.

The badge at the top shows how things stand:

- **All saved**: everything has reached the server.
- **Offline** with a number **waiting**: scans are kept on the phone until the connection is back.
- **Not saving**: the server is reachable but refused the scans. A message says why; the scans stay on the phone and are tried again. Press **Try now** to try at once.
- **Signed out**: sign in again to send the waiting scans.

**My scans** shows each scan as **Waiting**, **Saved**, **Unknown**, **Retrying** (the server could not save it yet) or **Arrived late** (it reached the server after the stocktake finished, so it is not counted; it is listed in the report). The line at the bottom says when the list was last fetched (**List from**) and when scans were last saved.

Good to know:

- **Open the page once while online** on each phone. After that it opens even with no connection, including straight after the app has been updated. If you open the app with no connection, its offline notice lists the scan pages kept on that phone.
- **Leaving with scans waiting**: the browser asks before you close the page. On Android phones the scans are sent in the background when the connection returns, even if the page is closed; on iPhones, open the page again to send them.
- **Scans waiting a long time**: a warning appears when scans have waited longer than your Admin's limit (24 hours at install). Connect and keep the page open to send them. Some browsers, including Safari on iPhone, may clear a site's storage after 7 days without a visit; adding the app to the Home Screen helps keep it (see [Installing the app](help:installing-the-app)).
- **Shared phones**: each scan is saved under the name of the person who made it. If someone else signs in on the same phone, the first person's waiting scans stay on the phone until they sign in again.
- **Phone clock**: the server checks the phone's clock and corrects scan times for it, so the latest action really wins. If the clock is out by more than a couple of minutes, the page asks you to turn on automatic date and time.
- **Finish**: the person finishing the stocktake sees which phones still hold waiting scans. Send yours before they finish.
- Do not clear the browser's data for the site while scans are waiting. Phones delete their copy of a stocktake some time after it finishes (30 days at install), never while scans are waiting.

Objects that are not on the list are checked with the server once the phone is back online. When two people record the same object differently, the latest action wins.

## When the camera or offline mode is not available

Browsers only allow the live camera and offline opening on secure addresses (starting with https). Every installation on the internet has one. On a local network address starting with http, use **Take photo of label**, typing or a scanner instead; scans made while the connection drops are still kept and sent. Your Admin can turn on https for a local network; the install guide explains how.

If the page says you are signed out, your scans are kept on the phone. Sign in again and they are sent.

See also [Stocktakes](help:stocktake) and [Settings, Stocktake](help:settings-stocktake).
