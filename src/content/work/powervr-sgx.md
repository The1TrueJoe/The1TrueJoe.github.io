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

The first run of the suite was not close. Over the following week the gap closed, and the thing that closed it was not the GPU: it was the kernel flushing imported buffers it did not need to, and a ring too shallow to keep a frame in flight.

<div class="prose-chart"><svg viewBox="0 0 1000 330" xmlns="http://www.w3.org/2000/svg" role="img" width="100%" aria-label="Minecraft frame rate on the open stack rising from 6.1 to 13.6 frames per second, passing Intel's closed driver at 13.5">
<text x="16" y="20" font-size="14" font-weight="700" fill="#201e1d">Minecraft 1.7.10, EA-1, 720x480, standing</text>
<text x="16" y="36" font-size="12.5" fill="#605d5d">Frames per second on the open stack, as the gap closed</text>
<line x1="16" y1="272.0" x2="850" y2="272.0" stroke="#d7d3d3" stroke-width="1"/><text x="858" y="276.0" font-size="12" fill="#9b9797">0</text><line x1="16" y1="215.0" x2="850" y2="215.0" stroke="#d7d3d3" stroke-width="1"/><text x="858" y="219.0" font-size="12" fill="#9b9797">4</text><line x1="16" y1="158.0" x2="850" y2="158.0" stroke="#d7d3d3" stroke-width="1"/><text x="858" y="162.0" font-size="12" fill="#9b9797">8</text><line x1="16" y1="101.0" x2="850" y2="101.0" stroke="#d7d3d3" stroke-width="1"/><text x="858" y="105.0" font-size="12" fill="#9b9797">12</text><line x1="16" y1="44.0" x2="850" y2="44.0" stroke="#d7d3d3" stroke-width="1"/><text x="858" y="48.0" font-size="12" fill="#9b9797">16</text>
<line x1="16" y1="79.6" x2="850" y2="79.6" stroke="#201e1d" stroke-width="2" stroke-dasharray="7 5"/>
<text x="858" y="71.6" font-size="12.5" font-weight="700" fill="#201e1d">Intel's DDK</text>
<text x="858" y="88.6" font-size="12.5" fill="#605d5d">13.5</text>
<rect x="68.2" y="185.1" width="104.0" height="86.9" fill="#ec3013"/><text x="120.2" y="175.1" text-anchor="middle" font-size="19" font-weight="700" fill="#201e1d">6.1</text><text x="120.2" y="294.0" text-anchor="middle" font-size="12.5" fill="#605d5d">4 Nov</text><rect x="276.8" y="121.0" width="104.0" height="151.0" fill="#ec3013"/><text x="328.8" y="111.0" text-anchor="middle" font-size="19" font-weight="700" fill="#201e1d">10.6</text><text x="328.8" y="294.0" text-anchor="middle" font-size="12.5" fill="#605d5d">9 Nov</text><rect x="485.2" y="112.4" width="104.0" height="159.6" fill="#ec3013"/><text x="537.2" y="102.4" text-anchor="middle" font-size="19" font-weight="700" fill="#201e1d">11.2</text><text x="537.2" y="294.0" text-anchor="middle" font-size="12.5" fill="#605d5d">import flushes cut</text><rect x="693.8" y="78.2" width="104.0" height="193.8" fill="#ec3013"/><text x="745.8" y="68.2" text-anchor="middle" font-size="19" font-weight="700" fill="#201e1d">13.6</text><text x="745.8" y="294.0" text-anchor="middle" font-size="12.5" fill="#605d5d">four ring slots</text>
<line x1="16" y1="272" x2="850" y2="272" stroke="#201e1d" stroke-width="2"/>
</svg></div>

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
