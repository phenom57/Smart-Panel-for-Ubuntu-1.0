# Changelog

## Unreleased

Saved on 27 November 2026 in this `SmartPanel` folder. The GNOME metadata integer `version` is still `2`.

- Launcher picture can be a skull, a bow, an original Spider-Man-style mask, or the application-grid icon. Choose it in the extension settings. The pictures are original SVG files in `src/icons/`.
- Badges use the count an application reports when that count is visible. Otherwise they use notifications GNOME has not shown yet. They do not show how many windows are open. The badge color can be red, blue, or green.
- Application icons can be dragged along the panel. Pinned order is saved with GNOME favorites. Dragging into or out of the pinned group pins or unpins that application.
- Left-clicking an application with more than one window opens a list of those windows. Choosing one raises that window.
- `install.sh` and `uninstall.sh` install and remove the current `src/` tree.

## 1.0.0

Stable local snapshot kept under `releases/smart-panel-v1.0.0/`. That zip does not contain the features above. Do not install it over the current source.

Included in 1.0.0:

- Bottom panel on the primary monitor, with an optional top position below the system top bar.
- Application launcher on the left, with the earlier tactical skull or the application-grid icon.
- Pinned favorites, then other running applications.
- Running dots, focus highlight, count badges, hover zoom, and click animations.
- Optional clock on the right side of this panel. It is off by default.
- Show Desktop button at the far right.
- Preferences window for layout, badges, and animations.
- GSettings schema `org.gnome.shell.extensions.smart-panel`.

Not included, then or now:

- System status indicators inside this panel. Network, sound, battery, and the top-bar clock stay on the GNOME top bar.
- Left or right panel positions, multiple monitors, auto-hide, and blur.
- A selected software license.
