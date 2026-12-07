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

**The GPU had no driver anyone could use.** There has never been a public driver for the SGX545. What shipped on these boxes was Imagination's DDK as Control4 received it: a closed 32-bit userspace against a private kernel module that never moved past **Linux 3.16**, capped at **OpenGL ES 2.0**. None of it builds against a current kernel, so putting 7.1.8 on the box costs you the GPU entirely.

So it was rebuilt, open at every layer: a DRM kernel driver with GEM, `drm_gpuvm` and a `drm_sched` job queue; firmware for the GPU's own USSE processor, written in USSE assembly using an assembler built for the purpose because none existed; and a Mesa gallium driver carrying its own NIR to USSE shader compiler.

The result is 64-bit, runs on a current kernel, and goes well past the cap the DDK set: **OpenGL ES 3.0 and OpenGL 3.1** on silicon from 2012, passing more dEQP-GLES2 tests than the vendor stack ever did and with zero GPU hangs. That work outgrew openHC and became [powervr_sgx](/work/powervr-sgx).

**A blown secure-boot fuse did not stop it.** The EA-3 ships with its fuse burned, which is supposed to end the conversation. It boots an unsigned, self-built kernel from eMMC and survives a power cycle.

**A deleted SoC, rebuilt from the commit that deleted it.** Mainline dropped TI DaVinci DM355 support in 6.2, in a commit titled "ARM: remove unused davinci board & drivers". Bringing it back took four patches, reconstructed from the files that commit removed and from the da850 drivers that survived it:

- the PSC and PLL clock drivers, given device-tree init they never had
- the AINTC interrupt controller, which the DM355 uses instead of the cp-intc everything else moved to, with a device-tree binding that never existed upstream
- a minimal SoC machine so `ARCH_DAVINCI_DM355` can coexist with da850
- a `dm355.dtsi` and a board DTS, with the timer on a fixed 24 MHz reference and an `ns16550a` console whose clock was confirmed against the live 2.6.28 unit rather than guessed

All four apply in sequence and link a 7.2 MB zImage on `multi_v5` with zero undefined references. The board boots on it, and its FPGA loads itself from the unit's own NAND at startup to drive four RS-232 ports and eight IR outputs.

The rest of the port hits the same era gap from the other side: the kernel links no libgcc, so an ARMv5 driver cannot use an ordinary 64-bit division and every one goes through `div_u64`.

## What a rescued box does

Every board runs the same openHC image and the same services. What differs is the hardware underneath, and no two of these are alike.

| Controller | SoC | IR jacks | Relays | Contacts | Audio | Network |
| --- | --- | --- | --- | --- | --- | --- |
| EA-1 | Atom CE5310 | 4 | none | none | ADAU1451 DSP | e1000, Atheros Wi-Fi |
| EA-3 | Atom CE5310 | 6 | 1 | 1 | ADAU1451 DSP, AK4621EF codec | e1000 plus a 2-port BCM53125 switch, no Wi-Fi |
| EA-5 | Atom CE53xx | 8 | 4 | 4 | Two ADAU1451 DSPs behind a Spartan-6 FPGA, two AK4490 DACs, an AK5388 | e1000 plus a 5-port switch |
| HC-800 | Atom D525 | 6 | 4 | 4 | Intel HD audio | RTL8168, USB Wi-Fi |
| HC-250 | OMAP36xx A8 | 4 | 1 | 1 | TPS65950, HDMI | LAN9220, Wi-Fi station only |
| CA-1 | i.MX6SL A9 | none | none | none | none, headless | FEC, Wi-Fi |

Every one of them carries a Zigbee radio. The EA family reaches it over USB, everything else over an on-chip UART. None of them ship with Z-Wave: the CA-1 takes a module for it, and the rest take a USB dongle.

## Reprogramming the microcontroller in circuit

On every board except the CA-1, the interesting IO does not belong to the SoC. The IR blasters, the relays, the contact inputs and most of the serial ports hang off a companion TI microcontroller. None of them appear as a `/dev/ttyS*`, so without that part you have a Linux box with no infrared, no relays and no contacts.

**It took a week to discover the link runs at 460800 baud.** The vendor firmware image contains the constant `115200` nineteen times, sitting right after the UART base addresses, which reads like proof. It is not: those are the bauds of the microcontroller's own user serial ports. At 115200 the part is completely silent. It answers neither the application protocol nor the bootloader, and silence is exactly what dead or unpopulated hardware looks like. The reason it is silence rather than garbage is that the bootloader autobauds, so a host at the wrong speed never syncs at all and gets nothing back.

**It can be reflashed in place, with no programmer and no opening the case.** Pulsing a reset GPIO drops the part into TI's serial bootloader. An autobaud knock of two `0x55` bytes gets `0xCC` back, and from there it takes PING, GET_STATUS, flash writes and a RUN command that jumps to the application at `0x1000`. The part is a TM4C1231D5PM with 64 KB of flash: the first 4 KB is the bootloader and is never written, so a bad application image is always recoverable by pulling reset again. That is what makes it safe to put openHC's own IO firmware on these boards rather than only driving Control4's.

The reset has to be pulsed with the driver unbound, or the contact poll's next frame reaches the bootloader before the knock does and the part goes quiet until another reset.

**Nothing was taken on faith.** Infrared transmit was confirmed by putting a learner on a live jack and watching it emit at 38 kHz, receive by decoding a real NEC remote, and the contacts were measured in both directions rather than read off a register description.

What binds it is the part I am most pleased with. The microcontroller is a serdev device the kernel claims at boot, not something userspace opens afterwards. On the EA boards that is a `control4,io-mcu` child of uart1 in the board device tree. On the HC-800 the same UART belongs to the BIOS, so it is described to ACPI instead, as a `PRP0001` device in an SSDT prepended to the initrd. A device-tree description would have bound there too, and it was rejected: the port it produces is polled too slowly to carry infrared.

## Thirty-one patches and three bootloaders

Getting a current kernel onto this hardware took thirty-one kernel patches: twenty shared across the EA family, the rest specific to the IO Extender, the HC-250 and the HC-800. Three unrelated bootloaders had to be convinced to run an unsigned, self-built kernel, by three different routes, none of which involved a signature.

The HC-800 is the exception that makes the rest look hard. Its serial ports are ordinary 8250 UARTs, its BIOS verifies nothing, and it needs two patches.

No vendor code is redistributed. Interfaces were learned by reading lawfully-owned units and Control4's published GPL sources, and the implementations are mine. MIT licensed, and not affiliated with or endorsed by Control4 or Snap One.
