---
title: powervr_sgx
order: 1
category: Graphics
status: wip
summary: An open Linux graphics stack for Imagination's PowerVR SGX. A DRM kernel driver, a GPU microkernel written in USSE assembly, and a Mesa OpenGL driver. No binary blobs, faster than the vendor driver it replaces, and running OpenGL 3.1 on silicon Intel never took past ES 2.0.
lede: Open graphics for the PowerVR SGX. A DRM kernel driver, a GPU microkernel written in USSE assembly, and a Mesa OpenGL driver. Nothing from Intel or Imagination needed.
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
imageCaption: Minecraft 1.7.10 on an Atom CE5300, read back from the GPU. Open stack end to end.
repo: https://github.com/The1TrueJoe/powervr_sgx
live: https://telaak.dev/powervr_sgx/
draft: false
---

The PowerVR SGX545 sits in a lot of 2012-era machines. Intel's Cedarview Atoms, sold as GMA 3600 and 3650, cover the N2600, N2800, D2500, D2550 and D2700. The Atom CE5300 turns up in set-top boxes and home controllers. Intel shipped a closed driver for all of it once, then stopped. On a modern kernel every one of those machines draws its entire desktop on the CPU.

I am building the whole stack in the open instead, and holding it to upstream standards. Every hardware fact the code relies on gets written up in the documentation first, with how it was established, and confirmed on a real board before anything is built on top of it.

There are four layers and nothing proprietary at any of them. At the top sits a Mesa gallium driver with its own NIR to USSE shader compiler, carried as a patch series against Mesa 26.2.5. Under it, a DRM kernel driver: GEM, `drm_gpuvm`, a `drm_sched` job queue, runtime PM and GPU recovery. Under that, a microkernel running on the GPU's own USSE processor, written in USSE assembly with an assembler built for the purpose. Then the silicon.

![glxgears: three gears, red, green and blue, in an X11 window](/assets/images/powervr-sgx-glxgears.webp)

Intel's blob for the CE5300 never offered more than OpenGL ES 2.0. That was the ceiling the hardware shipped with, and for a decade it was the only ceiling anyone had. The open stack clears it: OpenGL ES 3.0 and OpenGL 3.1 both run on the same silicon, alongside OpenGL 2.1 with GLSL 1.20 in 64-bit and 32-bit programs, through GLX and EGL. A full Xorg desktop runs on glamor, with Xfce on the GPU and a hung program recovered rather than taking the machine down with it. Cedarview's MSVDX video block is next, for H.264 decode through VA-API.

Getting past the vendor on its own hardware is the part I did not expect to be the easy half. Writing a driver that matches a blob is a porting job. Writing one that does more than the blob ever did means the hardware has to be understood rather than imitated, which is why every register fact goes in the documentation with its evidence before any code depends on it.

![Minecraft 64-bit Java over GLX: underwater terrain with the HUD](/assets/images/powervr-sgx-minecraft-x64.webp)

The point was never that it exists. It has to be better than the thing it replaces, so everything is benchmarked against Intel's own Linux driver on the same board. It passes 16,587 dEQP-GLES2 tests with zero GPU hangs, where Intel's driver passes 16,566. One render job takes 315 µs from submit to finish on a single interrupt; Intel's takes 344 µs across three. Doom 3 runs at about 30 FPS on an Atom N2600 netbook, smoother there than under Intel's Windows driver. There are no binary blobs anywhere in the kernel, the firmware or user space.

![dEQP-GLES2 failures by test group, comparing the first pass, the current driver and the stock DDK](/assets/images/powervr-sgx-deqp.webp)

The SGX545 is no longer the only target. It runs on Intel's Clover Trail too, tested on an HP ElitePad 900, and the SGX530 and SGX531 are in bring-up on TI's OMAP3 and AM335x parts. The kernel driver, the microkernel and the Mesa driver all carry over. What changes per chip is the detail each one needs, and that is the work going in now.

It ships as signed Debian 13 packages from an apt repository. Three commands on Cedarview, amd64 with i386 beside it. Debian's own kernel and Mesa stay installed, so the boot menu always has a way back to a machine that works.

MIT licensed, with the kernel driver under GPL-2.0. PowerVR is a trademark of Imagination Technologies, and this project is not affiliated with Imagination or Intel.
