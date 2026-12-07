---
title: openHC
order: 2
category: Firmware
status: wip
summary: Open, kernel-up firmware for Control4 home controllers. A modern Linux kernel and root filesystem built from source, running on eleven board profiles across five unrelated machines the vendor shipped locked, six of them proven on real silicon.
lede: Open, kernel-up firmware for Control4 controllers. A modern Linux kernel and root filesystem, built from source, running on hardware the vendor shipped locked. This is the firmware, and the full account of how each box was opened.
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

Control4 controllers are well-built Linux machines that stop being useful the moment the vendor decides they are old. The silicon is fine. Intel CE5310, Atom D525, i.MX6 SoloLite, TI DaVinci DM355, TI OMAP3630, and none of it is the reason a working box becomes e-waste.

openHC replaces the stack from the kernel up: a current Linux kernel and a root filesystem built from source, on the controller you already own. Six of them boot it and keep booting it after a power cut.

## Five computers in identical cases

The controller line looks like a product family. It is not. Behind the matching black plastic are five unrelated machines, and getting into each one was a different problem.

| Machine | SoC | How it opens |
| --- | --- | --- |
| EA-1, EA-3, EA-5 | Intel Atom CE5310 | Intel's CEFDK boots from SPI-NOR with the kernel in a raw eMMC container. The secure-boot fuse is blown. It is taken over anyway, through the vendor's own autoscript |
| HC-800 | Atom D525 | Not embedded at all. A Lite-On motherboard, an AMI BIOS and GRUB 0.97 reading a plain text `menu.lst`. Nothing signed, and not one kernel patch needed |
| CA-1 | i.MX6 SoloLite | Stock U-Boot, console password-locked, High Assurance Boot open. The way in is a `boot.scr` the vendor's own `bootcmd` already looks for |
| IO Extender V1 | TI DaVinci DM355 | An ARMv5 SoC that mainline deleted in 6.2. Four files were resurrected out of git history to bring the platform back |
| HC-250 | TI OMAP3630 | Installs to the SD card inside the case and boots through the stock bootloader |

## The parts that were supposed to be impossible

**A blown secure-boot fuse did not stop it.** The EA-3 ships with its fuse burned, which is meant to be the end of the conversation. It runs an unsigned, self-built kernel from eMMC and survives a power cycle.

**A dead SoC came back.** The IO Extender's DM355 was removed from mainline in 6.2. Restoring four files from history put it on a current kernel, and its FPGA now loads itself at boot to drive four RS-232 ports and eight IR outputs, each verified against real hardware rather than assumed.

**The GPU everyone said was unusable now runs OpenGL.** The EA family's PowerVR SGX545 had no open driver and prevailing wisdom said it would never have one. That turned into [powervr_sgx](/work/powervr-sgx), a complete open graphics stack that now outperforms Intel's own.

**Eight boards used to be one.** Until September 2026 only the HC-800 produced an image at all. Each of the others failed differently: a board-name mismatch, a missing linker entry, a 64-bit atomic ARMv5 does not have, three absent `board.env` files, a `set -e` misfire, a driver mirrored onto boards with no such hardware, and a 64-bit divide needing a libgcc helper the kernel never links. All of it was invisible while CI built a single board.

## What the boxes do now

Eleven board profiles build and six are proven on real silicon, running openHC's own services rather than Control4's.

| Controller | What it drives |
| --- | --- |
| EA-3 | Persistent boot from eMMC, ethernet, SSH, Zigbee NCP answering |
| HC-250 | Analog and HDMI audio with AirPlay 2 and Spotify per output, Zigbee on EmberZNet, splash on HDMI |
| IO Extender | Relays, contacts, four RS-232 ports, eight IR outputs, status and link LEDs |
| HC-800 | Relays, contacts, six named IR devices, all six front LEDs |
| CA-1 | Rust dashboard with captive-portal Wi-Fi setup |
| EA-1 | Netboots to a shell with Wi-Fi and SSH up |

A Rust workspace supplies the on-device services. `ohc-webd` serves the dashboard and `ohc-portal` handles first-boot setup. The whole image builds in Docker with one command, and nothing is installed on the host but Docker and Python.

Every board keeps a documented path back to Control4's own firmware, and three failed boots fall back to stock on their own. Nothing here is a one-way door.

No vendor code is redistributed. Interfaces were learned by reading lawfully-owned units and Control4's published GPL sources, and the implementations are mine. MIT licensed, and not affiliated with or endorsed by Control4 or Snap One.
