#!/usr/bin/env bash
# Install the current Smart Panel source for the current user.
# Replaces only this extension's directory.
set -u

UUID="smart-panel@sudhanshu.dev"
SCRIPT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
if [ -d "$SCRIPT_DIR/src" ]; then
    ROOT="$SCRIPT_DIR"
else
    ROOT=$(cd "$SCRIPT_DIR/.." && pwd)
fi
SRC="$ROOT/src"

fail() {
    echo "Installation failed: $*" >&2
    exit 1
}

info() {
    echo "$*"
}

if ! command -v gnome-shell >/dev/null 2>&1; then
    fail "gnome-shell is not installed. Smart Panel needs GNOME Shell 46 (Ubuntu 24.04)."
fi

VERSION_LINE=$(gnome-shell --version 2>/dev/null || true)
case "$VERSION_LINE" in
    "GNOME Shell 46"*) ;;
    *)
        fail "This package was tested only on GNOME Shell 46. This computer reports: ${VERSION_LINE:-unknown}."
        ;;
esac

command -v glib-compile-schemas >/dev/null 2>&1 || fail "glib-compile-schemas is required. Install the libglib2.0-bin package."
command -v python3 >/dev/null 2>&1 || fail "python3 is required."
[ -f "$SRC/metadata.json" ] || fail "Source not found: $SRC/metadata.json"
[ -f "$SRC/extension.js" ] || fail "Source is missing extension.js."
[ -f "$SRC/icons/ghost-skull.svg" ] || fail "Source is missing icons/ghost-skull.svg."
[ -f "$SRC/icons/bow.svg" ] || fail "Source is missing icons/bow.svg."
[ -f "$SRC/icons/spider-mask.svg" ] || fail "Source is missing icons/spider-mask.svg."
[ -f "$SRC/schemas/org.gnome.shell.extensions.smart-panel.gschema.xml" ] || fail "Source is missing the GSettings schema."

python3 - "$SRC/metadata.json" "$UUID" << 'PY' || fail "metadata.json is not this Smart Panel package."
import json, sys
meta = json.load(open(sys.argv[1]))
uuid, expected = meta.get("uuid"), sys.argv[2]
if uuid != expected:
    raise SystemExit(f"uuid is {uuid}, expected {expected}")
if "46" not in meta.get("shell-version", []):
    raise SystemExit("metadata.json does not list GNOME Shell 46")
PY

DEST="${HOME}/.local/share/gnome-shell/extensions/${UUID}"
case "$DEST" in
    */.local/share/gnome-shell/extensions/"$UUID") ;;
    *) fail "Refusing to install to an unexpected path: $DEST" ;;
esac

mkdir -p "$(dirname "$DEST")"
rm -rf "$DEST"
mkdir -p "$DEST"
cp -a "$SRC/." "$DEST/"
rm -f "$DEST/schemas/gschemas.compiled"
glib-compile-schemas "$DEST/schemas" || fail "Could not compile the settings schema."
[ -f "$DEST/schemas/gschemas.compiled" ] || fail "Schema compiler did not write gschemas.compiled."

info "Smart Panel files are installed in:"
info "  $DEST"

if [ "${SMART_PANEL_SKIP_ENABLE:-}" = "1" ] || [ "${SMART_PANEL_SKIP_SESSION:-}" = "1" ]; then
    info "Enable step skipped."
else
    if command -v gnome-extensions >/dev/null 2>&1 && gnome-extensions enable "$UUID"; then
        info "Smart Panel is enabled."
    else
        info "The running desktop has not enabled it yet. That is normal for a new install."
    fi
fi

echo
echo "Finish installation:"
if [ "${XDG_SESSION_TYPE:-}" = "wayland" ]; then
    echo "  Log out and log back in. Wayland cannot restart GNOME Shell in place."
else
    echo "  Press Alt+F2, type r, and press Enter. Your windows stay open."
fi
echo "Then check it:"
echo "  gnome-extensions info $UUID"
echo "Open Extensions, choose Installed, and turn Smart Panel on if it is off."
echo "Ubuntu Dock can stay enabled. For one dock only, disable Ubuntu Dock in Extensions."
