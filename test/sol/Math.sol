// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;
type Fix is uint128;
function addFix(Fix a, Fix b) pure returns (Fix) { return Fix.wrap(Fix.unwrap(a) + Fix.unwrap(b)); }
function eqFix(Fix a, Fix b) pure returns (bool) { return Fix.unwrap(a) == Fix.unwrap(b); }
function negFix(Fix a) pure returns (Fix) { return Fix.wrap(~Fix.unwrap(a)); }
using {addFix as +, eqFix as ==, negFix as ~, twice} for Fix global;
function twice(Fix a) pure returns (Fix) { return a + a; }
uint256 constant BASE = 10 ** 18;
contract Math {
    enum Color { Red, Green, Blue }
    int8 public small = -5;
    uint8 public tiny = 250;
    function u(uint256 a, uint256 b) external pure returns (uint256, uint256, uint256) { return (a + b, a * b, a > b ? a - b : b - a); }
    function dm(uint256 a, uint256 b) external pure returns (uint256, uint256) { return (a / b, a % b); }
    function u8s(uint8 a, uint8 b) external pure returns (uint8 r) { r = a + b; r = r * 2 - 1; }
    function u128m(uint128 a, uint128 b) external pure returns (uint128) { return a * b; }
    function u200(uint200 a, uint200 b) external pure returns (uint200, uint200) { return (a - b, a * b); }
    function i(int256 a, int256 b) external pure returns (int256, int256) { return (a + b, a - b); }
    function im(int256 a, int256 b) external pure returns (int256) { return a * b; }
    function id(int256 a, int256 b) external pure returns (int256, int256) { return (a / b, a % b); }
    function i8s(int8 a, int8 b) external pure returns (int8, int8, int8) { return (a + b, a - b, a * b); }
    function i8d(int8 a, int8 b) external pure returns (int8) { return a / b; }
    function neg(int16 a) external pure returns (int16) { return -a; }
    function un(uint256 a, uint256 b, int8 c, int8 d) external pure returns (uint256, uint256, uint256, int8, int8) { unchecked { return (a + b, a - b, a * b, c * d, -c); } }
    function un8(uint8 a, int8 b) external pure returns (uint8, uint8, int8) { unchecked { a++; b--; return (a, a * 3, b / -1); } }
    function sh(uint256 a, uint8 n, int256 b, uint16 c) external pure returns (uint256, uint256, int256, int256, uint16, uint16) { return (a << n, a >> n, b << n, b >> n, c << n, c >> n); }
    function bits(bytes4 a, bytes4 b, uint8 n) external pure returns (bytes4, bytes4, bytes4, bytes4, bytes4, bool) { return (a & b, a | b, a ^ b, ~a, a << n, a < b); }
    function pw(uint256 a, uint256 b) external pure returns (uint256) { return a ** b; }
    function pw8(uint8 a, uint8 b) external pure returns (uint8) { return a ** b; }
    function p10(uint8 b) external pure returns (uint256, uint128) { return (10 ** b, uint128(2) ** b); }
    function casts(uint256 a) external pure returns (uint8, int8, address, bytes4, bytes32, uint160, bool) { return (uint8(a), int8(uint8(a)), address(uint160(a)), bytes4(uint32(a)), bytes32(a), uint160(a), a != 0); }
    function bcast(bytes32 a) external pure returns (bytes4, bytes1, uint256, bytes20, address) { return (bytes4(a), a[3], uint256(a), bytes20(a), address(bytes20(a))); }
    function at(bytes8 a, uint256 k) external pure returns (bytes1) { return a[k]; }
    function color(uint8 c) external pure returns (Color, uint8) { Color x = Color(c); return (x, uint8(x)); }
    function colorIn(Color c) external pure returns (bool, Color, Color) { return (c == Color.Blue, type(Color).max, type(Color).min); }
    function cmp(int8 a, int8 b, uint8 c, uint256 d) external pure returns (bool, bool, bool, bool, bool) { return (a < b, a >= b, c <= d, c > d, a != b); }
    function lim() external pure returns (uint256, int256, int256, int8, uint64) { return (type(uint256).max, type(int256).max, type(int256).min, type(int8).min, type(uint64).max); }
    function consts() external pure returns (uint256, uint256, uint256, int256, uint256) { return (BASE, 1.5 ether + 2 gwei, (2 ** 300) / (2 ** 298), -7 / 2 * 2 + 8, 0.5 * 10 + 7 % 4); }
    function fix(Fix a, Fix b) external pure returns (Fix, bool, Fix, Fix) { return (a + b, a == b, ~a, a.twice()); }
    function mods(uint256 a, uint256 b, uint256 m) external pure returns (uint256, uint256) { return (addmod(a, b, m), mulmod(a, b, m)); }
    function inc(uint8 a) external returns (uint8, uint8) { uint8 b = a++; uint8 c = ++a; tiny += c; small -= 1; return (b, c); }
    function logic(bool a, bool b, uint256 x) external pure returns (bool, bool, bool) { return (a && b, a || b, !a && (x > 5 || 10 / x == 2)); }
    function tern(uint8 a, uint256 b, bool c) external pure returns (uint256) { return c ? a : b; }
    function loops(uint256 n) external pure returns (uint256 s) { n %= 50; for (uint256 k = 0; k < n; ++k) { if (k == 3) continue; if (k > 20) break; s += k; } uint256 j; while (true) { if (++j > 7) break; } do { j++; if (j == 12) continue; s ^= j; } while (j < n); return s + j; }
    function mixed(uint8 a, int16 b, uint32 c) external pure returns (int16, uint32, int256) { return (int16(uint16(a)) + b, c + a, int256(b) * int32(c % 1000)); }
    function many(uint256 a, uint256 b, uint256 c, uint256 d, uint256 e, uint256 f) external pure returns (uint256 r1, uint256 r2, uint256 r3, uint256 r4, uint256 r5) {
        unchecked { uint256 x = a ^ b; uint256 y = c ^ d; uint256 z = e ^ f; uint256 w = x * y + z; uint256 v = w ^ a; uint256 t = v + b * c; uint256 s = t ^ d; uint256 q = s * e; uint256 p = q + f; uint256 o = p ^ x; uint256 n = o + y;
        r1 = n ^ z ^ a; r2 = w + v + b; r3 = t ^ s ^ c; r4 = q + p + d; r5 = o ^ n ^ e ^ f ^ x ^ y ^ z ^ w ^ v ^ t ^ s; }
    }
}
