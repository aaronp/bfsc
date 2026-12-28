#!/usr/bin/env bash
# `make setup`: the npm packages, then what is missing to change the compiler itself.
cd "$(dirname "$0")/.." || exit 1
command -v bun >/dev/null || { echo "Bun is needed: https://bun.sh"; exit 1; }
bun install --frozen-lockfile || exit 1
. ./env.sh
ok=1
if [ -x "$B" ]; then echo "ok: Blood, $B"; else ok=; echo 'missing: Blood 0.0.25. Get it, checksum and all, with:  eval "$(scripts/tools.sh)"  or see https://blood-lang.org'; fi
for t in "$BLOOD_CC" "$BLOOD_WASM_LD"; do if [ -x "$t" ]; then echo "ok: $t"; else ok=; echo "missing: $t. On a Mac: brew install llvm lld"; fi; done
if [ -n "$ok" ]; then echo 'Ready: make build, then make test.'
else echo 'Without those, the tests and the page still work, on the bfsc.wasm that is checked in.'; fi
