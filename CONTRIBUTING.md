# Contributing

**solc 0.8.38 is right.** That settles most questions: if bfsc behaves differently and the README doesn't list the
difference, bfsc has a bug.

## Set up

You need [Bun](https://bun.sh) 1.3.13. `make setup` installs the npm packages and says what else is missing. The tests, the page
and the docs need nothing more. To change the compiler you also need Blood 0.0.25 and LLVM: `eval "$(scripts/tools.sh)"`
downloads both, checked against pinned checksums, for Linux and Apple Silicon.

```sh
make build         # app/ to bfsc.wasm
make test          # against solc
make test-corpus   # Solady, Solmate, Uniswap v4 and Aave
make site          # the page, on http://localhost:5180
make native        # the bfsc command as one program
```

`make` alone lists the rest.

## Where things are

`app/` is the compiler: `parse` → `link` (imports, inheritance order) → `expr`, `call`, `stmt`, `contract` (Solidity to a small
Yul-like language, `ir`), with `helpers` (runtime routines as Yul text) → `evm` (bytecode). `check` then finds the mistakes that
don't stop a build: names, overrides, code nothing reaches. `abi`, `docs` (documentation comments), `meta` (metadata and its hash), `layout` (storage and immutables), `srcmap` and `root` write the output. `uint/` is a copy of Blood's
package. `cmd/` is the native command, and `src/` the npm one: `test/cli.test.ts` holds them to the same behaviour.

## Fix a bug

1. Make it fail in a test. Code that behaves differently: a function in the closest file of `test/sol/`; `test/features.ts` calls
   it with random arguments on both compilers. Code wrongly accepted or refused: a line in `test/invalid.ts`.
2. Fix it in `app/`, then `make build` and `make test`.
3. Commit `bfsc.wasm` with the source. CI builds it again and compares the bytes, so a wasm that doesn't match fails. If someone
   else's change to it lands first, take theirs and run `make build` again.

After a larger change, run more random checks. Any word is a seed:

```sh
bun --no-env-file test/gen.ts <seed> 200       # random contracts; prints the first that differs
bun --no-env-file test/mutate.ts 1000 <seed>   # random edits to real files: do both still agree?
bun --no-env-file test/lives.ts vault,security <seed>
SEED=<seed> ./test/corpus.sh 20
```

## Your own contracts

```sh
CONTRACTS=/path/to/contracts ./test/run.sh
```

adds every contract in that folder to the comparison. For those that random constructor arguments can't deploy, `SETUPS=file.ts`
gives real ones, in the shape of `test/setup.ts`. A difference there is the most useful bug report there is.

## Releases

For the maintainer. `make bump-patch` (or `-minor`, `-major`) builds, commits and tags the next version (the wasm has it inside, so this needs Blood); `git push --follow-tags` has CI
test it and make the GitHub release that `install.sh` downloads from; `make publish` puts it on npm.
