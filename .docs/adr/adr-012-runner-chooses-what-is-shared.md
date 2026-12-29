# ADR 012: The runner chooses what a shared run contains

- **Status:** Accepted, only for images since [ADR 017](adr-017-cloud-api-without-shared-runs.md)
- **Decision date:** 2026-12-27
- **Record date:** 2026-12-27

## Context

[ADR 003](adr-003-phone-first-storage.md) and [ADR 008](adr-008-shared-runs-on-azure.md) say that the page of a shared run
leaves out the name, date, time and device. It always shows all figures, and the map if the route is long enough. The share image
has the same limits.

The owner wants runners to choose this themselves. Runs also get names, and runners who do not use the map must be able to
share too.

## Decision

- The runner chooses with eight switches what a shared image and a shared link contain. The same choice applies to both.
- **On at first:** date, name, map, distance, and moving time with moving pace. The map follows the setting in the app, so it
  is off for runners who do not use the map.
- **Off at first:** time of day, elevation, and total time with average pace.
- Draf remembers the choices for the next run, except the map, which follows the setting.
- **What is off is not in the link,** not even encrypted. The page cannot show or reveal it.
- **Without the map,** the link has the shape of the visible route and no coordinates: positions in a square, with north up, and
  without the scale or place.
- **Hide start and finish** stays, is on each time, and also applies to the shape.
- The device is still never shared. Encryption, the key in the link, the 7 days and the limits do not change.
- The encrypted data gets a new version. The page keeps showing links in the old version.

## Alternatives

- **Never share a name or date, as now:** protects most, but the owner wants the choice to be the runner's.
- **Name and date off at first:** protects runners who do not look at the switches. The owner chose on, because the runner sees
  the switches before sharing.
- **No route at all without the map:** nobody could recognize the shape, but the shared run would lose its character.
- **Coordinates in the link, with a page that hides them:** simpler, but anyone with the link could find the place.

## Consequences

- With the date on, a viewer knows on which day someone ran there. This is new, and it is on at first.
- A name that Draf gives, such as "Sunrise Run", tells roughly at what time of day the run started, also when the time of day is off.
- What is off can sometimes be worked out from the rest, such as the time from the distance and the pace.
- Someone who knows an area can recognize a route by its shape. With the distance, the shape could also be searched for on a
  map. Without the map, the place is therefore harder to find, but not impossible.
- An image can be spread and kept by anyone. Unlike a link, it cannot be removed.
- The privacy page must say what is on at first and that the runner chooses.
- Our server still cannot read a shared run.

## Supersession

This ADR replaces the rule in ADR 003 and ADR 008 that a shared run leaves out the name, date and time. The
rest of both ADRs stays.

## Sources

- The owner's answers in the interview of 2026-12-27.
