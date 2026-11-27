#!/usr/bin/env bash
# Same installer as ../install.sh. Kept so older notes that call scripts/install.sh still work.
exec "$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)/install.sh" "$@"
