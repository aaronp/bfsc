# bfsc

**The bloody fast Solidity compiler: over 80% less compile time than solc, a 96% smaller download, and code about as
small as solc's optimizer makes.** [Try it in your browser](https://aaronp.github.io/bfsc/).

| | solc 0.8.38 | bfsc | |
|---|--:|--:|--:|
| Compile an OpenZeppelin ERC-20 ([Token.sol](example/Token.sol)) | 48.8 ms | 7.6 ms | **84% less** (6× faster) |
| ... with solc's optimizer on | 92.3 ms | 7.7 ms | **92% less** (12× faster) |
| Compile 220 OpenZeppelin files | 406 ms | 74 ms | **82% less** (5× faster) |
| ... with solc's optimizer on | 711 ms | 75 ms | **89% less** (9× faster) |
| In a browser: compile Token.sol | 165 ms | about 16 ms | **90% less** (10× faster) |
| In a browser: download, compressed | 7.3 MB | 0.31 MB | **96% less** |
| The program | 15.2 MB | 1.7 MB | **89% less** |
| Token.sol's code, against solc without its optimizer | 8,379 bytes | 4,553 bytes | **46% less** |
| Token.sol's code, against solc with it | 4,569 bytes | 4,553 bytes | the same |

It is written in [Blood](https://blood-lang.org/), takes solc's standard JSON and answers in its shape, for Solidity 0.8.38 and the
Cancun EVM.

> **Experimental and unaudited: use solc for anything that holds value.** bfsc's code behaves as solc's does in every
> comparison listed below, and those can't show that it always will. It isn't affiliated with the Solidity team.

<sub>Medians on an Apple Silicon Mac, both asked for the ABI and bytecode: the native programs, start-up included, and in Bun for
the browser's wasm. The metadata's hash, about 50 bytes in each contract, isn't counted in the code. bfsc has no optimizer to turn off. Some contracts come out larger than
solc's optimized code: [below](#how-it-differs-from-solc). Measure yours with `SOLC=<path to solc> bun scripts/speed.ts`.</sub>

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

- **Other bytecode, so other code hashes** and `CREATE2` addresses. Block explorers can't verify it yet. bfsc gives what they need
  for that: `metadata`, with its IPFS hash at the end of the code as solc has it, `devdoc`, `userdoc`, `storageLayout`,
  `immutableReferences` and source maps. There are no Swarm hashes, and an `astId` isn't solc's number.
  [Pending support](#pending-support) says where explorers are with it.
- **There is one way to compile, for Cancun and later.** An older `evmVersion` is refused. `optimizer` only goes into the metadata, and `viaIR` is ignored,
  with a warning: where Solidity leaves the order of evaluation open, bfsc follows solc without it.
- **It refuses a few valid things**, with a message that says so: internal function pointers in storage; external ones in structs, in
  arrays in memory, or as indexed event parameters; packed encoding of nested arrays and structs; constants over 512 bits on the way.
- **It accepts a few invalid ones**, about 2% of random mistakes that solc refuses. [BACKLOG.md](BACKLOG.md) has the list.
- **It reports the first error in each contract**, in its own words, and no warnings.
- Gas is within about 1% of solc's on nearly everything we measured. Code size runs from 31% smaller to 30% larger.

## Pending support

Block explorers have to add bfsc before they can verify its contracts. None has yet.

| | |
|---|---|
| Sourcify | requested: [argotorg/sourcify#3136](https://github.com/argotorg/sourcify/issues/3136) |
| Blockscout | not requested yet |

## How it is checked

Both compilers' code runs in the same EVM, called with the same random, extreme and deliberately broken inputs. Results, revert
data, events, storage and balances must match, and so must the ABIs. The code on chain must be what bfsc printed, but for immutables and
libraries' addresses. That covers:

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
