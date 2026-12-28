#!/usr/bin/env bash
# Fetches the pinned Blood, and on Linux the pinned LLVM, into $TOOLS (default ~/.cache/bfsc-tools): nothing is unpacked
# before its checksum is right. Prints the settings to use them: eval "$(scripts/tools.sh)". CI uses it; a Mac needs
# `brew install llvm lld` as well to build the wasm (not for the native command).
set -euo pipefail
TOOLS=${TOOLS:-$HOME/.cache/bfsc-tools} blood=0.0.25 llvm=23.1.4 l=
case "$(uname -sm)" in
  'Linux x86_64') b=linux-x86_64 l=Linux-X64
    blood_sha=0c5e90877eda2a174500dbe02f37b35b0c5e771a7e60919b3eb42cb517fd7e84
    llvm_sha=efdd1dbd089b99bfcfcde7b8eb1236163f2e88df5a981cca4f783ec9cb5e0378 ;;
  'Linux aarch64') b=linux-arm64 l=Linux-ARM64
    blood_sha=68a0dd09f4386ee8a39c4120857e015fc94afa1830ca98341bb7a0fb294b2249
    llvm_sha=0975f753e0f9b5f83146a7a2f4678bc143e713496b56520716a4de047a63f99f ;;
  'Darwin arm64') b=macos-arm64 blood_sha=d480f13c805a11a829297fd5dcc9cb0cef71fbcbbacae87725dd3edaabdbe566 ;;
  *) echo "no Blood for $(uname -sm)" >&2; exit 2 ;;
esac
work=$(mktemp -d "${TMPDIR:-/tmp}/bfsc.XXXXXX"); trap 'rm -r "$work"' EXIT
sum() { if command -v sha256sum >/dev/null; then sha256sum "$1"; else shasum -a 256 "$1"; fi | cut -d' ' -f1; }
fetch() { curl -fsSL --retry 3 -o "$3" "$1"; [ "$(sum "$3")" = "$2" ] || { echo "wrong checksum: $1" >&2; exit 1; }; }

mkdir -p "$TOOLS"
if [ ! -x "$TOOLS/blood-$blood/blood" ]; then
  fetch "https://github.com/anomalyco/blood/releases/download/v$blood/blood-$blood-$b.tar.gz" $blood_sha "$work/blood.tgz"
  mkdir "$work/blood" && tar -xzf "$work/blood.tgz" -C "$work/blood" && mv "$work/blood" "$TOOLS/blood-$blood"
fi
echo "export BLOOD=$TOOLS/blood-$blood/blood"
[ -n "$l" ] || exit 0
if [ ! -x "$TOOLS/llvm-$llvm/bin/wasm-ld" ]; then
  fetch "https://github.com/llvm/llvm-project/releases/download/llvmorg-$llvm/LLVM-$llvm-$l.tar.zst" $llvm_sha "$work/llvm.tzst"
  mkdir "$work/llvm"
  # only the C compiler and the linker. LLVM packs with a window larger than `tar --zstd` accepts
  zstd -dc --long=31 "$work/llvm.tzst" | tar -x -C "$work/llvm" --strip-components=1 --wildcards '*/bin/clang' '*/bin/clang-[0-9]*' '*/bin/lld' '*/bin/ld.lld' '*/bin/wasm-ld' '*/lib/clang/*'
  mv "$work/llvm" "$TOOLS/llvm-$llvm"
fi
echo "export BLOOD_CC=$TOOLS/llvm-$llvm/bin/clang BLOOD_WASM_LD=$TOOLS/llvm-$llvm/bin/wasm-ld"
