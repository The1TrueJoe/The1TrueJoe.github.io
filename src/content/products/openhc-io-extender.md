---
title: openHC IO Extender
shortName: IO Extender
category: boards
order: 3
kicker: openHC
blurb: Eight relays and eight contact inputs, reverse-engineered and driven from openHC rather than from a Control4 director you no longer have.
featured: true
stockLabel: Built to order
imageAlt: An openHC IO Extender with the relay bank visible
variants:
  - label: Board only
    price: 119
    soldOut: false
specs:
  - k: SoC
    v: TI DM355
  - k: Relays
    v: 8× dry contact
  - k: Inputs
    v: 8× contact sense
  - k: Restore
    v: Documented, via bootloader
  - k: Licence
    v: MIT
compare:
  - k: SoC
    v: "TI DM355"
  - k: Zones
    v: "—"
  - k: Ports
    v: "8 relay, 8 input"
  - k: Restore
    v: "Bootloader"
  - k: Home Assistant
    v: "Via MQTT"
draft: false
---

## What you get

An IO Extender with openHC on it and the relay map documented, so the outputs are addressable from MQTT the moment it boots. Working out what the relays were wired to was most of the effort here; you get the result rather than the reverse engineering.
