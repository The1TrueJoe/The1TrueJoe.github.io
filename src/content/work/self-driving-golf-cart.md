---
title: Self-Driving Golf Cart
order: 3
category: Robotics
status: shipped
summary: A production golf cart turned into an autonomous vehicle platform. Every control is mechanical from the factory, so steering, braking and the throttle all had to become electrical before a line of autonomy code could matter. Custom ECU on a CAN bus, a Jetson carrier board, LiDAR at both ends.
lede: A production golf cart turned into an autonomous vehicle platform, from the actuators up.
tags:
  - C++
  - Python
  - ROS
  - Nvidia Jetson
  - OpenCV
  - Altium
  - CAN Bus
image: /assets/images/golf-cart-stock.webp
imageAlt: The stock Par Car golf cart on a trailer before any of the work started
imageCaption: What we started with. A stock Par Car, entirely mechanical.
draft: false
---

A production golf cart is a good research vehicle for exactly the reason it is a bad one: everything on it is mechanical. There is no bus to join and nothing to send a message to. The steering is a rack and a wheel, the brake is a rod and a pedal, and the throttle is a potentiometer under your foot wired to a Curtis speed controller.

So the first year was not autonomy. It was turning a cart into something a computer could drive at all.

## The ECU

Everything the vehicle does goes through one board: a custom ECU that owns the actuators, the lights and the vehicle's CAN bus. It carries the steering and brake motor drivers, six relays, GPS, an SD card for logs, and terminal blocks for every sensor the cart grew.

![The custom ECU board: CAN transceivers, five ethernet jacks, six relays, GPS, and terminal blocks for the pedal, brake pot, steering angle and wheel encoder](/assets/images/golf-cart-ecu.webp)

Each subsystem had to be solved on its own terms before the bus could abstract it away.

| Control | Stock | What replaced it |
| --- | --- | --- |
| Steering | Rack and pinion, driver only | A motor with a linear actuator and a position potentiometer, plus a steering wheel encoder so the system can tell when a human takes over |
| Braking | Pedal and rod | A brake motor with potentiometer feedback, commanded by power and position |
| Throttle | Pedal potentiometer into a Curtis controller | A digital potentiometer in the pedal's place |
| Direction | Forward and reverse switch | A relay pair on the bus, with the current direction readable |
| Lights, horn, signals | Dash switches | Relay-driven, each one individually commandable and readable back |

## Taking over the pedal

The throttle is the part I am happiest with. The cart's Curtis speed controller expects a potentiometer wiper voltage from the accelerator pedal, and it is not interested in anything else.

Rather than replace the controller, the ECU replaces the pedal. A digital potentiometer sits where the pedal's wiper was, so the controller sees exactly the signal it has always seen and never learns that a computer is driving. The bus can set the wiper position outright, nudge it up or down a step at a time, read back where it is, read the real pedal, and switch between feeding the controller directly and passing the human's pedal straight through.

That last part matters more than it sounds. A driver has to be able to take the cart back, and the handover is a bus message rather than a wrestling match.

## What is on the bus

The vehicle runs its own network alongside the CAN bus, with the compute, the sensors and a remote link all on it.

| Node | Job |
| --- | --- |
| Drive computer | The Jetson and the autonomy stack |
| Front LiDAR | Obstacle detection ahead |
| Rear LiDAR | Coverage behind the vehicle |
| RC access point | Remote link for teleoperation and development |
| ECU | Actuators, lights and sensor feedback over CAN |

The Jetson sits on a carrier board designed for the cart, with multi-channel analog video capture and ADC interfacing, so the cameras feed the compute module directly instead of going through off-the-shelf adapters.

## Perception

The vision pipeline runs on ROS and does three jobs: lane tracking, obstacle detection and traffic sign recognition. C++ where the loop rate mattered and Python where iteration speed did.

## Handing it over

I founded the project at the South Carolina Governor's School and led it across two cycles, through three revisions of the hardware between 2022 and 2024. Alongside the boards I mentored more than twenty students and set up a curriculum for autonomous systems development, so the platform kept moving after its original team left.
