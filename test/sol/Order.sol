// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;
/// In what order are the parts of an expression evaluated? Solidity mostly leaves it open, so solc's default pipeline decides.
type Num is uint256; using {plus as +, less as <} for Num global;
function plus(Num a, Num b) pure returns (Num) { return Num.wrap(Num.unwrap(a) * 3 + Num.unwrap(b)); }
function less(Num a, Num b) pure returns (bool) { return Num.unwrap(a) < Num.unwrap(b); }
contract Kid { uint256 public v; constructor(uint256 a, uint256 b) payable { v = a * 100 + b; } function two(uint256 a, uint256 b) external payable returns (uint256) { return a + b; } }
contract Order {
    uint256 public n; uint256[8] arr; mapping(uint256 => mapping(uint256 => uint256)) m; struct S { uint256 a; uint256 b; uint256 c; } S s; Kid kid = new Kid(1, 2);
    event E(uint256 indexed a, uint256 b, uint256 indexed c, uint256 d); error R(uint256 a, uint256 b);
    constructor() payable {}
    function f(uint256 v) internal returns (uint256) { n = n * 10 + v; return v; }
    function u(uint256 v) internal returns (Num) { return Num.wrap(f(v)); }
    function g(uint256 v) internal pure returns (uint256) { require(v > 5, v == 1 ? "one" : v == 2 ? "two" : "other"); return v; }
    modifier fresh() { n = 0; _; }
    function math(uint256 k) external fresh returns (uint256, uint256) { uint256 r; k %= 12;
        if (k == 0) r = f(1) + f(2); if (k == 1) r = f(2) - f(1); if (k == 2) r = f(1) * f(2); if (k == 3) r = f(4) / f(2); if (k == 4) r = f(5) % f(3); if (k == 5) r = f(2) ** f(3);
        if (k == 6) r = f(1) << f(2); if (k == 7) r = f(9) >> f(1); if (k == 8) r = f(6) & f(3); if (k == 9) r = f(6) | f(3); if (k == 10) r = f(6) ^ f(3); if (k == 11) r = f(1) + f(2) * f(3) - f(4) / f(2); return (r, n); }
    function comps(uint256 k) external fresh returns (bool r, uint256) { k %= 7;
        if (k == 0) r = f(1) < f(2); if (k == 1) r = f(1) > f(2); if (k == 2) r = f(1) <= f(2); if (k == 3) r = f(1) >= f(2); if (k == 4) r = f(1) == f(2); if (k == 5) r = f(1) != f(2); if (k == 6) r = (f(1) == f(1) && f(2) > f(3)) || f(4) < f(5); return (r, n); }
    function own() external fresh returns (uint256, bool, uint256) { Num x = u(1) + u(2) + u(3); bool b = u(4) < u(5); return (Num.unwrap(x), b, n); }
    function fails(uint256 a, uint256 b, uint256 k) external pure returns (uint256) { k %= 5; if (k == 0) return g(a % 9) - g(b % 9); if (k == 1) return g(a % 9) <= g(b % 9) ? 1 : 0; if (k == 2) return 7 / (a % 3) + 7 % (b % 2); if (k == 3) return (a - 5) * (b / (a % 2)); return 10 ** a - g(b % 9); }
    function reads(uint256 v) external fresh returns (uint256, uint256, uint256) { n = v % 100; uint256 a = n + f(1); uint256 b = f(2) + n; uint256 x = v % 50; uint256 c = x + (x = 7) * 2 + x++ - x; return (a, b, c); }
    function index() external fresh returns (uint256) { arr[f(1)] = f(2); arr[f(3)] += f(4); m[f(5)][f(6)] = arr[f(1)]; uint256[] memory q = new uint256[](f(4)); q[f(1)] = q[f(2)] + f(3); delete arr[f(1)]; arr[f(2)]++; return n; }
    function tuples() external fresh returns (uint256, uint256, uint256) { (arr[f(1)], arr[f(2)]) = (f(3), f(4)); (uint256 a, uint256 b) = (f(5), f(6)); (a, b) = (b, a); (arr[1], arr[2]) = (arr[2], arr[1]); return (n, a * 10 + b, arr[1] * 10 + arr[2]); }
    function lists() external fresh returns (uint256, bytes32) { uint256[3] memory q = [f(1), f(2), f(3)]; S memory t = S(f(4), f(5), f(6)); s = S({c: f(7), a: f(8), b: f(9)}); return (n, keccak256(abi.encode(q, t, s))); }
    function builtins() external fresh returns (uint256, bytes32) { bytes memory b = abi.encodePacked(f(1), f(2)); b = bytes.concat(b, abi.encode(f(3), f(4))); uint256 a = addmod(f(5), f(6), f(7)) + mulmod(f(8), f(9), f(4)); return (n, keccak256(abi.encodeWithSelector(bytes4(uint32(f(1))), f(2), a, b))); }
    function emits() external fresh returns (uint256) { emit E(f(1), f(2), f(3), f(4)); emit E({d: f(5), b: f(6), a: f(7), c: f(8)}); return n; }
    function errs(uint256 k) external fresh { if (k % 3 == 0) revert R(f(1), f(2) * 100 + n); if (k % 3 == 1) require(f(1) == f(2), R(f(3), n)); revert R({b: f(1), a: n}); }
    function kids() external fresh returns (uint256, uint256, uint256) { Kid k = new Kid{value: f(1), salt: bytes32(f(2) + block.number)}(f(3), f(4)); uint256 r = Kid(kid).two{value: f(5), gas: f(6) * 100000}(f(7), f(8)); return (n, k.v(), r); }
    function pick(bool b) external fresh returns (uint256, uint256) { uint256 r = (b ? f(1) : f(2)) + (f(3) > 2 ? f(4) : f(5)); return (r, n); }
    function two(uint256 a, uint256 b, uint256 c) internal returns (uint256) { return f(a * 4 + b * 2 + c); }
    function args() external fresh returns (uint256) { two(f(1), f(2), f(3)); two({c: f(4), a: f(5), b: f(6)}); return n; }
}
