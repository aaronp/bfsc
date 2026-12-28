// The scenarios `life.ts` runs. `lives.ts governor,vault,vesting,security [seed]`
import { life, who } from './life.ts'
import { V } from './diff.ts'

const DAY = 86400, WEEK = 7 * DAY, E18 = 10n ** 18n, seed = Number(process.argv[3] ?? 1)
/** mulberry32: the same seed gives the same scenario. */
function dice(s: number) {
  const next = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32 }
  const int = (n: number) => Math.floor(next() * n)
  return { int, pick: <T>(xs: T[]) => xs[int(xs.length)]!, upTo: (n: bigint) => (n <= 0n ? 0n : (n * BigInt(int(1_000_001))) / 1_000_000n) }
}
const permit = { Permit: [['owner', 'address'], ['spender', 'address'], ['value', 'uint256'], ['nonce', 'uint256'], ['deadline', 'uint256']].map(([name, type]) => ({ name, type })) }

/** Proposals from idea to execution, and every way one can fail. */
async function governor() {
  const l = await life('governor', 'sol/Life.sol', ['Shares', 'Gov', 'Treasury', 'Lock'])
  const { at, ok, no, see, warp } = l
  await l.deploy('token', 'Shares', [1000n * E18])
  await l.deploy('lock', 'Lock', [2 * DAY, [], [V.zeroAddress], who(0)])
  await l.deploy('gov', 'Gov', [at.token, at.lock])
  await l.deploy('till', 'Treasury', [at.lock], 50n * E18)
  for (const role of ['PROPOSER_ROLE', 'CANCELLER_ROLE']) await ok(0, 'lock', 'grantRole', [await see('lock', role), at.gov])
  await ok(0, 'lock', 'renounceRole', [await see('lock', 'DEFAULT_ADMIN_ROLE'), who(0)])
  await no('AccessControlUnauthorizedAccount', 0, 'lock', 'grantRole', [await see('lock', 'PROPOSER_ROLE'), who(0)])
  // 1: 300, 2: 200, 3: 80, 4: 40, 5: 0 but 6's delegate, 6: 30
  for (const [i, v] of [[1, 300n], [2, 200n], [3, 80n], [4, 40n], [6, 30n]] as const) await ok(0, 'token', 'transfer', [who(i), v * E18])
  for (const [i, d] of [[1, 1], [2, 2], [3, 3], [4, 4], [6, 5]] as const) await ok(i, 'token', 'delegate', [who(d)])
  await warp(10)
  await see('token', 'getVotes', [who(5)], 30n * E18)

  const till = (functionName: string, args: any[]) => V.encodeFunctionData({ abi: V.parseAbi(['function pay(address,uint256)', 'function setMotto(string)']) as any, functionName, args })
  const proposal = (calls: [string, bigint, string][], why: string) => ({ make: [calls.map((c) => c[0]), calls.map((c) => c[1]), calls.map((c) => c[2]), why] as any[], run: [calls.map((c) => c[0]), calls.map((c) => c[1]), calls.map((c) => c[2]), V.keccak256(V.toHex(why))] as any[] })
  const propose = async (p: ReturnType<typeof proposal>, by = 1) => { const id: bigint = await ok(by, 'gov', 'propose', p.make); await see('gov', 'hashProposal', p.run, id); await see('gov', 'state', [id], 0); return id }

  // passes: two calls, one of them a payment
  const pay = proposal([[at.till!, 0n, till('pay', [who(6), 7n * E18])], [at.till!, 0n, till('setMotto', ['A motto that is longer than thirty-two bytes, so it needs slots of its own'])]], 'Pay six and set a motto')
  await no('GovernorInsufficientProposerVotes', 0, 'gov', 'propose', pay.make)
  const id = await propose(pay)
  await no('GovernorUnexpectedProposalState', 1, 'gov', 'propose', pay.make)
  await no('GovernorUnexpectedProposalState', 1, 'gov', 'castVote', [id, 1])
  await warp(DAY + 1)
  await see('gov', 'state', [id], 1)
  // votes bought after the snapshot don't count
  await ok(1, 'token', 'transfer', [who(4), 100n * E18])
  await ok(1, 'gov', 'castVote', [id, 1], 0n)
  await no('GovernorAlreadyCastVote', 1, 'gov', 'castVote', [id, 0])
  l.must('weight', await ok(2, 'gov', 'castVoteWithReason', [id, 0, 'Too dear — "nein"']), 200n * E18)
  await no('GovernorInvalidVoteType', 3, 'gov', 'castVote', [id, 9])
  const ballot = { Ballot: [['proposalId', 'uint256'], ['support', 'uint8'], ['voter', 'address'], ['nonce', 'uint256']].map(([name, type]) => ({ name, type })) }
  const vote = await l.sign(4, { name: 'Gov', verifyingContract: at.gov }, ballot, 'Ballot', { proposalId: id, support: 1, voter: who(4), nonce: 0n })
  await no('GovernorInvalidSignature', 0, 'gov', 'castVoteBySig', [id, 0, who(4), vote])
  l.must('weight by signature', await ok(0, 'gov', 'castVoteBySig', [id, 1, who(4), vote]), 40n * E18)
  await no('GovernorInvalidSignature', 0, 'gov', 'castVoteBySig', [id, 1, who(4), vote])
  await ok(5, 'gov', 'castVote', [id, 2])
  await see('gov', 'proposalVotes', [id], [200n * E18, 340n * E18, 30n * E18])
  await no('GovernorUnexpectedProposalState', 0, 'gov', 'queue', pay.run)
  await warp(WEEK)
  await see('gov', 'state', [id], 4)
  await no('GovernorUnexpectedProposalState', 3, 'gov', 'castVote', [id, 1])
  await ok(0, 'gov', 'queue', pay.run)
  await see('gov', 'state', [id], 5)
  await no('TimelockUnexpectedOperationState', 0, 'gov', 'execute', pay.run)
  await warp(2 * DAY)
  const had = await l.eth(who(6))
  await ok(3, 'gov', 'execute', pay.run)
  l.must('six was paid', (await l.eth(who(6))) - had, 7n * E18)
  await see('gov', 'state', [id], 7)
  await see('till', 'motto', [], 'A motto that is longer than thirty-two bytes, so it needs slots of its own')
  await no('GovernorUnexpectedProposalState', 3, 'gov', 'execute', pay.run)

  // defeated by votes, and for want of a quorum
  const bad = proposal([[at.till!, 0n, till('pay', [who(2), E18])]], 'Pay two'), dull = proposal([[at.till!, 0n, till('pay', [who(3), E18])]], 'Pay three')
  const [b, d] = [await propose(bad, 2), await propose(dull, 3)]
  await warp(DAY + 1)
  await ok(1, 'gov', 'castVote', [b, 0]); await ok(2, 'gov', 'castVote', [b, 1]); await ok(4, 'gov', 'castVote', [b, 0])
  await ok(3, 'gov', 'castVote', [d, 1])
  await see('gov', 'quorum', [await see('gov', 'proposalSnapshot', [d])], 100n * E18)
  await warp(WEEK)
  await see('gov', 'state', [b], 3); await see('gov', 'state', [d], 3)
  await no('GovernorUnexpectedProposalState', 0, 'gov', 'queue', dull.run)

  // cancelled by its proposer, which only works before voting starts
  const c = proposal([[at.till!, 0n, till('pay', [who(1), 1n])]], 'Never mind'), cid = await propose(c)
  await no('GovernorUnableToCancel', 2, 'gov', 'cancel', c.run)
  await ok(1, 'gov', 'cancel', c.run)
  await see('gov', 'state', [cid], 2)

  // it governs itself, and only through a vote
  await no('GovernorOnlyExecutor', 1, 'gov', 'setVotingPeriod', [2 * DAY])
  const abi = V.parseAbi(['function setVotingPeriod(uint32)', 'function updateQuorumNumerator(uint256)', 'function relay(address,uint256,bytes)'])
  const own = proposal([[at.gov!, 0n, V.encodeFunctionData({ abi, functionName: 'setVotingPeriod', args: [2 * DAY] })], [at.gov!, 0n, V.encodeFunctionData({ abi, functionName: 'updateQuorumNumerator', args: [5n] })]], 'Vote faster')
  const o = await propose(own)
  await warp(DAY + 1)
  await ok(1, 'gov', 'castVoteWithReasonAndParams', [o, 1, 'yes', '0x']); await ok(4, 'gov', 'castVote', [o, 1])
  await warp(WEEK); await ok(0, 'gov', 'queue', own.run); await warp(2 * DAY); await ok(0, 'gov', 'execute', own.run)
  await see('gov', 'votingPeriod', [], BigInt(2 * DAY)); await see('gov', 'quorumNumerator', [], 5n)
  // the smaller quorum lets the dull one pass now
  const again = proposal([[at.till!, 0n, till('pay', [who(3), E18])]], 'Pay three, again'), a = await propose(again, 3)
  await warp(DAY + 1); await ok(3, 'gov', 'castVote', [a, 1]); await warp(2 * DAY)
  await see('gov', 'state', [a], 4)
  await ok(0, 'gov', 'queue', again.run); await warp(2 * DAY); await ok(0, 'gov', 'execute', again.run)
  await see('till', 'paid', [], 8n * E18)

  // a call that fails undoes the whole execution
  const over = proposal([[at.till!, 0n, till('setMotto', ['short'])], [at.till!, 0n, till('pay', [who(3), 1000n * E18])]], 'Overdraw'), v = await propose(over)
  await warp(DAY + 1); await ok(1, 'gov', 'castVote', [v, 1]); await warp(2 * DAY); await ok(0, 'gov', 'queue', over.run); await warp(2 * DAY)
  await no('pay', 0, 'gov', 'execute', over.run)
  await see('gov', 'state', [v], 5)
  for (const i of [0, 1, 2, 3, 4, 5, 6]) { await see('token', 'getVotes', [who(i)]); await see('token', 'numCheckpoints', [who(i)]) }
  return l.end()
}

/** Many depositors, a fee, profits and losses, in a random order; nobody can take out more than there is. */
async function vault() {
  const l = await life(`vault ${seed}`, 'sol/Life.sol', ['Asset', 'FeeVault']), { at, ok, no, any, see } = l, d = dice(seed), all = [1, 2, 3, 4, 5, 6]
  await l.deploy('asset', 'Asset'); await l.deploy('vault', 'FeeVault', [at.asset])
  for (const i of all) await ok(0, 'asset', 'mint', [who(i), 1000n * E18])
  await no('ERC20InsufficientAllowance', 1, 'vault', 'deposit', [E18, who(1)])
  // approvals by signature, once each
  for (const i of all) {
    const m = { owner: who(i), spender: at.vault, value: V.maxUint256, nonce: 0n, deadline: BigInt(l.now() + DAY) }
    const s = V.parseSignature(await l.sign(i, { name: 'Asset', verifyingContract: at.asset }, permit, 'Permit', m)), args = [m.owner, m.spender, m.value, m.deadline, Number(s.v ?? BigInt(s.yParity + 27)), s.r, s.s]
    await no('ERC2612ExpiredSignature', 0, 'asset', 'permit', [...args.slice(0, 3), BigInt(l.now() - 1), ...args.slice(4)])
    await ok(0, 'asset', 'permit', args)
    await no('ERC2612InvalidSigner', 0, 'asset', 'permit', args)
  }
  await ok(1, 'vault', 'deposit', [101n * E18, who(1)])
  await see('vault', 'totalAssets', [], 100n * E18); await see('asset', 'balanceOf', [who(0)], E18); await see('vault', 'balanceOf', [who(1)], 100_000n * E18)
  let worked = 0
  const turns = 160
  for (let n = 0; n < turns; n++) {
    const i = d.pick(all), to = d.pick(all), kind = d.int(12)
    const cash: bigint = await see('asset', 'balanceOf', [who(i)]), shares: bigint = await see('vault', 'balanceOf', [who(i)])
    if (kind < 3) worked += +await any(i, 'vault', 'deposit', [d.upTo(cash / 2n), who(to)])
    else if (kind < 4) worked += +await any(i, 'vault', 'mint', [d.upTo(cash * 300n), who(to)])
    else if (kind < 6) worked += +await any(i, 'vault', 'withdraw', [d.upTo(await see('vault', 'maxWithdraw', [who(i)])), who(to), who(i)])
    else if (kind < 8) worked += +await any(i, 'vault', 'redeem', [d.int(4) ? d.upTo(shares) : shares, who(to), who(i)])
    else if (kind < 9) worked += +await any(i, 'vault', 'transfer', [who(to), d.upTo(shares)])
    else if (kind < 10) worked += +await any(i, 'vault', 'approve', [who(to), d.upTo(shares)])
    else if (kind < 11) worked += +await any(i, 'vault', 'redeem', [d.upTo(shares), who(i), who(to)]) // often without leave
    else worked += +await any(0, 'asset', 'mint', [at.vault, d.upTo(20n * E18)]) // profit
    if (n % 10 === 0) {
      let sum = 0n, owed = 0n
      for (const j of all) { sum += await see('vault', 'balanceOf', [who(j)]); owed += await see('vault', 'maxWithdraw', [who(j)]) }
      await see('vault', 'totalSupply', [], sum)
      l.must('the vault owes no more than it has', owed <= await see('vault', 'totalAssets'), true)
      for (const f of ['previewDeposit', 'previewMint', 'previewWithdraw', 'previewRedeem', 'convertToShares', 'convertToAssets']) await see('vault', f, [d.upTo(E18 * 50n)])
    }
  }
  l.must('most turns worked', worked > turns * 0.7, true)
  for (const i of all) await ok(i, 'vault', 'redeem', [await see('vault', 'balanceOf', [who(i)]), who(i), who(i)])
  await see('vault', 'totalSupply', [], 0n)
  return l.end()
}

/** A four-year grant with a one-year cliff, in ether and in a token, topped up and handed on along the way. */
async function vesting() {
  const l = await life('vesting', 'sol/Life.sol', ['Asset', 'Grant']), { at, ok, no, see, warp } = l, YEAR = 365 * DAY, start = l.now() + DAY
  await l.deploy('asset', 'Asset'); await l.deploy('grant', 'Grant', [who(1), start, 4 * YEAR, YEAR], 400n * E18)
  await ok(0, 'asset', 'mint', [at.grant, 4_000n]); await see('grant', 'end', [], BigInt(start + 4 * YEAR)); await see('grant', 'cliff', [], BigInt(start + YEAR))
  const begun = await l.eth(who(1))
  // the ABI has two `release` and two `releasable`: viem picks by the arguments
  const take = async (wei: bigint, units: bigint) => { await see('grant', 'releasable', [], wei); await see('grant', 'releasable', [at.asset], units); await ok(2, 'grant', 'release', []); await ok(2, 'grant', 'release', [at.asset]) }
  await take(0n, 0n)
  await warp(DAY + YEAR - 1); await take(0n, 0n)
  await warp(1); await take(100n * E18, 1000n)
  await take(0n, 0n)
  await warp(YEAR / 2); await take(50n * E18, 500n)
  await ok(0, 'asset', 'mint', [at.grant, 800n]) // a later top-up vests as if it had always been there
  await take(0n, 300n)
  await no('OwnableUnauthorizedAccount', 2, 'grant', 'transferOwnership', [who(2)])
  await ok(1, 'grant', 'transferOwnership', [who(3)])
  for (let q = 0; q < 5; q++) { await warp(YEAR / 4 + 12_345); for (const f of ['vestedAmount']) { await see('grant', f, [BigInt(l.now())]); await see('grant', f, [at.asset, BigInt(l.now())]) } await ok(q, 'grant', 'release', []); await ok(q, 'grant', 'release', [at.asset]) }
  await warp(5 * YEAR); await ok(4, 'grant', 'release', []); await ok(4, 'grant', 'release', [at.asset])
  await see('grant', 'released', [], 400n * E18); await see('asset', 'balanceOf', [at.grant], 0n); await see('asset', 'balanceOf', [who(1)], 1800n); await see('asset', 'balanceOf', [who(3)], 3000n)
  l.must('the first owner had', (await l.eth(who(1))) - begun, 150n * E18); l.must('ether left', await l.eth(at.grant!), 0n)
  await no('OwnableInvalidOwner', 3, 'grant', 'transferOwnership', [V.zeroAddress])
  await ok(3, 'grant', 'renounceOwnership')
  return l.end()
}

/** A security token: issued in tranches, traded, frozen, moved by a controller, redeemed, closed. */
async function security() {
  const l = await life(`security ${seed}`, 'sol/Security.sol', ['Security']), { ok, no, any, see } = l, d = dice(seed + 100), all = [1, 2, 3, 4, 5]
  const P = ['default', 'locked', 'reg-s', 'class-b'].map((s) => V.stringToHex(s, { size: 32 })), [main, locked] = P as [`0x${string}`, `0x${string}`]
  await l.deploy('bond', 'Security', ['Bond 2030', 'BND', 5n])
  const ISSUER = await see('bond', 'ISSUER')
  await no('AccessControlUnauthorizedAccount', 1, 'bond', 'issue', [who(1), 100n, '0x'])
  await ok(0, 'bond', 'grantRole', [ISSUER, who(6)])
  for (const i of all) for (const p of P) await ok(d.pick([0, 6]), 'bond', 'issueByPartition', [p, who(i), 1000n * BigInt(i), V.toHex('tranche ' + i)])
  await no('bad issue', 6, 'bond', 'issue', [who(1), 3n, '0x'])
  await see('bond', 'totalSupply', [], 60_000n); await see('bond', 'partitionsOf', [who(1)], P)
  await ok(0, 'bond', 'setDocument', [V.stringToHex('prospectus', { size: 32 }), 'https://example.org/a-prospectus-with-a-long-address.pdf', V.keccak256('0x01')])
  await ok(0, 'bond', 'setDocument', [V.stringToHex('terms', { size: 32 }), 'ipfs://short', V.keccak256('0x02')])
  await ok(0, 'bond', 'setDocument', [V.stringToHex('prospectus', { size: 32 }), 'ipfs://shorter', V.keccak256('0x03')])
  l.must('documents', (await see('bond', 'getAllDocuments')).length, 2)
  l.must('the newer prospectus', (await see('bond', 'getDocument', [V.stringToHex('prospectus', { size: 32 })])).slice(0, 2), ['ipfs://shorter', V.keccak256('0x03')])
  // moving all of a partition takes it off the holder's list
  await ok(1, 'bond', 'transferByPartition', [main, who(2), 1000n, '0x'])
  await see('bond', 'partitionsOf', [who(1)], [P[3], P[1], P[2]])
  // operators: for one partition, then for everything
  await no('not operator', 4, 'bond', 'operatorTransferByPartition', [locked, who(3), who(4), 5n, '0x', '0x'])
  await ok(3, 'bond', 'authorizeOperatorByPartition', [locked, who(4)])
  await ok(4, 'bond', 'operatorTransferByPartition', [locked, who(3), who(4), 5n, '0xaa', '0xbb'])
  await no('not operator', 4, 'bond', 'operatorTransferByPartition', [main, who(3), who(4), 5n, '0x', '0x'])
  await no('allowance', 5, 'bond', 'transferFrom', [who(3), who(5), 10n])
  await ok(3, 'bond', 'approve', [who(5), 15n]); await ok(5, 'bond', 'transferFrom', [who(3), who(5), 10n]); await see('bond', 'allowance', [who(3), who(5)], 5n)
  await ok(3, 'bond', 'authorizeOperator', [who(5)]); await ok(5, 'bond', 'transferFrom', [who(3), who(5), 100n]); await ok(3, 'bond', 'revokeOperator', [who(5)])
  await no('allowance', 5, 'bond', 'transferFrom', [who(3), who(5), 100n])
  // frozen: only the controller could move it, and not even they while the rule stands
  await ok(0, 'bond', 'freeze', [who(2), true]); await no('Refused', 2, 'bond', 'transfer', [who(1), 5n]); await no('Refused', 1, 'bond', 'transfer', [who(2), 5n])
  await ok(0, 'bond', 'freeze', [who(2), false]); await ok(0, 'bond', 'controllerTransfer', [who(2), who(1), 4500n, '0x', '0xc0'])
  let worked = 0
  const turns = 150, audit = async () => {
    let total = 0n
    for (const i of all) {
      const has: bigint = await see('bond', 'balanceOf', [who(i)]), held = new Set<string>(await see('bond', 'partitionsOf', [who(i)])); let sum = 0n
      for (const p of P) { const v: bigint = await see('bond', 'balanceOfByPartition', [who(i), p]); sum += v; l.must('listed if held', held.has(p), v > 0n) }
      l.must('partitions add up', sum, has); total += has
    }
    await see('bond', 'totalSupply', [], total)
  }
  for (let n = 0; n < turns; n++) {
    const i = d.pick(all), to = d.pick(all), p = d.pick(P), kind = d.int(10), has: bigint = await see('bond', 'balanceOf', [who(i)]), part: bigint = await see('bond', 'balanceOfByPartition', [who(i), p])
    const five = (x: bigint) => d.int(12) ? x / 5n * 5n : x + 1n // sometimes against the granularity
    if (kind < 3) worked += +await any(i, 'bond', 'transfer', [who(to), five(d.upTo(has))])
    else if (kind < 6) worked += +await any(i, 'bond', 'transferByPartition', [p, who(to), d.int(4) ? five(d.upTo(part)) : part, '0x1234'])
    else if (kind < 7) worked += +await any(i, 'bond', 'redeemByPartition', [p, five(d.upTo(part)), '0x'])
    else if (kind < 8) worked += +await any(6, 'bond', 'issueByPartition', [p, who(to), five(d.upTo(500n)), '0x'])
    else if (kind < 9) worked += +await any(0, 'bond', 'controllerTransfer', [who(i), who(to), five(d.upTo(has)), '0x', V.toHex('order ' + n)])
    else worked += +await any(0, 'bond', 'freeze', [who(to), d.int(5) === 0])
    if (n % 15 === 0) await audit()
  }
  l.must('enough turns worked', worked > turns * 0.3, true) // a freeze can stop many
  await audit()
  await ok(0, 'bond', 'finalizeIssuance'); await no('Refused', 6, 'bond', 'issue', [who(1), 5n, '0x'])
  return l.end()
}

const lives: Record<string, () => Promise<number>> = { governor, vault, vesting, security }
let bad = 0
for (const n of (process.argv[2] ?? Object.keys(lives).join()).split(',')) bad += await lives[n]!()
process.exit(bad ? 1 : 0)
