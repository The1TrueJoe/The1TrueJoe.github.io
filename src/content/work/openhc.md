---
title: openHC
order: 2
category: Firmware
status: wip
summary: Open, kernel-up firmware for Control4 home controllers — a modern Linux kernel and root filesystem built from source, running on eight boards across four unrelated machines that the vendor shipped locked.
lede: Open, kernel-up firmware for Control4 controllers — a modern Linux kernel and root filesystem, built from source, running on hardware the vendor shipped locked. This is the firmware, and the full account of how each box was opened.
tags:
  - Rust
  - Buildroot
  - Linux Kernel
  - Reverse Engineering
  - Docker
  - Control4
repo: https://github.com/The1TrueJoe/openHC
live: https://telaak.dev/openHC/
draft: false
---

## The problem with good hardware

Control4 controllers are well-built Linux machines that stop being useful the moment the vendor decides they are old. The silicon is fine — Intel CE5310, Atom D525, i.MX6 SoloLite, TI DaVinci DM355 — and none of it is the reason a working box becomes e-waste.

openHC replaces the stack from the kernel up: a current Linux kernel and a root filesystem built from source with Buildroot, on the controller you already own.

## Four machines in identical cases

The controller line looks like a product family. It isn't. Under the matching black cases are four unrelated computers with four unrelated boot chains, and each had to be opened on its own terms.

- **EA-1 / EA-3** — Intel Atom CE5310, i686, booting Intel's CEFDK out of SPI-NOR with the kernel in a raw eMMC container. A companion TM4C microcontroller owns the IR and serial jacks. The EA-3's secure-boot fuse is blown, and it has been taken over anyway.
- **HC-800** — not an embedded board at all, but a small x86 PC: a Lite-On motherboard, an AMI BIOS, an Atom D525 and GRUB 0.97 reading a plain-text `menu.lst`. Nothing in its boot chain is signed and it needs zero kernel patches.
- **CA-1** — Freescale i.MX6 SoloLite with stock U-Boot in SPI-NOR. High Assurance Boot is open, the console is password-locked, and the way in is a `boot.scr` the vendor's own `bootcmd` already looks for.
- **IO Extender V1** — TI DaVinci DM355, an ARMv5 SoC mainline deleted in 6.2. Four files were resurrected from git history to bring it back; it now boots Linux 7.1.8 with its relays, contacts, four RS-232 ports and eight IR outputs all working.

## Measured, inferred, or unproven

Almost every page of the documentation marks what was read off silicon, what was derived from vendor firmware, and what is still a guess. That distinction is the most valuable thing in the repository — a plausible-looking wrong number costs days. Where something is unverified, it says so.

No vendor code is redistributed. Interfaces were learned by reading lawfully-owned units and Control4's published GPL sources; the implementations are mine.

## An installer that refuses to guess

Flashing the wrong image at real hardware is the failure that ends the project for whoever tries it, so `ohc-flash` identifies the board before it will install anything, and `ohc-flash plan` prints what an install would do without doing it. The GUI is the same Rust engine behind a front end.

Every supported board also has a documented path back to stock — the factory-restore button on the EA family, deleting `boot.scr` on the CA-1, one line of GRUB config on the HC-800 — and the netboot loops used during bring-up write no flash at all. A firmware project that cannot be undone is one nobody should install.

## What is on the box

A Rust workspace supplies the on-device services: `ohc-webd` serves the dashboard, `ohc-portal` handles first-boot setup. The whole image builds in Docker — `make image BOARD=ea3-v2`, with nothing installed on the host but Docker and Python.

MIT licensed, and not affiliated with or endorsed by Control4 or Snap One.
