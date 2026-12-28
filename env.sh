# source me: the pinned Blood, and an LLVM that can link wasm. `make setup` says what is missing
export BLOOD_TOOLCHAIN=local BLOOD_CC=${BLOOD_CC:-/opt/homebrew/opt/llvm/bin/clang} BLOOD_WASM_LD=${BLOOD_WASM_LD:-/opt/homebrew/opt/lld/bin/wasm-ld}
B=${BLOOD:-$HOME/.blood/toolchains/v0.0.25/blood}
