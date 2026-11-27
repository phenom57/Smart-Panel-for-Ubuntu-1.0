# Smart Panel

Smart Panel is a bottom bar for the GNOME desktop on Ubuntu 24.04. It shows a launcher, pinned applications, running applications, and a Show Desktop button. The GNOME top bar stays where it is.

This folder is the current save of the project, dated 27 November 2026. It runs on GNOME Shell 46 only. The GNOME metadata integer `version` is `2`. That number is not a release name.

Give this whole `SmartPanel` folder to someone else. They need `install.sh`, `uninstall.sh`, `README.md`, and the `src` directory. `PROJECT_CONTEXT.md` is for continuing the code in a new agent window. The older snapshot in `releases/smart-panel-v1.0.0/` is not the current code. Do not install that zip.

## Features

- A panel on the primary monitor, at the bottom by default. It can sit just under the top bar instead.
- A launcher on the left. The picture can be a skull, a bow, an original Spider-Man-style mask, or the normal application-grid icon. Clicking it opens the application grid.
- Pinned applications, followed by other applications that are running.
- A dot under each running application, and a stronger mark on the focused application. At most four dots are shown.
- A number badge. If the application reports its own count, that number is shown. Otherwise the badge shows notifications GNOME has not shown yet. Open windows are not counted. The badge can be red, blue, or green.
- A window list when an application has more than one window. Left-click the icon and pick the window to raise.
- Drag an application icon sideways to move it. Pinned applications keep that order. Drag a running application into the pinned group to pin it, or drag a pinned application past that group to unpin it.
- An optional clock on the right side of this panel. It is off by default. Turning it on does not remove the clock from the top bar.
- A Show Desktop button at the far right. The first click minimizes normal windows on every workspace. The second click restores the windows that click minimized.
- Hover zoom, click animation, and a preferences window.

The skull, bow, and mask pictures are original drawings stored in `src/icons/`. They are not Call of Duty artwork and not Marvel’s Spider-Man artwork.

## Supported systems

| Item | Support |
| --- | --- |
| Ubuntu | 24.04 |
| GNOME Shell | 46 only |
| Session used while building | X11 |
| Wayland | Not tested. Do not assume it works. |
| GNOME Shell 45, 47, or later | Not supported |

Dependencies that Ubuntu 24.04 already provides: GNOME Shell 46, GJS, GTK 4, and libadwaita. Installation also needs `python3` and `glib-compile-schemas` (package `libglib2.0-bin`).

## Install

From this folder:

```bash
chmod +x install.sh uninstall.sh
./install.sh
```

The script checks that GNOME Shell 46 is installed, copies `src/` into:

```text
~/.local/share/gnome-shell/extensions/smart-panel@sudhanshu.dev/
```

and compiles the settings schema. It replaces an older copy of this same extension only.

On X11, press Alt+F2, type `r`, and press Enter. On Wayland, log out and log back in. Then open Extensions, choose Installed, and turn Smart Panel on if it is off.

Check the result:

```bash
gnome-extensions info smart-panel@sudhanshu.dev
```

`scripts/install.sh` runs the same installer.

## Uninstall

```bash
./uninstall.sh
```

That disables Smart Panel and deletes only `smart-panel@sudhanshu.dev`. Other extensions stay. Preferences stay in dconf until you erase them:

```bash
dconf reset -f /org/gnome/shell/extensions/smart-panel/
```

Restart GNOME Shell after removal so the bar disappears. `scripts/uninstall.sh` runs the same uninstaller.

## Settings

Open Extensions, select Smart Panel, and choose the settings button. Changes apply immediately after the Shell has loaded this version once.

| Setting | What it does | Default |
| --- | --- | --- |
| Position | Bottom, or top under the system bar | Bottom |
| Panel height | 32 to 96 pixels, before display scaling | 48 |
| Application icon size | 16 to 72 pixels | 32 |
| Launcher icon size | 16 to 72 pixels | 32 |
| Launcher icon | Skull, Bow, Spider-Man, or Application grid | Skull |
| Show clock | Clock on this panel only | Off |
| Show Desktop button | Minimize, then restore | On |
| Show badges | Count badge on application icons | On |
| Badge color | Red, blue, or green | Red |
| Enable animations | Motion when icons appear, leave, or bounce | On |
| Hover animations | Zoom and lift | On |
| Duration multiplier | Higher means slower. 0.25 to 3 | 1 |
| Hover zoom | 1 to 1.6 | 1.25 |

Pinned applications are the same favorites GNOME already uses. Right-click an icon to pin, unpin, open a new window, or quit. Middle-click opens a new window. Left-click opens the application, or minimizes it when that one window is already focused. If more than one window is open, left-click shows the window list.

## Continuing in a new agent window

Open this `SmartPanel` folder. Tell the agent to read `PROJECT_CONTEXT.md` before changing code. Develop in `src/`. Run `./install.sh`, then press Alt+F2, type `r`, and press Enter, so the desktop loads the change.

## Troubleshooting

**The extension does not appear in Extensions.**

GNOME Shell reads the extensions folder when it starts. Install the files, then press Alt+F2, type `r`, and press Enter on X11, or log out on Wayland. Reopen the Installed tab.

**Settings do nothing or the panel looks old.**

New code and new settings are loaded only when the Shell process restarts. Press Alt+F2, type `r`, and press Enter.

**The panel and Ubuntu Dock are both visible.**

Both can be enabled. Smart Panel shows a notification when Ubuntu Dock is also on. For one dock only:

```bash
gnome-extensions disable ubuntu-dock@ubuntu.com
```

**Enable says the extension does not exist.**

The running Shell has not scanned the new folder yet. Restart the Shell, then run `gnome-extensions enable smart-panel@sudhanshu.dev` again.

**The schema compiler fails.**

Install `libglib2.0-bin` and run the installer again. It compiles `schemas/` inside the installed extension. Do not ship `gschemas.compiled` inside `src/`.

**Badges stay at a small number.**

A badge is not an unread-mail count unless the application sends one. GNOME's notification list keeps only a few notifications per application, so a notification badge can stop at 3.

## Limitations

- GNOME Shell 46 on Ubuntu 24.04 is the only tested environment. Wayland was not tested.
- The panel is on the primary monitor only.
- Positions are bottom and top. Left and right are not available.
- Network, sound, battery, and the top-bar clock stay on the GNOME top bar.
- The badge shows a count only when the application reports one, or when GNOME still has an unshown notification for it. Many applications never send a count. The number of open windows is not shown on the badge.
- Show Desktop restores only the windows that click minimized. Windows that were already minimized stay minimized.
- There is no auto-hide, blur, or extra panel on a second monitor. The order of applications that are not pinned lasts until those applications close.
- No software license has been chosen. See `LICENSE`.

## Directory layout

```text
SmartPanel/
├── src/                         Current extension source
├── install.sh                   Installs src/ for the current user
├── uninstall.sh                 Removes only this extension
├── scripts/                     Wrappers that call the scripts above
├── README.md                    This file
├── PROJECT_CONTEXT.md           Notes for a new agent window
├── CHANGELOG.md
├── LICENSE
└── releases/smart-panel-v1.0.0/ Older snapshot. Do not install it.
```

The copy that the desktop actually runs, after installation, is:

```text
~/.local/share/gnome-shell/extensions/smart-panel@sudhanshu.dev/
```
