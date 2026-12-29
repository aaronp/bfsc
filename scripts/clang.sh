#!/usr/bin/env bash
# Clang for bfsc.wasm, without wasm SIMD, which Blood always asks for: on Intel, Bun 1.3.13's optimizer and the first of
# Node 22's compilers each get some of it wrong, and then so are the hashes and the hex text. The four SIMD instructions that
# Blood's library names itself are written out below. $CLANG is the real one.
set -euo pipefail
args=()
for a in "$@"; do
  case "$a" in
    -msimd128) a=-mno-simd128 ;;
    *.ll)
      LC_ALL=C sed -E -e 's/\+simd128,//' -e '/^declare .*@llvm\.wasm\.(alltrue\.|anytrue\.|bitmask\.|swizzle\()/d' \
        -e 's/@llvm\.wasm\.(alltrue|anytrue|bitmask)\.v16i8\(/@bfsc.\1(/g' -e 's/@llvm\.wasm\.swizzle\(/@bfsc.swizzle(/g' "$a" > "$a.plain.ll"
      cat >> "$a.plain.ll" <<'IR'

define internal i32 @bfsc.bitmask(<16 x i8> %x) {
  %c = icmp slt <16 x i8> %x, zeroinitializer
  %b = bitcast <16 x i1> %c to i16
  %r = zext i16 %b to i32
  ret i32 %r
}
define internal i32 @bfsc.anytrue(<16 x i8> %x) {
  %b = bitcast <16 x i8> %x to i128
  %c = icmp ne i128 %b, 0
  %r = zext i1 %c to i32
  ret i32 %r
}
define internal i32 @bfsc.alltrue(<16 x i8> %x) {
  %c = icmp ne <16 x i8> %x, zeroinitializer
  %b = bitcast <16 x i1> %c to i16
  %a = icmp eq i16 %b, -1
  %r = zext i1 %a to i32
  ret i32 %r
}
define internal <16 x i8> @bfsc.swizzle(<16 x i8> %x, <16 x i8> %at) {
start:
  br label %next
next:
  %i = phi i32 [ 0, %start ], [ %j, %next ]
  %was = phi <16 x i8> [ zeroinitializer, %start ], [ %now, %next ]
  %k = extractelement <16 x i8> %at, i32 %i
  %in = icmp ult i8 %k, 16
  %low = and i8 %k, 15
  %v = extractelement <16 x i8> %x, i8 %low
  %b = select i1 %in, i8 %v, i8 0
  %now = insertelement <16 x i8> %was, i8 %b, i32 %i
  %j = add i32 %i, 1
  %end = icmp eq i32 %j, 16
  br i1 %end, label %out, label %next
out:
  ret <16 x i8> %now
}
IR
      a=$a.plain.ll ;;
  esac
  args+=("$a")
done
exec "$CLANG" "${args[@]}"
