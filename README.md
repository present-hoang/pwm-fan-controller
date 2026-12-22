# 12 V PWM Fan Speed Controller: interactive presentation

EE090IU Electronics Devices, Project #6. 17 slides, planned for 10 to 15 minutes.

## Start

Double-click `index.html`. It runs offline in Chrome, Edge, Safari or Firefox, with no server or installation.
Copy the whole folder when you move it to another computer, because the page needs `css`, `js` and `assets`.

## Controls

| Action | Input |
|---|---|
| Next | Right arrow, Down arrow, Space, Page Down, swipe left |
| Previous | Left arrow, Up arrow, Shift+Space, Page Up, swipe right |
| First or last slide | Home, End |
| Fullscreen | F |
| Slide overview | O (Escape closes it) |
| Open a slide directly | add `#/7` to the address |

The controls at the bottom fade out. Move the pointer to bring them back.

## Interactive slides

| Slide | What to do |
|---|---|
| 5 Architecture | Select a block, in the diagram or below it. Select it again to clear. |
| 6 PWM generation | Drag the RV1 dial and watch the duty cycle and the current path. |
| 8 Power stage | Switch Q1 on and off to compare the current paths. |
| 10 Waveforms | Choose the 25, 50, 75 or 100% dial position. |
| 12 PCB | Highlight one region of the board. |
| 13 Enclosure | Plays by itself in 2.6 seconds: the parts separate at once, then seven labels appear. Replay runs it again. |

## Suggested timing (about 13 minutes)

Slides 1 to 4: 2 min. Slides 5 to 8: 5 min. Slides 9 to 13: 4 min. Slides 14 to 17: 2 min.

## Files

- `index.html`: slide text and structure
- `css/theme.css` (colours, fonts), `css/slides.css` (layouts), `css/deck.css` (navigation)
- `js/slides.js` (charts, interactions), `js/schematic.js` (circuit drawings), `js/deck.js` (navigation), `js/sim-data.js` (simulation data)
- `assets/`: KiCad board render and bundled fonts (Inter and JetBrains Mono, with their licences)
