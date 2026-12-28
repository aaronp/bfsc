#!/usr/bin/env bash
# Every check against solc, in parallel, under a minute. `test/mutate.ts` (random edits to real files) is separate. Exits 1 on any difference that isn't a known one (KNOWN in diff.ts).
cd "$(dirname "$0")/.." || exit 1
out=$(mktemp -d "${TMPDIR:-/tmp}/bfsc.XXXXXX") && [ -d "$out" ] || exit 1
bun="bun --no-env-file"
run() { local n=$1; shift; "$@" > "$out/$n" 2>&1 || echo "FAILED: $n" >> "$out/zz"; }
run abi-oz $bun test/abi.ts oz & run meta $bun test/meta.ts & run srcmap $bun test/srcmap.ts & [ -z "${CONTRACTS:-}" ] || run abi-theirs $bun test/abi.ts theirs & wait # fills the solc cache
run features $bun test/features.ts Math,Data,Flow,Security,Dirty,Order,Calls,Copies,Linked 25 & run tokens $bun test/tokens.ts Plain,Coin,Nft,Multi,Vault,Vest,Utils 10 &
[ -z "${CONTRACTS:-}" ] || for s in 0 1 2 3; do run "theirs-$s" $bun test/all.ts theirs $s/4 4 & done; run oz $bun test/all.ts oz 0/1 8 & run gen-1 $bun test/gen.ts 1 40 3 & run gen-2 $bun test/gen.ts 2 40 3 & run invalid $bun test/invalid.ts &
run lives $bun test/lives.ts governor,vesting & for s in 1 2 3; do run "lives-$s" $bun test/lives.ts vault,security $s & done; wait
for f in "$out"/*; do grep -E "^(ok|known|DIFF|FAILED|ABI|theirs |oz |missing|error|ACCEPTED|REFUSED|invalid:|metadata|source maps)" "$f" | cut -c1-230; done; bad=0; [ -e "$out/zz" ] && bad=1; rm -r "${out:?}"; exit $bad
