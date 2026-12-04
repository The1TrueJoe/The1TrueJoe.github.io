---
title: powervr_sgx
order: 1
category: Graphics
status: wip
summary: An open Linux graphics stack for Imagination's PowerVR SGX — a DRM kernel driver, a GPU microkernel written in USSE assembly, and a Mesa OpenGL driver. No binary blobs, and faster than the vendor driver it replaces.
lede: Open graphics for the PowerVR SGX — a DRM kernel driver, a GPU microkernel written in USSE assembly, and a Mesa OpenGL driver. Nothing from Intel or Imagination needed.
tags:
  - C
  - Rust
  - Linux Kernel
  - Mesa
  - DRM
  - USSE Assembly
  - Reverse Engineering
image: /assets/images/powervr-sgx-minecraft.webp
imageAlt: "Minecraft drawn by the open driver on a CE5300 board: a jungle shore and the sea"
imageCaption: Minecraft 1.7.10 on an Atom CE5300, read back from the GPU — open stack end to end
repo: https://github.com/The1TrueJoe/powervr_sgx
live: https://telaak.dev/powervr_sgx/
draft: false
---

## Good hardware, left behind

The PowerVR SGX545 sits in a lot of 2012-era machines: Intel's Cedarview Atoms — the N2600, N2800, D2500, D2550 and D2700, sold as GMA 3600 and 3650 — and the Atom CE5300 buried in set-top boxes and home controllers. Intel shipped a closed driver for it once, then stopped. On a modern kernel every one of those machines draws its entire desktop on the CPU.

This is the whole stack, built in the open instead, and held to upstream standards. Every hardware fact the code relies on is written up in the documentation first, with how it was established, and confirmed on a real board before anything is built on top of it.

## Every layer, open

Four layers, top to bottom, with nothing proprietary at any of them:

- **Mesa's `sgx` driver** — a gallium driver with its own NIR-to-USSE shader compiler, carried as a patch series against Mesa 26.2.5.
- **`powervr_sgx`** — a DRM kernel driver: GEM, `drm_gpuvm`, a `drm_sched` job queue, runtime PM and GPU recovery.
- **The microkernel** — the firmware that runs on the GPU's own USSE processor, written in USSE assembly with an assembler built for the purpose.
- **The silicon** — SGX545 in Cedarview and the CE5300; the SGX530 in TI's OMAP3630 is next.

![glxgears: three gears, red, green and blue, in an X11 window](/assets/images/powervr-sgx-glxgears.webp)

## What runs on it

OpenGL 2.1 with GLSL 1.20, in both 64-bit and 32-bit programs, through GLX and EGL. OpenGL ES 2.0. A full Xorg desktop on glamor — Xfce running on the GPU, with a hung program recovered rather than taking the machine down with it.

OpenGL ES 3.0 and OpenGL 3.1 are going in feature by feature behind debug switches, and Cedarview's MSVDX video block is being brought up for H.264 decode through VA-API.

![Minecraft 64-bit Java over GLX: underwater terrain with the HUD](/assets/images/powervr-sgx-minecraft-x64.webp)

## Measured against the driver it replaces

The point of the project is not that it exists but that it is better, so everything is benchmarked against Intel's own Linux driver on the same board:

- **16,587 dEQP-GLES2 tests passed**, with zero GPU hangs. Intel's driver passes 16,566.
- **315 µs** for one render job, submit to finish, on a single interrupt. Intel's: 344 µs across three.
- **About 30 FPS in Doom 3** on an Atom N2600 netbook — smoother there than Intel's Windows driver.
- **Zero binary blobs** in the kernel, the firmware or user space.

![dEQP-GLES2 failures by test group, comparing the first pass, the current driver and the stock DDK](/assets/images/powervr-sgx-deqp.webp)

## Installable, and reversible

It ships as signed Debian 13 packages from an apt repository — three commands on Cedarview, amd64 with i386 beside it. Debian's own kernel and Mesa stay installed, so the boot menu always has a way back to a machine that works.

MIT licensed, with the kernel driver under GPL-2.0. PowerVR is a trademark of Imagination Technologies; this project is not affiliated with Imagination or Intel.
