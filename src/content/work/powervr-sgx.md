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

The PowerVR SGX545 sits in a lot of 2012-era machines. Intel's Cedarview Atoms, sold as GMA 3600 and 3650, cover the N2600, N2800, D2500, D2550 and D2700. The Atom CE5300 turns up in set-top boxes and home controllers.

There has never been a public driver for any of it. What shipped was Imagination's DDK: a closed 32-bit userspace against a private kernel module that never moved past **Linux 3.16**, and it topped out at **OpenGL ES 2.0**. None of that builds against a current kernel, so on anything modern these machines draw their entire desktop on the CPU.

I am building the whole stack in the open instead, and holding it to upstream standards. Every hardware fact the code relies on gets written up in the documentation first, with how it was established, and confirmed on a real board before anything is built on top of it.

![Minecraft 1.7.10 on an Atom CE5300, read back from the GPU. Open stack end to end.](/assets/images/powervr-sgx-minecraft.webp)

## The stack

Four layers, and no blob at any of them, including the firmware that runs on the GPU itself.

| Layer | What it is |
| --- | --- |
| Mesa `sgx` driver | A gallium driver with its own NIR to USSE shader compiler, carried as a patch series against Mesa 26.2.5 |
| `powervr_sgx` | A DRM kernel driver: GEM, `drm_gpuvm`, a `drm_sched` job queue, runtime PM and GPU recovery |
| Microkernel | Firmware for the GPU's own USSE processor, written in USSE assembly with an assembler built for the purpose |
| Silicon | PowerVR SGX545, with the SGX530 and SGX531 in bring-up |

## What it supports

The DDK stopped at OpenGL ES 2.0, in a 32-bit userspace, on a kernel frozen at 3.16. For a decade that was the most anyone could get out of this hardware. The open stack is 64-bit, builds against a current kernel, and goes considerably further.

| Capability | State |
| --- | --- |
| OpenGL 2.1, GLSL 1.20 | Working, 64-bit and 32-bit, through GLX and EGL |
| OpenGL ES 2.0 | Working |
| OpenGL ES 3.0 | Working, past anything the vendor shipped |
| OpenGL 3.1 | Working, past anything the vendor shipped |
| Xorg desktop | Xfce on glamor, with a hung program recovered rather than taking the machine down |
| H.264 decode | Next: Cedarview's MSVDX through VA-API |

Every frame is checked against Intel's driver on the same board, side by side, before it counts as working. Matching a blob is a porting job. Going past one means the hardware has to be understood rather than imitated, which is why every register fact goes in the documentation with its evidence before any code depends on it.

![Minecraft's world-select screen rendered twice, the open driver on the left and Intel's closed driver on the right, pixel for pixel identical](/assets/images/powervr-sgx-vs-intel.webp)

![Six blend modes drawn twice: Intel's driver on the top row, the open driver on the bottom, matching in every case](/assets/images/powervr-sgx-blend-ab.webp)

## Benchmarks

Everything is measured against Intel's own Linux driver on the same board.

| Measure | This driver | Intel's |
| --- | --- | --- |
| dEQP-GLES2 passes | 16,587 | 16,566 |
| GPU hangs across that run | 0 | not measured |
| One render job, submit to finish | 315 µs, 1 interrupt | 344 µs, 3 interrupts |
| Doom 3 on an Atom N2600 | ~30 FPS | slower, under Windows |
| Binary blobs | 0 | kernel, firmware and userspace |

![dEQP-GLES2 failures by test group, comparing the first pass, the current driver and the stock DDK](/assets/images/powervr-sgx-deqp.webp)

## Where it runs

The SGX545 is no longer the only target. The kernel driver, the microkernel and the Mesa driver all carry over; what changes per chip is the detail each one needs.

| Silicon | Found in | State |
| --- | --- | --- |
| SGX545 | Intel Cedarview, Atom CE5300 | Working |
| SGX545 | Intel Clover Trail | Working, tested on an HP ElitePad 900 |
| SGX530, SGX531 | TI OMAP3, AM335x | Bring-up |

## Getting it

It ships as signed Debian 13 packages from an apt repository, three commands on a Cedarview machine. Debian's own kernel and Mesa stay installed alongside, so the boot menu always has a way back.

MIT licensed, with the kernel driver under GPL-2.0. PowerVR is a trademark of Imagination Technologies, and this project is not affiliated with Imagination or Intel.
