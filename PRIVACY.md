# CNTR privacy policy

_Last updated: 18 December 2026_

CNTR is an offline sales counter for booths at conventions and pop-up events. This policy explains what happens to the information you put into the app.

## The short version

CNTR does not collect, send or sell your data. Everything you record stays on your phone and is never uploaded. The internet is used for one thing: checking whether a newer version is out.

## What the app stores, and where

CNTR stores what you enter: your products (names, prices, costs, colors, payment methods, and pictures you choose from your gallery), the sales you record, your expenses, your events and your settings. All of it is kept in the app's private storage on your phone. Product pictures are shrunk and re-saved by the app, which drops any location data. Backup files are the one exception: see below.

- **No account and no tracking:** there is no account, no sign-in, no analytics, no advertising and no tracking. This version of CNTR has no server of its own.
- **No personal information about your customers** is asked for or recorded; a sale is just a product, a price, a payment method and a time.
- **Almost no permissions:** CNTR doesn't use your location, contacts, camera, microphone or phone identifiers. It asks to vibrate the phone on taps and for internet access (only for the version check below). On Android 10 and older, it asks for storage access only to save backup files to the Documents folder.

## The version check

When you open Settings in the installed app, at most once a day, CNTR asks GitHub for the number of the newest release. The request carries none of your sales, products, events, settings or any identifier CNTR makes. Like any web request, it shows GitHub your IP address and the standard details a phone's browser sends (such as phone model and Android version); [GitHub's privacy statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement) covers that. If the phone is offline, nothing happens. To stop it, turn off Settings → Check for updates.

## Backups and exports

- **Backup files you create:** *Export backup* and *Export sales as CSV* save a file to `Documents/CNTR` on your phone and open the share sheet. Where the file goes from there (another app, a cloud drive, an email) is your choice and is governed by that service's own policy. Backup files are not encrypted, so keep them somewhere private.
- **Automatic backups:** ending an event or a day, updating the app's data, and restoring a backup each save a full copy (sales, products, events) to `Documents/CNTR/auto` on your phone. The newest 20 are kept. These files are outside the app's private storage, so they stay after you uninstall CNTR, and other apps with broad file access can read them.
- **Android's own backup:** if backup is turned on in your phone's settings, Android may include CNTR's data in your phone's backup to your Google account. This is handled by Android and Google, not by CNTR, and you can turn it off in your phone's settings.

## Deleting your data

Uninstalling CNTR or clearing its storage in Android's settings deletes the data inside the app. The backup files in `Documents/CNTR` (the ones you exported and the automatic ones) stay until you delete them yourself in a file manager. You can also delete individual products, expenses and past events inside the app.

## Children

CNTR is a business tool and is not directed at children. It collects no information from anyone.

## Changes to this policy

If CNTR ever starts handling data differently, this policy will be updated first, and the date at the top will change. Past versions are in this file's history on GitHub.

## Contact

Questions about this policy: open an issue at <https://github.com/ITMERowe/CNTR/issues> or contact the developer through GitHub ([ITMERowe](https://github.com/ITMERowe)).
