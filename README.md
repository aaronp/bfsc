# bfsc

The bloody fast Solidity compiler: a small one, written in [Blood](https://blood-lang.org/). It takes solc's standard JSON and
answers in its shape, for Solidity 0.8.38 and the Cancun EVM. **[Try it in your browser](https://aaronp.github.io/bfsc/)**.

> **Experimental and unaudited: use solc for anything that holds value.** bfsc's code behaves as solc's does in every
> comparison listed below, and those can't show that it always will. It isn't affiliated with the Solidity team.

| | solc 0.8.38 | bfsc |
|---|---|---|
| Wasm, and compressed | 10.8 MB, 7.3 MB | 0.85 MB, 0.24 MB |
| An OpenZeppelin ERC-20 ([example/Token.sol](example/Token.sol)) | 181 ms | 12.5 ms |
| 220 OpenZeppelin files in one call | 1.5 s | 0.35 s |

Both as wasm in Bun on an Apple Silicon Mac, once warmed up, asked for the ABI and bytecode, solc without its optimizer.
`bun scripts/speed.ts` measures it on yours.

## Install

```sh
curl -fsSL https://aaronp.github.io/bfsc/install.sh | bash
```

One program of under 2 MB in `~/.local/bin`, for macOS 15 or later and Linux (glibc 2.35 or later), on Intel and ARM. The
[script](install.sh) checks the download's checksum and doesn't use sudo. `BFSC_VERSION=0.1.0` and `BFSC_INSTALL_DIR=dir` change
what it installs and where. To uninstall, delete the file. With Node, `npx @pritzlaff/bfsc` does the same without installing anything.

## Use

```sh
bfsc src/Token.sol                 # each contract and its size
bfsc src/Token.sol --bin           # or --abi, --bin-runtime
bfsc src/Token.sol -o out          # out/Token.abi, out/Token.bin
bfsc src/Token.sol -r @lib/=vendor/lib/
bfsc --standard-json < input.json
```

Imports are found beside the file, in the working directory or in `node_modules`. Mistakes go to stderr as `file:line`, with
exit code 1.

From JavaScript, in a browser, Node or Bun (`npm install @pritzlaff/bfsc`):

```ts
import { load } from '@pritzlaff/bfsc'

const bfsc = load(await (await fetch('/bfsc.wasm')).arrayBuffer()) // the file is `@pritzlaff/bfsc/bfsc.wasm`
const out = JSON.parse(bfsc.compile(JSON.stringify({ language: 'Solidity', sources, settings })))
```

A good way to use it is with solc behind it: when bfsc reports an error, compile again with solc, and show solc's message.

## How it differs from solc

- **Other bytecode, so other code hashes.** Block explorers can't verify it, `CREATE2` addresses differ, and there is no metadata.
- **`optimizer`, `viaIR` and `evmVersion` are ignored.** There is one way to compile, for Cancun. Where Solidity leaves the
  order of evaluation open, bfsc follows solc without `viaIR`.
- **It refuses a few valid things**, with a message that says so: `**` on signed numbers when checked; internal function pointers in
  storage; external ones in arrays, structs or as indexed event parameters; packed encoding of nested arrays and structs; constants over 512 bits on the way.
- **It accepts a few invalid ones**, about 2% of random mistakes that solc refuses. [BACKLOG.md](BACKLOG.md) has the list.
- **It reports the first error in each contract**, in its own words, and no warnings.
- Gas is within about 1% of solc's on nearly everything we measured. Code size runs from 31% smaller to 30% larger.

## How it is checked

Both compilers' code runs in the same EVM, called with the same random, extreme and deliberately broken inputs. Results, revert
data, events, storage and balances must match, and so must the ABIs. That covers:

- all of OpenZeppelin 5.6.1, and on demand Solady, Solmate, Uniswap v4 and Aave v3
- whole scenarios: a Governor with a timelock, a vault with fees, vesting, a security token
- random contracts, written by a generator
- 5,956 small programs, 4,566 of them invalid: both must accept, or both refuse
- random edits to real files

[CONTRIBUTING.md](CONTRIBUTING.md) says how to run them, on your own contracts too.

`bfsc.wasm` is checked in. CI builds it again from source, with tools pinned by checksum, and compares every byte.

## Help

[Report a bug](https://github.com/aaronp/bfsc/issues/new/choose); the page has a button that fills in the report. If valid code
compiles to something that does the wrong thing, please [report it privately](SECURITY.md). This is a spare-time project: expect
answers in days or weeks, not hours.

Apache-2.0. The Blood runtime inside the wasm and the program has its own notices: [BLOOD-NOTICES.txt](BLOOD-NOTICES.txt).
