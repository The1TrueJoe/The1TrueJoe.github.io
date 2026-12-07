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

**The GPU had no open driver, so I wrote the whole stack.** The EA family's PowerVR SGX545 existed to draw a set-top menu. Intel shipped a closed driver for it once and then stopped, which on a modern kernel leaves the machine drawing its desktop on the CPU. It now runs OpenGL with nothing proprietary at any layer: a DRM kernel driver with GEM, `drm_gpuvm` and a `drm_sched` job queue; firmware for the GPU's own USSE processor, written in USSE assembly using an assembler built for the purpose because none existed; and a Mesa gallium driver carrying its own NIR to USSE shader compiler.

It passes more dEQP-GLES2 tests than Intel's driver managed, with zero GPU hangs, and it clears the OpenGL ES 2.0 ceiling the blob set by running ES 3.0 and OpenGL 3.1 on silicon from 2012. That work outgrew openHC and became [powervr_sgx](/work/powervr-sgx).

**A blown secure-boot fuse did not stop it.** The EA-3 ships with its fuse burned, which is supposed to end the conversation. It boots an unsigned, self-built kernel from eMMC and survives a power cycle.

**A deleted SoC came back.** The IO Extender's DM355 was dropped from mainline in 6.2. Four files restored from git history put it on a current kernel, and its FPGA now loads itself at boot to drive four RS-232 ports and eight IR outputs, every one verified against real hardware.

**A deleted SoC, rebuilt from the commit that deleted it.** Mainline dropped TI DaVinci DM355 support in 6.2, in a commit titled "ARM: remove unused davinci board & drivers". Bringing it back took four patches, reconstructed from the files that commit removed and from the da850 drivers that survived it:

- the PSC and PLL clock drivers, given device-tree init they never had
- the AINTC interrupt controller, which the DM355 uses instead of the cp-intc everything else moved to, with a device-tree binding that never existed upstream
- a minimal SoC machine so `ARCH_DAVINCI_DM355` can coexist with da850
- a `dm355.dtsi` and a board DTS, with the timer on a fixed 24 MHz reference and an `ns16550a` console whose clock was confirmed against the live 2.6.28 unit rather than guessed

All four apply in sequence and link a 7.2 MB zImage on `multi_v5` with zero undefined references. The rest of the port runs into the same wall from the other side: the kernel links no libgcc, so an ARMv5 driver cannot use an ordinary 64-bit division and every one goes through `div_u64`.

## What a rescued box does

Every board runs the same openHC image and the same services. What differs is the hardware underneath, and no two of these are alike.

| Controller | SoC and storage | What is bolted to it |
| --- | --- | --- |
| EA-1 | Atom CE5310, 1.5 GB, 7.6 GB eMMC | 4 IR jacks, 2 combo RS-232, no relays or contacts. Atheros Wi-Fi, Zigbee over USB, an ADAU1451 audio DSP, HDMI off the PowerVR |
| EA-3 | Atom CE5310, 1.5 GB, 7.6 GB eMMC | A BCM53125 switch instead of Wi-Fi, 6 IR jacks, 3 combo RS-232, one relay and one contact, Z-Wave, line, coax and HDMI audio out |
| EA-5 | Atom CE53xx | The audio box: two ADAU1451 DSPs behind a Spartan-6 FPGA, two AK4490 DACs and an AK5388, 8 IR jacks, 4 relays, 4 contacts, a 5-port switch |
| HC-800 | Atom D525, 2 GB, 8 GB SATA SSD | Not embedded at all. Two cores, Intel graphics, 4 relays, 4 contacts, 6 IR jacks and two real host UARTs |
| HC-250 | OMAP36xx A8, 512 MB, NAND plus an interior SD | 4 IR jacks, one relay, one contact, Zigbee on an on-chip UART, Wi-Fi as a station only, analog audio and HDMI |
| CA-1 | i.MX6SL A9, 1 GB, eMMC plus SPI-NOR | The odd one out: headless, no IO microcontroller, no IR and no relays. One combo RS-232/485, Zigbee, Z-Wave and Wi-Fi |

## The microcontroller nobody documented

On every board except the CA-1, the interesting IO does not belong to the SoC at all. The IR blasters, the relays, the contact inputs and most of the serial ports hang off a companion TI microcontroller, speaking a protocol Control4 never published. None of those ports appear as a `/dev/ttyS*`. Without the protocol you have a Linux box with no infrared, no relays and no contacts.

Working it out meant going at it from both ends. The framing is DLE/STX, and the part can be brought up straight out of its own bootloader. Transmit was confirmed by putting a learner on a live jack and watching it emit at 38 kHz, receive by decoding a real NEC remote, and the contacts were measured in both directions rather than assumed from a register description.

Restarting it is its own puzzle. The TI bootloader will not acknowledge anything until it receives an autobaud knock, two `0x55` bytes, before any framed message. The reset line has to be pulsed with the driver unbound, or the contact poll's next frame arrives at the bootloader first and the part goes silent until another reset.

What binds it is the part I am most pleased with. The microcontroller is a serdev device claimed by the kernel at boot rather than something userspace attaches to afterwards. On the EA boards that is a `control4,io-mcu` child of uart1 in the board device tree. On the HC-800 the same UART belongs to the BIOS, so it is described to ACPI instead, as a `PRP0001` device in an SSDT prepended to the initrd. A device-tree description would have worked there too, and it was rejected: the resulting port is polled too slowly to carry infrared.

## Thirty-one patches and three bootloaders

Getting a current kernel onto this hardware took thirty-one kernel patches: twenty shared across the EA family, the rest specific to the IO Extender, the HC-250 and the HC-800. Three unrelated bootloaders had to be convinced to run an unsigned, self-built kernel, by three different routes, none of which involved a signature.

The HC-800 is the exception that makes the rest look hard. Its serial ports are ordinary 8250 UARTs, its BIOS verifies nothing, and it needs two patches.

No vendor code is redistributed. Interfaces were learned by reading lawfully-owned units and Control4's published GPL sources, and the implementations are mine. MIT licensed, and not affiliated with or endorsed by Control4 or Snap One.
