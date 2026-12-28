// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;
// Libraries that are deployed by themselves and called by delegatecall.

interface IThing { function n(uint a) external returns (uint); }
enum Mode { Off, On, Both }
type Price is uint128;
struct Top { uint8 a; Mode m; string s; }
event Seen(address indexed who, uint v, bytes data);
error Bad(uint code, string why);

library Inner {
    function twice(uint a) external pure returns (uint) { return a * 2; }
    function bump(uint[] storage q, uint v) public returns (uint n) { q.push(v); return q.length; }
}
library Logic {
    using Inner for uint; using Inner for uint[];
    enum Kind { A, B, C }
    struct Item { uint64 id; Kind kind; IThing who; Price price; bytes note; uint[] list; }
    struct Book { mapping(uint => Item) items; mapping(address => mapping(Mode => uint)) seen; uint count; uint[] log; }
    uint constant STEP = 7;
    uint public constant K = STEP + 1;

    function put(Book storage b, uint64 id, Kind k, bytes calldata note, uint[] memory list) external returns (uint) {
        Item storage i = b.items[id];
        i.id = id; i.kind = k; i.note = note; i.list = list; i.who = IThing(msg.sender); i.price = Price.wrap(uint128(id) * 3);
        b.count++; b.seen[msg.sender][Mode.Both] += STEP;
        emit Seen(msg.sender, b.log.bump(uint(id).twice()), msg.data[4:36]);
        return b.log.length;
    }
    function at(Book storage b, uint id) public view returns (Item memory) { return b.items[id]; }
    function slot(Book storage b, uint id) external view returns (Item storage i, uint[] storage l) { i = b.items[id]; l = b.log; }
    function onlySlot(Book storage b, uint id) external view returns (Item storage) { return b.items[id]; }
    function mapped(mapping(address => mapping(Mode => uint)) storage m, address a, Mode x) external returns (uint) { return m[a][x] += 2; }
    function nested(uint[][2] storage u, bytes[] storage z, uint a) external { u[a % 3].push(a); z.push(abi.encode(a)); }
    function str(Top storage t, bytes storage b, string memory v) external { t.s = v; b.push(0x41); }
    function names(Mode m, IThing t, Price p, Top[] memory y, Kind[2] calldata z) external pure returns (Kind, Mode, IThing, Price, Top memory) {
        return (z[1], m, t, p, y[0]);
    }
    function tops(Kind k, Top calldata x, Top memory y) external pure returns (Top memory, Mode, uint) { return (k == Kind.B ? x : y, x.m, uint(k) + bytes(y.s).length); }
    function many(uint a, uint b, uint c, uint d, uint e, uint f, uint g) external pure returns (uint, uint, uint) { unchecked { return (a - b, c * d + e, f ^ g); } }
    function fail(uint how) external { if (how == 0) revert Bad(how, "zero"); if (how == 1) revert(); if (how == 2) revert("two"); assert(how != 3); if (how == 4) payable(msg.sender).transfer(type(uint).max); }
    function who() public view returns (address, address) { return (msg.sender, address(this)); }
    function paid() public returns (uint) { emit Seen(msg.sender, address(this).balance, ""); return msg.value; }
    // overloads that only their types tell apart
    function pick(uint8) external pure returns (uint) { return 1; }
    function pick(Kind) external pure returns (uint) { return 2; }
    function pick(uint[] storage q) external view returns (uint) { return 3 + q.length; }
    function pick(uint[] memory q, uint) external pure returns (uint) { return 4 + q.length; }
    function pick(uint a, uint b, uint c) internal pure returns (uint) { return a ^ b ^ c; }
    function own(uint a) public pure returns (uint) { return hidden(a) + a; }
    function ownTwice(uint a) external pure returns (uint) { return own(own(a)); }
    function hidden(uint a) private pure returns (uint) { return a / 3; }
    function cb(function(uint) external returns (uint) f, uint a) external returns (uint) { return f(a) + 1; }
    function data(bytes calldata d) external pure returns (bytes calldata) { return d[1:]; }
}
library Pure { function only(uint a) internal pure returns (uint) { return a + 1; } }

contract Child { uint public immutable v; constructor(uint a) { v = Inner.twice(a); } function again() external view returns (uint) { return Inner.twice(v); } }

contract Linked {
    using Logic for Logic.Book; using Logic for uint; using Logic for *; using Inner for uint; using Inner for uint[];
    Logic.Book book; uint[] arr; uint[][2] u; bytes[] z; bytes b; uint8 n; Top top; uint public immutable start = Inner.twice(21); uint[3] trail;
    constructor() payable { arr.push(4); top = Top(1, Mode.On, "in storage"); book.put(1, Logic.Kind.B, hex"0102", arr); }

    function put(uint64 id, Logic.Kind k, bytes calldata note, uint[] calldata list) external returns (uint) { return book.put(id, k, note, list); }
    function putNamed(uint64 id) external returns (uint) { return Logic.put({id: id, b: book, note: bytes("named"), k: Logic.Kind.A, list: arr}); }
    function at(uint id) external view returns (Logic.Item memory) { return book.at(id); }
    function slot(uint id) external returns (uint, uint) { (Logic.Item storage i, uint[] storage l) = book.slot(id); i.list.push(9); l.push(8); return (i.list.length, l.length); }
    function onlySlot(uint id) external returns (uint) { Logic.onlySlot(book, id).id++; return Logic.onlySlot(book, id).id; }
    function mapped(address a, Mode m) external returns (uint) { return Logic.mapped(book.seen, a, m); }
    function nested(uint a) external returns (uint, uint) { Logic.nested(u, z, a); return (u[0].length, z.length); }
    function str(string calldata v) external returns (string memory, bytes memory) { Logic.str(top, b, v); return (top.s, b); }
    function names(Mode m, IThing t, Price p, Top[] calldata y, Logic.Kind[2] calldata q) external pure returns (Logic.Kind, Mode, IThing, Price, Top memory) { return Logic.names(m, t, p, y, q); }
    function tops(Logic.Kind k, Top calldata x, Top calldata y) external pure returns (Top memory, Mode, uint) { return Logic.tops(k, x, y); }
    function stored(Logic.Kind k, Top memory y) external view returns (Top memory a, Mode m, Top memory b_, Mode m2) { (a, m, ) = Logic.tops(k, top, y); (b_, m2, ) = Logic.tops(k, y, top); }
    function many(uint a) external returns (uint x, uint y, uint w) { (x, y, w) = Logic.many(a, n++, n, n++, n, a, n); }
    function fail(uint how) external { Logic.fail(how); }
    function trying(uint how) external returns (uint r, bytes memory e) { try Logic.fail(how) { r = 1; } catch Error(string memory x) { return (2, bytes(x)); } catch Panic(uint x) { r = x; } catch (bytes memory x) { return (3, x); } }
    function tryValue(uint a) external returns (uint r) { try a.twice() returns (uint x) { r = x; } catch Panic(uint x) { r = x; } }
    function tryPut(uint64 id) external returns (uint r) { try book.put(id, Logic.Kind.C, "", arr) returns (uint x) { r = x; } catch { r = 99; } }
    function who() external view returns (address, address) { return Logic.who(); }
    function paid() external payable returns (uint) { return Logic.paid(); }
    function pick(uint8 a, Logic.Kind k) external view returns (uint, uint, uint, uint, uint) { return (Logic.pick(a), Logic.pick(k), Logic.pick(arr), Logic.pick(arr, 1), Logic.pick(a, 2, 3)); }
    function own(uint a) external pure returns (uint) { return Logic.ownTwice(a) + a.own() + Pure.only(a); }
    function inc(uint a) external returns (uint) { return a + arr.length; }
    function cb(uint a) external returns (uint) { return Logic.cb(this.inc, a); }
    function data(bytes calldata d) external pure returns (bytes memory, uint) { return (Logic.data(d), d.data().length); }
    function selectors() external pure returns (bytes4, bytes4, bytes4, bytes4, bytes4) { return (Logic.put.selector, Logic.names.selector, Logic.mapped.selector, Logic.at.selector, Inner.bump.selector); }
    function next() internal returns (uint) { return arr.bump(arr.length); }
    // what is evaluated first
    function order(uint a) external returns (uint x, uint y, uint w) { unchecked { (x, y, w) = Logic.many(next(), next() * a, 1, 2, next(), 0, next()); } }
    function order(uint a, bool c) external returns (uint r) { r = arr.bump(c ? arr.bump(a) : arr.length) + arr.bump(arr.bump(1)); }
    function child(uint a) external returns (uint, uint) { Child c = new Child(a); return (c.v(), c.again()); }
    mapping(string => uint) byName;
    function child(string calldata n, uint a) external returns (uint) { byName[n] = a / 2; return new Child(byName[n]).v() + new Child(byName[n] / 2).again(); }
    function loop(uint8 k) external returns (uint t) { for (uint i; i < k % 9; i++) t += i.twice().twice() + Inner.bump(arr, i); }
    // straight at the libraries: a function that may change the chain refuses
    function direct(uint8 k, uint a, uint c, uint cut) external returns (bool x, bytes memory y, bool v, bytes memory w) {
        bytes4[11] memory all = [Logic.paid.selector, Logic.who.selector, Logic.onlySlot.selector, Logic.fail.selector, Logic.own.selector, Logic.ownTwice.selector, Inner.twice.selector, Inner.bump.selector, Logic.mapped.selector, Logic.at.selector, bytes4(0x01020304)];
        bytes memory d = abi.encodePacked(all[k % 11], a % 20, c, uint(2)); if (cut < 100) assembly { mstore(d, cut) }
        address to = k % 11 == 6 || k % 11 == 7 ? address(Inner) : address(Logic);
        (x, y) = to.call(d); (v, w) = to.delegatecall(d);
    }
    function libs() external pure returns (address, address) { return (address(Logic), address(Inner)); }
}
