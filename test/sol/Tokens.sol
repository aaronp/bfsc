// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;
import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/ERC20Permit.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/ERC20Votes.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/ERC20Burnable.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/ERC20Capped.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/ERC20Pausable.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/ERC20FlashMint.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/ERC4626.sol";
import "@openzeppelin/contracts/token/ERC721/extensions/ERC721Enumerable.sol";
import "@openzeppelin/contracts/token/ERC721/extensions/ERC721URIStorage.sol";
import "@openzeppelin/contracts/token/ERC721/extensions/ERC721Royalty.sol";
import "@openzeppelin/contracts/token/ERC721/extensions/ERC721Burnable.sol";
import "@openzeppelin/contracts/token/ERC1155/extensions/ERC1155Supply.sol";
import "@openzeppelin/contracts/token/ERC1155/extensions/ERC1155Burnable.sol";
import "@openzeppelin/contracts/token/ERC1155/extensions/ERC1155URIStorage.sol";
import "@openzeppelin/contracts/access/AccessControl.sol";
import "@openzeppelin/contracts/access/extensions/AccessControlEnumerable.sol";
import "@openzeppelin/contracts/access/Ownable2Step.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/utils/Strings.sol";
import "@openzeppelin/contracts/utils/Base64.sol";
import "@openzeppelin/contracts/utils/math/Math.sol";
import "@openzeppelin/contracts/utils/math/SignedMath.sol";
import "@openzeppelin/contracts/utils/math/SafeCast.sol";
import "@openzeppelin/contracts/utils/cryptography/MerkleProof.sol";
import "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import "@openzeppelin/contracts/utils/structs/EnumerableMap.sol";
import "@openzeppelin/contracts/utils/structs/DoubleEndedQueue.sol";
import "@openzeppelin/contracts/utils/structs/Heap.sol";
import "@openzeppelin/contracts/utils/structs/Checkpoints.sol";
import "@openzeppelin/contracts/utils/Create2.sol";
import "@openzeppelin/contracts/proxy/Clones.sol";
import "@openzeppelin/contracts/finance/VestingWallet.sol";
contract Plain is ERC20 { constructor(string memory n, string memory s, uint256 v) ERC20(n, s) { _mint(msg.sender, v); } }
contract Coin is ERC20, ERC20Burnable, ERC20Pausable, ERC20Permit, ERC20Votes, ERC20Capped, Ownable2Step {
    constructor() ERC20("My Coin", "MYC") ERC20Permit("My Coin") ERC20Capped(1e27) Ownable(msg.sender) { _mint(msg.sender, 1e24); }
    function mint(address to, uint256 v) external onlyOwner { _mint(to, v); }
    function pause() external onlyOwner { paused() ? _unpause() : _pause(); }
    function _update(address f, address t, uint256 v) internal override(ERC20, ERC20Pausable, ERC20Votes, ERC20Capped) { super._update(f, t, v); }
    function nonces(address o) public view override(ERC20Permit, Nonces) returns (uint256) { return super.nonces(o); }
}
contract Nft is ERC721Enumerable, ERC721URIStorage, ERC721Royalty, ERC721Burnable, AccessControlEnumerable {
    bytes32 public constant MINTER = keccak256("MINTER"); uint256 next;
    constructor() ERC721("Nifty", "NFT") { _grantRole(DEFAULT_ADMIN_ROLE, msg.sender); _grantRole(MINTER, msg.sender); _setDefaultRoyalty(msg.sender, 250); }
    function mint(address to, string calldata uri) external onlyRole(MINTER) returns (uint256 id) { id = next++ % 6; _safeMint(to, id, "x"); _setTokenURI(id, uri); }
    function _baseURI() internal pure override returns (string memory) { return "ipfs://"; }
    function _update(address to, uint256 id, address auth) internal override(ERC721, ERC721Enumerable) returns (address) { return super._update(to, id, auth); }
    function _increaseBalance(address a, uint128 v) internal override(ERC721, ERC721Enumerable) { super._increaseBalance(a, v); }
    function tokenURI(uint256 id) public view override(ERC721, ERC721URIStorage) returns (string memory) { return super.tokenURI(id); }
    function supportsInterface(bytes4 i) public view override(ERC721Enumerable, ERC721URIStorage, ERC721Royalty, ERC721, AccessControlEnumerable) returns (bool) { return super.supportsInterface(i); }
}
contract Multi is ERC1155Supply, ERC1155Burnable, ERC1155URIStorage, ReentrancyGuard {
    constructor() ERC1155("https://x/{id}") {}
    function mint(address to, uint256 id, uint256 v, bytes calldata d) external nonReentrant { _mint(to, id % 5, v, d); }
    function mintBatch(address to, uint256[] memory ids, uint256[] memory vs, bytes memory d) external { _mintBatch(to, ids, vs, d); }
    function setUri(uint256 id, string memory s) external { _setURI(id, s); }
    function uri(uint256 id) public view override(ERC1155, ERC1155URIStorage) returns (string memory) { return super.uri(id); }
    function _update(address f, address t, uint256[] memory i, uint256[] memory v) internal override(ERC1155, ERC1155Supply) { super._update(f, t, i, v); }
}
contract Vault is ERC4626, ERC20FlashMint { constructor(IERC20 a) ERC20("Vault", "V") ERC4626(a) {} function decimals() public view override(ERC20, ERC4626) returns (uint8) { return super.decimals(); } function fund() external { Plain(asset()).transfer(address(this), 5); } }
contract Vest is VestingWallet { constructor() payable VestingWallet(msg.sender, 1700000000, 1e9) {} }
contract Utils {
    using Strings for *; using EnumerableMap for EnumerableMap.AddressToUintMap; using DoubleEndedQueue for DoubleEndedQueue.Bytes32Deque; using Heap for Heap.Uint256Heap; using Checkpoints for Checkpoints.Trace208; using EnumerableSet for EnumerableSet.UintSet;
    EnumerableMap.AddressToUintMap m; DoubleEndedQueue.Bytes32Deque q; Heap.Uint256Heap h; Checkpoints.Trace208 tr; EnumerableSet.UintSet st;
    function str(uint256 a, int256 b, address c, bytes calldata d) external pure returns (string memory, string memory, string memory, string memory, string memory) { return (a.toString(), b.toStringSigned(), c.toChecksumHexString(), a.toHexString(), Base64.encode(d)); }
    function parse(string calldata s) external pure returns (uint256, bool, address) { (bool ok, address a) = Strings.tryParseAddress(s); return (Strings.parseUint(s), ok, a); }
    function esc(string calldata s) external pure returns (string memory, bool) { return (Strings.escapeJSON(s), s.equal("hello")); }
    function maths(uint256 a, uint256 b, uint256 c) external pure returns (uint256, uint256, uint256, uint256, uint256, uint256) { return (Math.sqrt(a), Math.log2(a), Math.log10(b), Math.max(a, b), Math.average(a, b), Math.ternary(b > c, b, c)); }
    function md(uint256 a, uint256 b, uint256 c) external pure returns (uint256, uint256) { return (Math.mulDiv(a, b, c), Math.mulDiv(a, b, c, Math.Rounding.Ceil)); }
    function inv(uint256 a, uint256 n) external pure returns (uint256) { return Math.invMod(a, n); }
    function mexp(uint256 a, uint256 b, uint256 c) external view returns (uint256) { return Math.modExp(a, b, c); }
    function sgn(int256 a, int256 b) external pure returns (uint256, int256, int256, int8) { return (SignedMath.abs(a), SignedMath.average(a, b), SignedMath.max(a, b), SafeCast.toInt8(a)); }
    function cast(uint256 a) external pure returns (uint64, int256) { return (SafeCast.toUint64(a), SafeCast.toInt256(a)); }
    function merkle(bytes32[] calldata p, bytes32 r, bytes32 l, bool[] calldata f, bytes32[] memory ls) external pure returns (bool, bytes32) { return (MerkleProof.verifyCalldata(p, r, l), MerkleProof.processMultiProof(p, f, ls)); }
    function rec(bytes32 d, bytes calldata s) external pure returns (address, uint8) { (address a, ECDSA.RecoverError e, ) = ECDSA.tryRecover(d, s); return (a, uint8(e)); }
    function map(address k, uint256 v) external returns (bool b, uint256 n, address[] memory ks) { b = v % 3 == 0 ? m.remove(k) : m.set(k, v); n = m.length(); ks = m.keys(); }
    function mapGet(address k) external view returns (uint256) { return m.get(k); }
    function deq(bytes32 v, uint8 k) external returns (uint256, bytes32) { if (k % 4 == 0) q.pushBack(v); if (k % 4 == 1) q.pushFront(v); if (k % 4 == 2) return (q.length(), q.popFront()); return (q.length(), q.at(k / 4)); }
    function heap(uint256 v, bool p) external returns (uint256, uint256) { h.insert(v); if (p) h.pop(); return (h.length(), h.peek()); }
    function check(uint48 k, uint208 v) external returns (uint208, uint208, uint208) { (uint208 a, uint208 b) = tr.push(k, v); return (a, b, tr.upperLookup(k / 2)); }
    function set(uint256 v) external returns (bool, uint256[] memory) { return (v % 2 == 0 ? st.add(v % 16) : st.remove(v % 16), st.values()); }
    function clone(address a, bytes32 s) external returns (bool) { return Clones.cloneDeterministic(a, s) == Clones.predictDeterministicAddress(a, s); }
}
