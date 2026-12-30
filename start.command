#!/bin/sh
# Starts Practice by pen and opens it in the browser. Close this window to stop it.
cd "$(dirname "$0")" || exit 1
for p in python3 python; do
  if "$p" -c 'import sys; sys.exit(sys.version_info < (3, 9))' >/dev/null 2>&1; then
    exec "$p" pen.py serve --open "$@"
  fi
done
echo "Python 3.9 or newer is not on this computer. You can get it from https://www.python.org/downloads/"
