---
title: openHC EA-3
shortName: EA-3
category: boards
order: 1
kicker: openHC
blurb: A Control4 EA-3 sourced, opened, and reflashed with openHC — a current Linux kernel and a Buildroot root filesystem, on hardware the vendor stopped supporting.
featured: true
stockLabel: Built to order
imageAlt: An openHC EA-3 controller, lid off
variants:
  - label: Board only
    price: 149
    soldOut: false
  - label: Board + PSU + case
    price: 189
    soldOut: false
addon:
  label: Home Assistant pre-flashed
  note: Supervised Home Assistant on the board, set up and updated before it goes out
  price: 40
specs:
  - k: SoC
    v: Intel CE5310
  - k: Audio zones
    v: 4
  - k: Ports
    v: 2× USB, HDMI, Ethernet, IR out
  - k: Restore
    v: Factory-restore button, documented
  - k: Licence
    v: MIT
compare:
  - k: SoC
    v: "Intel CE5310"
  - k: Zones
    v: "4"
  - k: Ports
    v: "USB, HDMI, Ethernet"
  - k: Restore
    v: "Factory button"
  - k: Home Assistant
    v: "Add-on"
draft: false
---

## What you get

An EA-3 that boots openHC out of the box: a kernel built from current sources, a Buildroot root filesystem, and `ohc-webd` serving the dashboard on first power-up. Every unit is sourced second-hand, opened, inspected, reflashed and tested before it ships.

## Going back to stock

The EA family keeps its factory-restore button, and holding it does exactly what it always did. Nothing here is one-way.
