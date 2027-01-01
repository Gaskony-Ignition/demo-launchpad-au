# Launchpad OEE + KPI (AU) 3.5.0

A corrected release for anyone on 3.4.1. Setup now leaves the shifts you have set alone, and
every action in both projects has an automated test.

## Before you upgrade

- **Restart the gateway once after upgrading from v3.4.1.** Import both projects, press **Set up
  this gateway**, then restart. After the import wait a second or two until the open page has
  refreshed: only the current page's header button is then coloured. Pressed before that, it is
  the older release's Setup, which puts every line's shifts back to stock. Until you restart, tag
  scripts set up by the older release keep running twice. Setup and Check, in both projects, ask
  for the restart until it is done.
- **Importing with Allow Overwrite resets Project Properties**: identity provider `default`, no
  default database, no default tag provider. Note your own settings first and set them again
  afterwards. Any screen you edited is replaced too.
- **Tested on Ignition 8.3.10 only**, standard and Edge.

Your notes, shifts, rates, dashboards and history stay.

## What changed

- **Setup keeps your shifts and rates.** Pressing it again used to put every line back on the stock
  shift times and turn on shifts you had switched off. Now and then, during an upgrade, it could
  also put line rates and multipliers back to stock.
- **Setup keeps what was recorded.** On a gateway that had been off for more than three hours it used
  to replace the whole hour and shift history with demo data, and KPI's samples too. It now fills the
  gap and leaves the rest alone.
- **Rates with decimals stay as typed.** A rate such as 7.5, listed after a whole one, showed as 7, and
  saving any change to it stored 7. Targets, counts and rejects with decimals were cut the same way on
  Line View and Production Summary. Databases made by an earlier release need no change; a rate already
  saved as a whole number has to be typed again.
- **The chosen page and mode stand out.** Header buttons and mode buttons no longer all look
  selected.
- **Manage Rates** refuses a blank name, a name already in use and a rate of zero, and says why.
  The unit label follows the interval. Text typed as soon as the form opens is kept.
- **Line View** labels its history axis by the length of the period, whatever Realtime was left on.
- **Production Summary** fits a 1366×640 laptop with nothing cut off in its controls or headings.
- **All six Ignition themes** pass the contrast check, light ones included.
- **KPI history** is complete on a gateway set up in the first days of a month, and a chart whose
  whole range ends before the install shows it too. Re-seeded history shows straight away, and a
  trend's two lines have different colours.

## Files

| Gateway | OEE | KPI |
| --- | --- | --- |
| Ignition | `OEE-v3.5.0.zip` | `KPI-v3.5.0.zip` |
| Ignition Edge | `OEE_Edge-v3.5.0.zip` | `KPI_Edge-v3.5.0.zip` |

Import, name the project exactly `OEE` or `KPI`, press **Set up this gateway**. Edge
instructions are in `docs/EDGE.md`.
