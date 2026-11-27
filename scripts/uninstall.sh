#!/usr/bin/env bash
# Same uninstaller as ../uninstall.sh. Kept so older notes that call scripts/uninstall.sh still work.
exec "$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)/uninstall.sh" "$@"
