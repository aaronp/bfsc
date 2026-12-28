// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;
/// Values with junk in their unused bits, put in memory by assembly: every use must see them clean, as in solc's
/// build. (What assembly itself sees isn't defined, and isn't compared.)
contract Dirty {
    enum E { A, B, C }
    struct S { address a; bool b; uint8 u; int16 i; bytes3 f; Dirty c; }
    event Ev(address[] a, S s, bool[] b); event In(uint8[2] indexed x);
    address[] sa; bool[] sb; S ss; uint8[2] su; int16[] si;
    function _a(uint256[] memory x) internal pure returns (address[] memory r) { assembly { r := x } }
    function _b(uint256[] memory x) internal pure returns (bool[] memory r) { assembly { r := x } }
    function _i(uint256[] memory x) internal pure returns (int16[] memory r) { assembly { r := x } }
    function _f(uint256[] memory x) internal pure returns (bytes3[] memory r) { assembly { r := x } }
    function _e(uint256[] memory x) internal pure returns (E[] memory r) { assembly { r := x } }
    function _u(uint256[2] memory x) internal pure returns (uint8[2] memory r) { assembly { r := x } }
    function _s(uint256[6] memory x) internal pure returns (S memory r) { assembly { r := x } }
    function encA(uint256[] memory x) external pure returns (address[] memory) { return _a(x); }
    function encB(uint256[] memory x) external pure returns (bool[] memory) { return _b(x); }
    function encI(uint256[] memory x) external pure returns (int16[] memory, bytes3[] memory) { return (_i(x), _f(x)); }
    function encE(uint256[] memory x) external pure returns (E[] memory) { return _e(x); }
    function encU(uint256[2] memory x) external pure returns (uint8[2] memory) { return _u(x); }
    function encS(uint256[6] memory x) external pure returns (S memory) { return _s(x); }
    function readA(uint256[] memory x) external pure returns (uint256 r) { address v = _a(x)[0]; r = uint160(v); }
    function readB(uint256[] memory x) external pure returns (bool q, uint256 t) { bool v = _b(x)[0]; q = v == true; t = _b(x)[0] ? 1 : 2; }
    function readI(uint256[] memory x) external pure returns (bool q, int256 w) { q = _i(x)[0] > 5; w = _i(x)[0]; }
    function readF(uint256[] memory x) external pure returns (bytes3 r, bool q) { r = _f(x)[0]; q = _f(x)[0] == _f(x)[1]; }
    function readE(uint256[] memory x) external pure returns (uint256 r) { E v = _e(x)[0]; r = uint256(v); }
    function readU(uint256[2] memory x) external pure returns (uint256 r, uint256 s) { r = _u(x)[1]; s = uint256(_u(x)[0]) + 1; }
    function readS(uint256[6] memory x) external pure returns (uint256 a, bool b, uint256 u, int256 i, bytes32 f, uint256 c) { S memory s = _s(x); a = uint160(s.a); b = s.b; u = s.u; i = s.i; f = s.f; c = uint160(address(s.c)); }
    function packed(uint256[] memory x) external pure returns (bytes memory, bytes memory, bytes32) { return (abi.encodePacked(_a(x)), abi.encodePacked(_i(x), _b(x)), keccak256(abi.encode(_a(x), _f(x)))); }
    function emits(uint256[] memory x, uint256[6] memory y) external { emit Ev(_a(x), _s(y), _b(x)); }
    function emitIn(uint256[2] memory x) external { emit In(_u(x)); }
    function store(uint256[] memory x, uint256[6] memory y, uint256[2] memory z) external { sa = _a(x); sb = _b(x); ss = _s(y); su = _u(z); si = _i(x); }
    function push(uint256[] memory x) external returns (address, int16) { sa.push(_a(x)[0]); si.push(_i(x)[0]); return (sa[sa.length - 1], si[si.length - 1]); }
    function calls(uint256[] memory x, uint256[6] memory y) external view returns (bytes32) { return this.sink(_a(x), _s(y)); }
    function sink(address[] calldata a, S calldata s) external pure returns (bytes32) { return keccak256(abi.encode(a, s)); }
    function err(uint256[] memory x) external pure { revert Bad(_a(x), _b(x)); } error Bad(address[] a, bool[] b);
}
