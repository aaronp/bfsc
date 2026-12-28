// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;
import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/ERC20Permit.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/ERC20Votes.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/ERC4626.sol";
import "@openzeppelin/contracts/governance/Governor.sol";
import "@openzeppelin/contracts/governance/TimelockController.sol";
import "@openzeppelin/contracts/governance/extensions/GovernorSettings.sol";
import "@openzeppelin/contracts/governance/extensions/GovernorCountingSimple.sol";
import "@openzeppelin/contracts/governance/extensions/GovernorVotes.sol";
import "@openzeppelin/contracts/governance/extensions/GovernorVotesQuorumFraction.sol";
import "@openzeppelin/contracts/governance/extensions/GovernorTimelockControl.sol";
import "@openzeppelin/contracts/finance/VestingWalletCliff.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
contract Shares is ERC20, ERC20Permit, ERC20Votes {
    constructor(uint256 v) ERC20("Shares", "SHR") ERC20Permit("Shares") { _mint(msg.sender, v); }
    function clock() public view override returns (uint48) { return uint48(block.timestamp); }
    function CLOCK_MODE() public pure override returns (string memory) { return "mode=timestamp"; }
    function _update(address f, address t, uint256 v) internal override(ERC20, ERC20Votes) { super._update(f, t, v); }
    function nonces(address o) public view override(ERC20Permit, Nonces) returns (uint256) { return super.nonces(o); }
}
contract Gov is Governor, GovernorSettings, GovernorCountingSimple, GovernorVotes, GovernorVotesQuorumFraction, GovernorTimelockControl {
    constructor(IVotes t, TimelockController c) Governor("Gov") GovernorSettings(1 days, 1 weeks, 1000) GovernorVotes(t) GovernorVotesQuorumFraction(10) GovernorTimelockControl(c) {}
    function state(uint256 id) public view override(Governor, GovernorTimelockControl) returns (ProposalState) { return super.state(id); }
    function proposalNeedsQueuing(uint256 id) public view override(Governor, GovernorTimelockControl) returns (bool) { return super.proposalNeedsQueuing(id); }
    function proposalThreshold() public view override(Governor, GovernorSettings) returns (uint256) { return super.proposalThreshold(); }
    function _queueOperations(uint256 id, address[] memory t, uint256[] memory v, bytes[] memory c, bytes32 d) internal override(Governor, GovernorTimelockControl) returns (uint48) { return super._queueOperations(id, t, v, c, d); }
    function _executeOperations(uint256 id, address[] memory t, uint256[] memory v, bytes[] memory c, bytes32 d) internal override(Governor, GovernorTimelockControl) { super._executeOperations(id, t, v, c, d); }
    function _cancel(address[] memory t, uint256[] memory v, bytes[] memory c, bytes32 d) internal override(Governor, GovernorTimelockControl) returns (uint256) { return super._cancel(t, v, c, d); }
    function _executor() internal view override(Governor, GovernorTimelockControl) returns (address) { return super._executor(); }
}
contract Treasury is Ownable {
    uint256 public paid; string public motto; event Paid(address indexed to, uint256 value);
    constructor(address o) payable Ownable(o) {}
    function pay(address payable to, uint256 v) external onlyOwner { paid += v; (bool ok, ) = to.call{value: v}(""); require(ok, "pay"); emit Paid(to, v); }
    function setMotto(string calldata s) external payable onlyOwner { motto = s; }
}
/// 1% of what comes in goes to the fee's collector, and shares have three more decimals than the asset.
contract FeeVault is ERC4626, Ownable {
    using Math for uint256;
    constructor(IERC20 a) ERC20("Fee Vault", "fV") ERC4626(a) Ownable(msg.sender) {}
    function _decimalsOffset() internal pure override returns (uint8) { return 3; }
    function previewDeposit(uint256 a) public view override returns (uint256) { return super.previewDeposit(a - a.mulDiv(100, 10100, Math.Rounding.Ceil)); }
    function previewMint(uint256 s) public view override returns (uint256) { uint256 a = super.previewMint(s); return a + a.mulDiv(100, 10000, Math.Rounding.Ceil); }
    function _deposit(address c, address r, uint256 a, uint256 s) internal override { super._deposit(c, r, a, s); SafeERC20.safeTransfer(IERC20(asset()), owner(), a.mulDiv(100, 10100, Math.Rounding.Ceil)); }
}
contract Asset is ERC20, ERC20Permit { constructor() ERC20("Asset", "AST") ERC20Permit("Asset") {} function mint(address to, uint256 v) external { _mint(to, v); } }
contract Grant is VestingWalletCliff { constructor(address b, uint64 s, uint64 d, uint64 c) payable VestingWallet(b, s, d) VestingWalletCliff(c) {} }
contract Lock is TimelockController { constructor(uint256 d, address[] memory p, address[] memory e, address a) TimelockController(d, p, e, a) {} }
