#!/usr/bin/env bash
# On Linux: builds bfsc.wasm from source with the pinned Blood and LLVM, and fails unless the bytes are those checked in.
# CI runs it. `make rebuild` runs it in Docker (a 1.2 GB download the first time). OUT: where the new wasm goes.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
tools=$("$here/scripts/tools.sh") && eval "$tools" && . "$here/env.sh"
work=$(mktemp -d "${TMPDIR:-/tmp}/bfsc.XXXXXX"); trap 'rm -r "$work"' EXIT
export XDG_CACHE_HOME=$work/cache; mkdir -p "$XDG_CACHE_HOME" "$work/src"
cp -R "$here/app" "$here/cmd" "$here/uint" "$here/workspace.blood" "$work/src/"
out=${OUT:-$work/bfsc.wasm}
(cd "$work/src" && CLANG=$BLOOD_CC BLOOD_CC=$here/scripts/clang.sh "$B" build bfsc.bfsc_compile --emit cdylib --target wasm32-unknown-unknown --opt z -o "$out")
sha256sum "$out" "$here/bfsc.wasm"
cmp "$out" "$here/bfsc.wasm" || { echo "::error::bfsc.wasm is not what app/ builds to: run make build and commit it"; exit 1; }
echo "ok: bfsc.wasm is what its sources build to"
