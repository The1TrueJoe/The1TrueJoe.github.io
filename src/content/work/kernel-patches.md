---
title: Kernel patches
order: 4
category: Upstream
status: wip
summary: "Drivers and fixes that fell out of making old hardware work, sent upstream rather than carried as local patches. Intel's CE4100 ethernet moved onto phylink, a division by zero that had sat in an LED driver since the day it was added, a rheostat nobody had taught IIO to read. {{queued}} of {{total}} are already in a maintainer's tree."
lede: Every patch I have sent to the Linux kernel, and where each one stands.
cta: Browse the patches →
tags:
  - Linux Kernel
  - C
  - Upstream
draft: false
---

This entry supplies the Selected Work row only. `/work/kernel-patches` is a real
route (`src/pages/work/kernel-patches.astro`), which takes precedence over the
Markdown one, so nothing below is rendered.
