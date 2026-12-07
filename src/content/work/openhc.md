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

openHC replaces the stack from the kernel up: a current Linux kernel and a root filesystem built from source with Buildroot, on the controller you already own.

## Five machines in matching cases

The controller line looks like a product family. It is not. Under the identical black cases are five unrelated computers with five unrelated boot chains, and each one had to be opened on its own terms.

| Machine | SoC | The way in |
| --- | --- | --- |
| EA-1, EA-3, EA-5 | Intel Atom CE5310 | Intel CEFDK out of SPI-NOR, kernel in a raw eMMC container. The secure-boot fuse is blown and it is taken over anyway, through the CEFDK autoscript |
| HC-800 | Atom D525 | Not embedded at all: a Lite-On motherboard, an AMI BIOS and GRUB 0.97 reading a plain-text `menu.lst`. Nothing signed, zero kernel patches |
| CA-1 | i.MX6 SoloLite | Stock U-Boot in SPI-NOR with High Assurance Boot open. The console is password-locked, so the way in is a `boot.scr` the vendor's own `bootcmd` already looks for |
| IO Extender V1 | TI DaVinci DM355 | An ARMv5 SoC mainline deleted in 6.2. Four files were resurrected from git history to bring it back |
| HC-250 | TI OMAP3630 | Installs to the interior SD card and boots through stock U-Boot |

A companion microcontroller owns the IR and serial jacks on most of them. It is bound by firmware as a serdev device rather than attached from userspace, which on the HC-800 meant describing it to ACPI from an SSDT prepended to the initrd, because its UART belongs to the BIOS and a tree-described one would be polled too slowly for IR.

## What actually runs

Eleven board profiles build. Six have been proven on real silicon, and the difference between "builds" and "booted" is the only distinction that matters when you are about to write to a device.

| Board | Status | What that means |
| --- | --- | --- |
| ea1-v1 | Proven | Netboots Linux 7.1.8 to a shell, Wi-Fi and SSH up, Zigbee NCP answering |
| ea3-v2 | Proven | Persistent self-boot from eMMC, e1000 and SSH |
| ca1 | Proven | Boots from eMMC with the Rust dashboard and captive-portal Wi-Fi setup |
| ioxv1 | Proven | Installs to NAND over SSH. The FPGA loads itself at boot, giving four RS-232 ports and eight IR outputs, all verified against real hardware |
| hc250 | Proven | Installs to the interior SD card. Analog and HDMI audio with AirPlay 2 and Spotify per output, Zigbee on EmberZNet |
| hc800 | Proven | Persistently installed as a boot-once GRUB entry. Relays, contacts, six IR devices, six front LEDs |
| ea1-v2, ea1-v2-poe, ea3-v1, ea5-v1, ea5-v2 | Builds | Never booted. Described from Control4's GPL source and stock rootfs |

Until September 2026 only the HC-800 produced an image at all. The other boards each failed for a different reason: a board-name mismatch, a missing linker entry, a 64-bit atomic ARMv5 does not have, three absent `board.env` files, a `set -e` misfire, a driver mirrored onto boards with no such hardware, and a 64-bit divide needing a libgcc helper the kernel never links. Every one was invisible while CI built a single board.

## Nothing irreversible

Flashing the wrong image at real hardware is the failure that ends the project for whoever tries it. So `ohc-flash` identifies the board before it will install anything, and `ohc-flash plan` prints what an install would do without doing it.

> Every supported board has a documented path back to stock: the factory-restore button on the EA family, deleting `boot.scr` on the CA-1, one line of GRUB config on the HC-800. Three failed openHC boots fall back to stock on their own, and the netboot loops used during bring-up write no flash at all. A firmware project that cannot be undone is one nobody should install.

The HC-800's install is deliberately a boot-once: GRUB hands the default back to Control4 as openHC starts, so a panic, a watchdog reset or a power cut always returns to a system that answers SSH.

## Measured, inferred, or unproven

Almost every page of the documentation marks what was read off silicon, what was derived from vendor firmware, and what is still a guess. That distinction is the most valuable thing in the repository, because a plausible-looking wrong number costs days. Where something is unverified, it says so.

No vendor code is redistributed. Interfaces were learned by reading lawfully-owned units and Control4's published GPL sources, and the implementations are mine.

## What is on the box

A Rust workspace supplies the on-device services: `ohc-webd` serves the dashboard, `ohc-portal` handles first-boot setup. The whole image builds in Docker with `make image BOARD=ea3-v2`, and nothing is installed on the host but Docker and Python.

The EA family also runs GLES2 on its PowerVR SGX545, which prevailing wisdom said was impossible. That turned into [powervr_sgx](/work/powervr-sgx), a fully open graphics stack of its own.

MIT licensed, and not affiliated with or endorsed by Control4 or Snap One.
