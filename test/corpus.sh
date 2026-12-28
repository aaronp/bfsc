#!/usr/bin/env bash
# `corpus.ts` over all four libraries, in parallel: about 20 s, more the first time (a download, and solc). Needs the network once.
#   ./test/corpus.sh [calls per function, 4]     SEED=x for other calls
cd "$(dirname "$0")/.." || exit 1
pids=()
for j in "solmate 0/1" "solady 0/6" "solady 1/6" "solady 2/6" "solady 3/6" "solady 4/6" "solady 5/6" "v4 0/2" "v4 1/2" "aave 0/2" "aave 1/2"; do
  read -r lib shard <<< "$j"; bun --no-env-file test/corpus.ts "$lib" "$shard" "${1:-4}" & pids+=($!)
done
bad=0; for p in "${pids[@]}"; do wait "$p" || bad=1; done; exit $bad
