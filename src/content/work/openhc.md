---
title: openHC
order: 2
category: Firmware
status: wip
summary: Thousand-dollar home automation controllers, abandoned on kernels as old as 2.6.28, brought up to a 2026 Linux kernel with proper patches. Five unrelated machines, six of them running it today, and a GPU now doing things it was never meant to do.
lede: Thousand-dollar proprietary controllers, stuck on ancient kernels, turned back into useful Linux machines.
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

A Control4 controller costs north of a thousand dollars and is a perfectly good Linux computer. Then the vendor decides it is old, the updates stop, and it is stuck on whatever kernel it shipped with. Across the line that means anything from **2.6.28 to 3.16**, some of it approaching two decades old.

None of that is the hardware's fault. openHC puts **Linux 7.1.8** on these boxes, built from source with real kernel patches rather than a vendor fork, and leaves them as general-purpose machines that happen to have relays, IR blasters and Zigbee radios attached.

## Five computers in identical cases

The controller line looks like a product family. It is not. Behind the matching black plastic are five unrelated machines, and getting into each one was its own problem.

| Machine | SoC | How it opens |
| --- | --- | --- |
| EA-1, EA-3, EA-5 | Intel Atom CE5310 | Intel's CEFDK boots from SPI-NOR with the kernel in a raw eMMC container. The secure-boot fuse is blown. It is taken over anyway, through the vendor's own autoscript |
| HC-800 | Atom D525 | Not embedded at all. A Lite-On motherboard, an AMI BIOS and GRUB 0.97 reading a plain text `menu.lst`. Nothing signed, and not one kernel patch needed |
| CA-1 | i.MX6 SoloLite | Stock U-Boot, console password-locked, High Assurance Boot open. The way in is a `boot.scr` the vendor's own `bootcmd` already looks for |
| IO Extender V1 | TI DaVinci DM355 | An ARMv5 SoC that mainline deleted in 6.2. Four files were resurrected out of git history to bring the platform back |
| HC-250 | TI OMAP3630 | Installs to the SD card inside the case and boots through the stock bootloader |

## Doing things the hardware was never sold to do

**The GPU is the best example.** The EA family's PowerVR SGX545 existed to draw a set-top menu, and had no open driver. It now runs OpenGL and plays Minecraft on a fully open stack that outperforms Intel's own closed driver. That work grew into its own project, [powervr_sgx](/work/powervr-sgx).

**A blown secure-boot fuse did not stop it.** The EA-3 ships with its fuse burned, which is supposed to end the conversation. It boots an unsigned, self-built kernel from eMMC and survives a power cycle.

**A deleted SoC came back.** The IO Extender's DM355 was dropped from mainline in 6.2. Four files restored from git history put it on a current kernel, and its FPGA now loads itself at boot to drive four RS-232 ports and eight IR outputs, every one verified against real hardware.

**One board used to build, now eleven do.** Until September 2026 only the HC-800 produced an image. The others each failed differently: a board-name mismatch, a missing linker entry, a 64-bit atomic ARMv5 does not have, three absent `board.env` files, a `set -e` misfire, a driver mirrored onto boards with no such hardware, and a 64-bit divide needing a libgcc helper the kernel never links. All invisible while CI built a single board.

## What a rescued box does

Six are proven on real silicon, running openHC's own services instead of Control4's.

| Controller | What it drives |
| --- | --- |
| EA-3 | Persistent boot from eMMC, ethernet, SSH, Zigbee NCP answering |
| HC-250 | Analog and HDMI audio with AirPlay 2 and Spotify per output, Zigbee on EmberZNet, splash on HDMI |
| IO Extender | Relays, contacts, four RS-232 ports, eight IR outputs, status and link LEDs |
| HC-800 | Relays, contacts, six named IR devices, all six front LEDs |
| CA-1 | Rust dashboard with captive-portal Wi-Fi setup |
| EA-1 | Netboots to a shell with Wi-Fi and SSH up |

A Rust workspace supplies the on-device services: `ohc-webd` for the dashboard, `ohc-portal` for first-boot setup. The whole image builds in Docker with one command, with nothing on the host but Docker and Python.

No vendor code is redistributed. Interfaces were learned by reading lawfully-owned units and Control4's published GPL sources, and the implementations are mine. MIT licensed, and not affiliated with or endorsed by Control4 or Snap One.
