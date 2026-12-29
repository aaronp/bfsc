#!/usr/bin/env bash
# Builds bfsc.wasm (checked in; CI rebuilds it with rebuild.sh) and records what it came from. OPT=z (small) or 3 (fast).
cd "$(dirname "$0")" && . ./env.sh && bun --no-env-file scripts/record.ts version &&
CLANG=$BLOOD_CC BLOOD_CC=$PWD/scripts/clang.sh $B build bfsc.bfsc_compile --emit cdylib --target wasm32-unknown-unknown --opt "${OPT:-z}" -o bfsc.wasm &&
chmod 644 bfsc.wasm && t=$(dirname "$B") &&
# Blood's library is compiled in (and uint/ is a copy of its package), so its licences go with the wasm
cat "$t/LICENSE" "$t/THIRD-PARTY-NOTICES.md" "$t/UNICODE-LICENSE.txt" > BLOOD-NOTICES.txt &&
bun --no-env-file scripts/record.ts
