# Nimish Sabnis — Portfolio

Personal portfolio site. Built as a single-page HTML/CSS/JS site.

## Live site
https://nimish2910.github.io/

## Local
Open `index.html` in any browser.

## Stack
- Vanilla HTML + CSS + JS
- Inter / JetBrains Mono via Google Fonts
- No build step

## Bring-up Lab

The optional homepage lab loads its modules, styles and SVG board on entry. It runs
entirely in the browser. The command parser never executes shell commands, accepts
uploads or connects to hardware. State survives exit/re-entry while the page is
open; reloading the page starts a fresh case.

Serve locally (`python3 -m http.server 8000`) for JavaScript modules. Opening the
HTML via `file://` is insufficient for the optional lab.

### Board contract

BL-01 is fictional; component labels and voltages do not represent vendor parts.
USB supplies the independent 3.3 V MCU domain. MCU PB7 enables a sequencer for
1.2 V core, 1.8 V auxiliary and 3.3 V FPGA I/O rails. PB8 is read-only PGOOD;
PA5 is a user LED. The supervisor releases configuration reset only with valid
rails. Isolation prevents back-powering. Disabling the supply loses volatile FPGA
configuration and invalidates link/regression results.

The model samples deterministic settled voltages, with its 20 ms sequencing period
represented as one completed operation. Analog transients, noise, tolerance,
thermal effects, true binary compilation and vendor programming protocols are
outside scope. The SPI fixture represents 256 fixed echo frames at 1 MHz.
These deliberate model boundaries are also stated in the in-app Brief.

The defect is a low PB7 startup policy. Runtime writes can repair the current state;
a saved boot policy is required for a durable fix. Regression reboots the MCU,
checks readiness, reconfigures the FPGA, and verifies the link. Case completion
also requires observations of the disabled core rail and low enable pin.

Power sequencing/POR is a device-dependent concept; see the primary background
reference: https://docs.amd.com/r/en-US/ug570-ultrascale-configuration/Power-On-Reset.
The BL-01 values are explicitly our model's contract, not values copied from that
vendor guide. The SVG is an illustrative board overview; the Schematic view defines
its logical connections.

### Validation

Run `node --test tests/lab.test.mjs` (Node 18+). Tests cover prerequisites, invalid
commands, read-only GPIO, voltage/PGOOD consistency, power loss, volatile
configuration, runtime-only fixes, reboot persistence, and evidence requirements.

Browser checks should cover entry/exit, state retention, progressive hints,
command preparation and history, board zoom, inspection views, and case restart.
At desktop sizes the card height stays constant on entry. At <=700px it expands
vertically. Verify 320px through desktop widths and a short viewport representing
an open phone keyboard. Actual iOS/Android keyboard behavior needs device testing.
