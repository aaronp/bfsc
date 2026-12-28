// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;
interface ITarget { function ping(uint256 x) external payable returns (uint256, string memory); function boom(uint256 k) external; function nope() external view returns (uint256); }
error Top(uint256 a, string why);
library Lib {
    struct Set { uint256[] vals; mapping(uint256 => uint256) at; }
    event FromLib(uint256 indexed v);
    error LibError(address who);
    function add(Set storage s, uint256 v) internal returns (bool) { if (s.at[v] != 0) return false; s.vals.push(v); s.at[v] = s.vals.length; emit FromLib(v); return true; }
    function has(Set storage s, uint256 v) internal view returns (bool) { return s.at[v] != 0; }
    function dbl(uint256 x) internal pure returns (uint256) { return x * 2; }
    function dbl(string memory x) internal pure returns (string memory) { return string.concat(x, x); }
    function fail() internal view { revert LibError(msg.sender); }
}
contract Target is ITarget {
    uint256 public hits;
    function ping(uint256 x) external payable returns (uint256, string memory) { hits += x; return (x + msg.value, "pong"); }
    function boom(uint256 k) external pure { if (k == 0) revert(); if (k == 1) revert("because"); if (k == 2) revert Top(k, "custom"); if (k == 3) assert(false); if (k == 4) { uint256[] memory z = new uint256[](1); z[k] = 1; } if (k == 5) revert(string.concat("dyn", "amic")); if (k == 6) { uint256 q = k - 6; q = 1 / q; } }
    function nope() external pure returns (uint256) { assembly { mstore(0, 1) return(0, 8) } }
}
contract Made { uint256 public immutable v; address public immutable by; string public s; constructor(uint256 x, string memory t) payable { require(x != 13, "unlucky"); v = x; by = msg.sender; s = t; } function kill() external view returns (uint256) { return v * 2; } }
abstract contract Base {
    uint256 public trace; address immutable owner; event Log(string what, uint256 indexed n, address who); event Raw(bytes32 indexed a, bytes b, string indexed c, uint256[] d) ; event Anon(uint256 indexed x, uint8 y) anonymous;
    error Denied(address who, uint256 code);
    constructor(uint256 t) { trace = t; owner = msg.sender; }
    modifier only() { if (msg.sender != owner) revert Denied(msg.sender, trace); _; }
    modifier around(uint256 n) { trace = trace * 10 + n; _; trace = trace * 10 + n + 1; }
    modifier maybe(bool b) { if (b) { _; } }
    function hook(uint256 x) public virtual returns (uint256) { trace += x; return 1; }
    function abs_() public view virtual returns (string memory);
}
contract Left is Base { constructor(uint256 z) Base(z + 1) {} function hook(uint256 x) public virtual override returns (uint256) { return super.hook(x * 2) + 10; } function abs_() public view virtual override returns (string memory) { return "left"; } }
abstract contract Right is Base { function hook(uint256 x) public virtual override returns (uint256) { return super.hook(x + 5) + 100; } }
contract Flow is Left, Right {
    using Lib for Lib.Set; using Lib for uint256; using Lib for string;
    Lib.Set set; Target public target = new Target(); uint256 public transient tr; uint256 constant K = uint256(keccak256("k")) % 1000; bytes32 constant H = keccak256(abi.encode(uint256(5), "x")); uint256 public got; bytes public last;
    uint256 immutable imm = K + 1; uint8 immutable immSmall; Made public made;
    constructor(uint256 q, uint8 w) Left(q * 2) payable { immSmall = w; trace++; }
    receive() external payable { got += msg.value; }
    fallback(bytes calldata d) external payable returns (bytes memory) { last = d; return abi.encodePacked(msg.sig, d.length); }
    function hook(uint256 x) public override(Left, Right) returns (uint256) { return super.hook(x) + 1000; }
    function direct(uint256 x) external returns (uint256) { return Left.hook(x) + Base.hook(1); }
    function abs_() public view override(Base, Left) returns (string memory) { return string.concat(super.abs_(), "+"); }
    function imms() external view returns (uint256, uint8, address, uint256, bytes32) { return (imm, immSmall, owner, K, H); }
    function guarded(uint256 x) external only returns (uint256) { return x; }
    function mods(uint256 x) external around(x % 3) around(4) returns (uint256 r) { r = trace; if (x > 5) return r + 1; r += 2; }
    function may(bool b) external maybe(b) returns (uint256) { trace++; return 7; }
    function sets(uint256 v) external returns (bool, bool, uint256, string memory) { return (set.add(v), set.has(v + 1), v.dbl(), string("ab").dbl()); }
    function libFail() external view { Lib.fail(); }
    function events(uint256 n, string calldata s, uint256[] memory d, bytes memory b) external { emit Log(s, n, msg.sender); emit Raw(keccak256(b), b, s, d); emit Anon(n, 3); emit Log({n: 1, who: address(this), what: "named"}); }
    function tryBoom(uint256 k) external returns (string memory) { try target.boom(k) { return "fine"; } catch Error(string memory r) { return r; } catch Panic(uint256 c) { trace = c; return "panic"; } catch (bytes memory b) { last = b; return "raw"; } }
    function tryBare(uint256 k) external returns (uint256) { try target.boom(k) { return 1; } catch { return 2; } }
    function tryPart(uint256 k) external returns (uint256) { try target.boom(k) { return 1; } catch Error(string memory) { return 2; } }
    function tryPing(uint256 x) external payable returns (uint256 r, string memory s) { try target.ping{value: msg.value}(x) returns (uint256 a, string memory b) { r = a; s = b; } catch { r = 5; } }
    function tryMake(uint256 x) external returns (address) { try new Made(x, "t") returns (Made m) { made = m; return address(m); } catch Error(string memory e) { last = bytes(e); return address(0); } }
    function make(uint256 x, string memory s, bytes32 salt) external payable returns (uint256, uint256, string memory) { Made m = new Made{value: msg.value, salt: salt}(x, s); return (address(m).balance, m.kill() + m.v(), m.s()); }
    function call(uint256 x) external payable returns (uint256 a, string memory b) { (a, b) = target.ping{value: msg.value, gas: 200000}(x); }
    function passOn(uint256 k) external { target.boom(k); }
    function short() external view returns (uint256) { return target.nope(); }
    function noCode(address a) external { ITarget(a).boom(9); }
    function low(uint256 k) external returns (bool ok, bytes memory r, bool ok2) { (ok, r) = address(target).call(abi.encodeWithSelector(ITarget.boom.selector, k)); (ok2, ) = address(target).staticcall(abi.encodeCall(target.ping, (k))); }
    function dele(uint256 x) external returns (bool, bytes memory) { return address(target).delegatecall(abi.encodeWithSignature("ping(uint256)", x)); }
    function pay(address payable to, uint256 v) external returns (bool) { to.transfer(v); return to.send(v); }
    function req(uint256 a, string calldata m) external pure returns (uint256) { require(a > 1); require(a > 2, "small"); require(a > 3, m); require(a > 4, Top(a, "req")); if (a == 5) revert Top({why: "five", a: a}); return a; }
    function enc(uint8 a, bytes3 b, string memory c, address d, uint16[] calldata e, bool f) external pure returns (bytes memory, bytes memory, bytes32, bytes memory) { return (abi.encode(a, b, c, d, e, f), abi.encodePacked(a, b, c, d, e, f), keccak256(abi.encodePacked(c, d)), bytes.concat(b, bytes(c), hex"01")); }
    function dec(bytes calldata b) external pure returns (uint8, string memory, address[] memory) { return abi.decode(b, (uint8, string, address[])); }
    function decM(bytes memory b) external pure returns (uint256 x, bytes4 y) { (x, y) = abi.decode(b, (uint256, bytes4)); }
    function hashes(bytes calldata b, bytes32 h, uint8 v, bytes32 r) external pure returns (bytes32, bytes20, address, bytes32) { return (sha256(b), ripemd160(b), ecrecover(h, v, r, r), keccak256(b)); }
    function fp(uint256 x, bool b) external returns (uint256) { function(uint256) internal returns (uint256) f = b ? inner1 : inner2; return f(x) + app(inner1, x); }
    function app(function(uint256) internal returns (uint256) f, uint256 x) internal returns (uint256) { return f(f(x)); }
    function inner1(uint256 x) internal pure returns (uint256) { return x + 1; }
    function inner2(uint256 x) internal returns (uint256) { trace = x; return x * 3; }
    function ext(uint256 x) external returns (uint256, address, bytes4) { function(uint256) external returns (uint256) f = this.direct; return (f(x), f.address, f.selector); }
    function trans(uint256 x) external returns (uint256) { tr = x; tr += 1; return tr; }
    function asm(uint256 x, uint256[] calldata d, bytes memory b) external view returns (uint256 r, uint256 s, bytes32 t, address w) {
        assembly { function sq(a) -> c { c := mul(a, a) if gt(c, 100) { leave } c := add(c, 1) } r := sq(x) for { let i := 0 } lt(i, d.length) { i := add(i, 1) } { if eq(i, 2) { continue } s := add(s, calldataload(add(d.offset, mul(i, 32)))) } t := keccak256(add(b, 0x20), mload(b)) switch mod(x, 3) case 0 { w := caller() } case 1 { w := not(0) } default { w := sload(trace.slot) } }
    }
    function rec(uint256 n) public pure returns (uint256) { n %= 20; return n < 2 ? n : rec(n - 1) + rec(n - 2); }
    function env() external payable returns (address, uint256, bytes4, uint256, uint256, address, uint256) { return (msg.sender, msg.value, msg.sig, block.chainid, block.number, tx.origin, address(this).balance); }
    function code() external view returns (bool, bool, bool) { return (address(target).codehash == keccak256(address(target).code), keccak256(type(Target).runtimeCode) == address(target).codehash, address(target).code.length == type(Target).runtimeCode.length); }
    function meta() external pure returns (string memory, bytes4, bytes4) { return (type(Flow).name, type(ITarget).interfaceId, Top.selector); }
    function scope(uint256 x) external pure returns (uint256 y) { { uint256 z = x % 9; y += z; } { uint256 z = x % 7; y += z * 10; } for (uint256 z = 0; z < 2; z++) y += z; }
}
