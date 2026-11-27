#!/usr/bin/env bash
# Remove only Smart Panel. Other extensions and saved preferences are left alone.
set -u

UUID="smart-panel@sudhanshu.dev"
DEST="${HOME}/.local/share/gnome-shell/extensions/${UUID}"

fail() {
    echo "Removal failed: $*" >&2
    exit 1
}

case "$DEST" in
    */.local/share/gnome-shell/extensions/"$UUID") ;;
    *) fail "Refusing to remove an unexpected path: $DEST" ;;
esac

if [ ! -d "$DEST" ]; then
    echo "Smart Panel is not installed at $DEST"
    exit 0
fi

if [ "${SMART_PANEL_SKIP_SESSION:-}" != "1" ] && command -v gnome-extensions >/dev/null 2>&1; then
    gnome-extensions disable "$UUID" >/dev/null 2>&1 || true
fi

if [ "${SMART_PANEL_SKIP_SESSION:-}" != "1" ] && command -v gsettings >/dev/null 2>&1 && command -v python3 >/dev/null 2>&1; then
    current=$(gsettings get org.gnome.shell enabled-extensions 2>/dev/null || true)
    if [ -n "$current" ]; then
        updated=$(python3 - "$current" "$UUID" << 'PY'
import ast, sys
raw, uuid = sys.argv[1], sys.argv[2]
try:
    values = ast.literal_eval(raw)
except (SyntaxError, ValueError):
    raise SystemExit(0)
if not isinstance(values, list) or uuid not in values:
    raise SystemExit(0)
values = [item for item in values if item != uuid]
print("[" + ", ".join(repr(item) for item in values) + "]")
PY
)
        if [ -n "$updated" ]; then
            gsettings set org.gnome.shell enabled-extensions "$updated" || true
        fi
    fi
fi

rm -rf "$DEST"
if [ -d "$DEST" ]; then
    fail "The directory is still present: $DEST"
fi

echo "Removed Smart Panel from $DEST"
echo "Other extensions were not removed."
echo "Saved Smart Panel preferences are still in dconf."
echo "To erase those preferences as well, run:"
echo "  dconf reset -f /org/gnome/shell/extensions/smart-panel/"
echo
if [ "${XDG_SESSION_TYPE:-}" = "wayland" ]; then
    echo "Log out and back in to drop the panel from the desktop."
else
    echo "Press Alt+F2, type r, and press Enter to drop the panel from the desktop."
fi
