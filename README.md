# Launchpad OEE + KPI — Australian port

Two Ignition 8.3 Perspective demo projects: **OEE** across seven simulated production
lines, and a plant **KPI** overview with a drag-and-drop dashboard.

> **Not an Inductive Automation product, and not supported by Inductive Automation.** Independent work, largely built with AI tools and tested for one purpose on a limited subset of gateway versions and platforms. Take the ideas; fork and review it before it goes near production. Feedback is welcome in Issues; improvements are made where possible, but no support is guaranteed. [NOTICE.md](NOTICE.md) says more.

## Why this exists

The Inductive Automation *Launchpad* Exchange resources are built around US units and
date conventions. This is a port to Australian ones — metric, DD/MM/YYYY, 24-hour time,
3 × 8h shifts — with the install reduced to one button. A simulator drives everything:
no PLC, no OPC server, no field device.

## What it looks like

![OEE overview with all seven production lines](docs/images/oee-overview.png)
*OEE — seven lines, live Availability / Performance / Quality / Utilisation.*

![OEE line view](docs/images/oee-line-view.png)
*Line View — per-line OEE and production against target.*

![OEE production summary](docs/images/oee-production.png)
*Production Summary — every line, any period.*

![KPI overview](docs/images/kpi-overview.png)
*KPI — plant overview over 61 simulated instrument tags.*

![KPI dashboard](docs/images/kpi-dashboard.png)
*Dashboard — ten widget types, editable from the running session.*

![OEE Settings showing the Gateway setup card and the Appearance card's theme dropdown](docs/images/oee-setup.png)
*Settings — the whole install is the first card. The second picks the theme.*

![The same OEE overview rendered under Ignition's Light theme](docs/images/oee-overview-light-theme.png)
*The same page under a light theme. Every colour but the chart series follows the
gateway's Perspective theme.*

## What it does

- **OEE** over seven lines — Availability, Performance, Quality and Utilisation per
  hour, shift and day, backed by SQL history.
- **KPI** over 61 instrument tags — dashboard, trending and alarms.
- **Self-contained.** The simulator and a SQLite database ship inside the projects.
- **A Setup button** that builds the gateway, and a **Check** button that reports it.
- **Themed.** Both projects follow the gateway's Perspective theme — Ignition's own
  six and any custom theme installed on the gateway. Pick one on Settings.
- **Accessible.** Every screen meets WCAG 2.1 AA, short of limits in Perspective
  itself: no page language setting, and chart and table internals.

## How to use it

Two ordinary Ignition project exports. There is nothing to unpack and nothing to load
by hand.

1. Download `OEE-v<version>.zip` and/or `KPI-v<version>.zip` from the
   [latest release](../../releases/latest).
2. Import each via **Platform → Projects → Import Project**. Name them `OEE` and
   `KPI` — setup points the gateway scripting project at `OEE` by name. Either
   installs on its own.
3. Open the project's Settings screen and press **Set up this gateway**.

That's the install, and it starts from nothing. The button creates its own **database
connection** — SQLite, named after the project, at `${data}/OEE.db` or `${data}/KPI.db`,
so no server and no credentials — then
the tag provider, historian, simulator and its programme, tags, UDT types, tables, shift
roster and demo history. Nothing has to exist on the gateway first. It only creates what
is missing, so pressing it twice is safe.

Pressing it again is also how you take a fix. Import a newer release over the top with
**Allow Overwrite**, wait a second or two for the open page to refresh (only the current
page's header button is then coloured), press **Set up this gateway**, and anything the
new version knows how to repair — a database connection made by an older release, say — is
brought up to date in place. Your notes, shifts, rates, dashboards and history stay. If
Setup ends by asking for a gateway restart, do it once: the tags were set up by a release
whose scripts run twice until then. Setup and Check, in both projects, keep asking until
it is done.

**Allow Overwrite replaces the project, its Project Properties included.** The zips carry
the stock ones: identity provider `default`, no default database, no default tag provider.
If you changed yours, or edited a screen, note it first and set it again afterwards.

Two things it will not do. It won't repoint a gateway scripting project already set to
something else. And if a connection under the project's own name is already there and is *not*
SQLite, it stops on that step having created nothing — the schema is SQLite DDL, so
building on someone else's Postgres would half-create a schema rather than fail. Rename
or remove that connection and press **Set up this gateway** again.

Every gateway object the button creates, reads and refuses to touch is listed in
[docs/WHAT-SETUP-DOES.md](docs/WHAT-SETUP-DOES.md), along with how to remove all
of it. Worth reading before pressing it on a gateway that matters.

### Themes

Settings → **Appearance** picks the theme for your session. The dropdown lists
Ignition's six, then every custom theme the gateway actually carries, read from its
own config resources — install a theme and it appears without the projects changing.
The shipped default is `dark-cool`, the stock theme closest to the palette this port
started from. To change what everyone gets rather than just your session, set the
project's theme in the Designer under Project Properties.

Chart **series** colours stay put across themes on purpose: a pen that changes hue
between two screens stops being recognisable, and these read on a light and a dark
ground alike.

If you use the Gaskony custom theme packs, these projects need **v1.5.1 or newer** of
them — earlier versions leave inputs and dropdowns with no visible border. Ignition's
own six themes are unaffected and need nothing.

---

## It runs on Ignition Edge too

Both projects ship a second zip built for **Ignition Edge**, which has no
database connectivity of any kind. The screens are the same ones: OEE's records
and KPI's dashboards are kept in the gateway's own data directory instead of in
SQL, and KPI's tag history is seeded through `system.historian` rather than by
writing the historian's tables.

The install differs in two ways there — Edge refuses a project import, and one
gateway setting has to change before any Perspective session will open at all.
**[docs/EDGE.md](docs/EDGE.md)** covers both, and what the two builds do and do
not share.

## What "AU" changes

The OEE engine, UDT structure and screen designs are the original's. What changed:

- **A one-click install.** The original is a set of resources you assemble by hand;
  here it's the Setup button above, which reports each step and is also exposed as a
  WebDev endpoint for scripting.
- **The pages laid out to fit** a laptop first — 1366×640 without scrolling, then up to
  1920×1080 — with a trimmed header and reformatted Production Summary tables.
- **Theme-driven colour.** The original paints a fixed dark palette; here every colour
  but the chart series resolves from the gateway's Perspective theme, so Ignition's
  own six and any custom theme all work. A `color-scheme` declaration comes with it,
  so Chrome's auto dark mode stops repainting the chart SVGs white — written against
  `html` rather than `:root`, so a theme's own declaration still wins.
- **Metric converted at source**, so tag metadata, axes, legends and history agree —
  a display-time conversion leaves the stored unit showing.
- **DD/MM/YYYY and 24-hour time**, including the chart components' own formats. Line
  View ticks follow the interval, or the length of the period chosen; Power Charts keep `Auto`, since the user
  drives their range.
- **3 × 8h shifts** (22:00 / 06:00 / 14:00) on all seven lines, with history to match.
- **A rolling realtime window** — 24 hours by hour, 7 days by shift, 30 days by day —
  so the screens are populated whatever hour you open them.
- **A flat tag layout**, `[Launchpad]OEE/…`, and history paths derived from the
  gateway's system name rather than baked in.

## Changing it

`./package.sh` builds the four zips into `dist/`; it runs from a checkout of the author's
workspace, whose shared build script it uses. [docs/TESTING.md](docs/TESTING.md) lists every
action the two projects offer, the test that covers it, and how to run them on a throwaway
gateway. [docs/DESIGN-NOTES.md](docs/DESIGN-NOTES.md) explains the script library.

## Use it however you like

Take it, run it, change it, ship it. No permission needed, no strings.

**It is not maintained and comes with no support** — published because it may be useful,
not as a product. Fork it and make it yours.

## Licence and attribution

The Launchpad projects are published by **Inductive Automation** on the
[Ignition Exchange](https://inductiveautomation.com/exchange/); the original views,
scripts and tag structures are theirs, and are **not redistributed here** — get them
from the Exchange.

These are delivered as two ordinary project exports rather than as Exchange
resources, and are not published on the Exchange.

The Apache-2.0 licence in [LICENSE](LICENSE) covers the changed and added work in this
repository, not Inductive Automation's underlying work. Ignition, Perspective and
Launchpad are their trademarks; this project is not affiliated with or endorsed by them.
