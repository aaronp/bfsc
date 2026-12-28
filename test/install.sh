#!/usr/bin/env bash
# install.sh, against a release made of this machine's own build (`make native`) in a folder.
set -euo pipefail
cd "$(dirname "$0")/.."
t=$(mktemp -d "${TMPDIR:-/tmp}/bfsc-install.XXXXXX"); trap 'rm -r "$t"' EXIT
v=$(bun --no-env-file scripts/bump.ts check)
sums() { if command -v sha256sum >/dev/null; then sha256sum "$@"; else shasum -a 256 "$@"; fi; }
mkdir -p "$t/rel/latest/download" "$t/rel/download/v$v"
cp dist/native/*.tar.gz "$t/rel/latest/download/"
(cd "$t/rel/latest/download" && sums bfsc-*.tar.gz > SHA256SUMS)
cp "$t/rel/latest/download/"* "$t/rel/download/v$v/"
export BFSC_RELEASES="file://$t/rel"
bad() { echo "FAILED: $*"; exit 1; }

# as people run it: from a pipe
cat install.sh | BFSC_INSTALL_DIR="$t/a b" bash > "$t/out"
grep -q "installed bfsc $v" "$t/out" && grep -q "isn't on your PATH" "$t/out" || bad "first install"
echo 'contract A { uint public x; }' > "$t/A.sol"
(cd "$t" && "$t/a b/bfsc" A.sol | grep -q '^A  ') || bad "the installed command"
# again, over the first, on the PATH, a given version
cat install.sh | PATH="$t/a b:$PATH" BFSC_VERSION=$v BFSC_INSTALL_DIR="$t/a b" bash > "$t/out"
[ "$(wc -l < "$t/out")" -eq 1 ] || bad "second install"
[ "$(ls -A "$t/a b")" = bfsc ] || bad "something left behind"
# a version that isn't there, a download cut short, a bad checksum: nothing is installed
if cat install.sh | BFSC_VERSION=9.9.9 BFSC_INSTALL_DIR="$t/c" bash 2> /dev/null; then bad "no such version"; fi
size=$(wc -c < install.sh)
for ((n = 100; n < size - 5; n += 100)); do head -c $n install.sh | BFSC_INSTALL_DIR="$t/c" bash > /dev/null 2>&1 || true; done
[ ! -e "$t/c" ] || bad "half a script installed something"
for f in "$t"/rel/latest/download/*.tar.gz; do printf x >> "$f"; done
if cat install.sh | BFSC_INSTALL_DIR="$t/c" bash 2> "$t/err"; then bad "bad checksum accepted"; fi
grep -q 'checksum is wrong' "$t/err" || bad "bad checksum: $(cat "$t/err")"
[ ! -e "$t/c" ] || bad "a failed install left files"
echo "ok: install.sh"
