#!/usr/bin/env bash
# Builds the bfsc command as one native program per target: dist/native/bfsc-<os>-<cpu>.tar.gz and SHA256SUMS. By default for
# this machine; a Mac also builds darwin-x64. `native.sh darwin-arm64 darwin-x64`
set -euo pipefail
cd "$(dirname "$0")"
case "$(uname -sm)" in 'Darwin arm64') me=darwin-arm64 ;; 'Linux x86_64') me=linux-x64 ;; 'Linux aarch64') me=linux-arm64 ;; *) echo "can't build on $(uname -sm)" >&2; exit 2 ;; esac
# the wasm needs Homebrew's LLVM; this doesn't
[ "$(uname)" = Darwin ] && export BLOOD_CC=${BLOOD_CC:-/usr/bin/clang}
. ./env.sh
# any CPU of its kind, not only this machine's
export BLOOD_CPU=generic
xattrs=(); [ "$(uname)" = Darwin ] && xattrs=(--no-xattrs --no-mac-metadata)
out=dist/native; mkdir -p $out
for t in "${@:-$me}"; do
  args=(); [ "$t" = "$me" ] || { [ "$me $t" = 'darwin-arm64 darwin-x64' ] && args=(--target x86_64-apple-darwin) || { echo "can't build $t on $me" >&2; exit 2; }; }
  dir=$out/$t; mkdir -p "$dir"
  "$B" build bfsc_cmd.main --opt 3 ${args[@]+"${args[@]}"} -o "$dir/bfsc"
  chmod 755 "$dir/bfsc"; cp LICENSE BLOOD-NOTICES.txt "$dir/"
  tar ${xattrs[@]+"${xattrs[@]}"} -czf "$out/bfsc-$t.tar.gz" -C "$dir" bfsc LICENSE BLOOD-NOTICES.txt
done
ls -l $out/*.tar.gz
