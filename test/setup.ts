// Contracts whose constructors random arguments never satisfy: what to deploy first, real arguments, and calls made
// through those other contracts. `$0` is the first one deployed, `$t` the contract under test, `$t:2` the second it creates.
// SETUPS=<file.ts> adds another project's: it exports `setups`, and `known` for the differences it expects by contract.
import { resolve } from 'node:path'
import { me, type Call } from './diff.ts'
export type Setup = { before?: [name: string, args?: any[]][]; prepare?: Call[]; args: any[]; via?: Call[] }
export const setups: Record<string, Setup> = {
  UpgradeableBeacon: { before: [['ERC7913P256Verifier']], args: ['$0', me.address] },
  ...(process.env.SETUPS && (await import(resolve(process.env.SETUPS))).setups),
}
