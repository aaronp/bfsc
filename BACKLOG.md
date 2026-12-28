# Backlog

Most important first. **P0** is about trust, **P1** makes it useful in more places, **P2** is nice to have. An item is done
when a check in `test/` would catch it coming back. *Good first* ones are small and self-contained.

## P0: trust

1. **An outside review.** Until then, nothing that holds value.
2. **Contracts that never deploy in the tests.** 23 in `test/corpus.sh` need constructor arguments that random ones never hit, so
   only their ABI and the failed deployment are compared. They need entries in `test/setup.ts`. *Good first.*
3. **Settings are ignored without a word.** Asked for `evmVersion: "paris"`, it answers with Cancun code, which can fail on an older
   chain. Refuse any version before Cancun. Warn on `viaIR: true`, whose order of evaluation differs.

## P1: reach

1. **Block explorers.** They verify a contract by compiling it again, so they need to run bfsc, and Sourcify and Blockscout
   already do that for [Solar](https://github.com/paradigmxyz/solar), another compiler that isn't solc. Needed here, going by
   Sourcify's `SolarCompilation.ts`: a version like `0.8.38+commit.<8 digits>.bfsc.0.1.2`, the `metadata` output with its hash at the end
   of the code, `cborAuxdata`, `immutableReferences`, `storageLayout`, source maps. Then a pull request to each. Etherscan decides for itself.
2. **Checked `**` on signed numbers.** *Good first.*
3. **Function pointers** in storage, arrays, structs and events; packed encoding of nested arrays and structs.
4. **Every error, with solc's codes and lines.** Today it reports the first per contract. Then warnings.
5. **Speed of the checks** for unreachable code: `example/Token.sol` takes about half as long again as before they were added.

## P2: polish

1. **Programs accepted that solc refuses** (41 of 2,204 random bad edits). Each is a *good first* one:
   - a struct holding a mapping, in memory
   - a calldata pointer assigned in only one branch of an assembly block, or read there before it is assigned
   - a function named like its contract; `if (x) uint y = 1;`; `address payable` in odd places
   - `@inheritdoc` and `@param` naming the wrong thing
   - names in assembly that shadow others; overloads that only clash once ABI-encoded; `abi.encode` of a function in
     code nothing calls; a pointer left unassigned after a call that might always revert
2. **Programs refused that solc accepts:** a parameter or function with the same name as an imported library or a type.
3. **Smaller, cheaper code**: repeated storage reads, needless temporaries. OpenZeppelin's `Math` is 30% larger than solc's.
4. **`methodIdentifiers`, `gasEstimates`**, named mapping keys in getter ABIs, `layout at`.
5. **Other EVM versions.** Always Cancun today; Solady's `clz` files need Osaka.
6. **Constants over 512 bits** on the way to a smaller result.
7. **A smaller wasm.**
8. **Blood upgrades.** Pinned to 0.0.25, which is pre-alpha; `uint/` is a copy of its package.
