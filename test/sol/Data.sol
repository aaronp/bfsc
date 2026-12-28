// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;
contract Data {
    struct In { uint64 a; bool b; address c; }
    struct Big { uint256 id; string name; In inner; uint16[] list; bytes32 h; }
    struct WithMap { uint8 k; mapping(uint256 => uint256) m; uint8 z; }
    uint8 a1; uint16 a2; address a3; bool a4; bytes5 a5; int24 a6; uint256 a7;
    uint256[] public nums; uint8[] public tiny; string public text; bytes public blob; Big[] bigs; In public one;
    mapping(address => mapping(uint256 => In)) public deep; mapping(string => uint256) public byName; mapping(bytes32 => uint256[]) public lists;
    uint16[5] public fixedArr; uint256[][] nest; In[3] ins; WithMap wm; string[] public words; mapping(uint8 => string) public names; uint24[3][2] grid; bytes3[] trip; mapping(bool => Big) bm;
    function pack(uint8 x, uint16 y, address z, bool w, bytes5 v, int24 u, uint256 t) external { a1 = x; a2 = y; a3 = z; a4 = w; a5 = v; a6 = u; a7 = t; }
    function unpack() external view returns (uint8, uint16, address, bool, bytes5, int24, uint256) { return (a1, a2, a3, a4, a5, a6, a7); }
    function bump() external { a1++; a2 += 3; a6 -= 1; delete a3; a4 = !a4; }
    function setText(string calldata s, bytes memory b) external { text = s; blob = b; }
    function copyText() external returns (string memory) { string memory t = text; blob = bytes(t); text = string(blob); return string.concat(t, "-", text); }
    function pushBlob(bytes1 b, uint256 n) external returns (uint256) { n %= 40; for (uint256 i; i < n; i++) blob.push(b); return blob.length; }
    function popBlob(uint256 n) external returns (bytes memory) { n %= 40; for (uint256 i; i < n; i++) blob.pop(); return blob; }
    function setBlob(uint256 i, bytes1 b) external returns (bytes1 old) { old = blob[i]; blob[i] = b; }
    function clearText() external { delete text; delete blob; }
    function addNums(uint256[] calldata xs) external { for (uint256 i; i < xs.length; i++) nums.push(xs[i]); }
    function setNums(uint256[] memory xs, uint8[] calldata ys) external { nums = xs; tiny = ys; }
    function popNums() external returns (uint256) { nums.pop(); tiny.pop(); return nums.length + tiny.length; }
    function getNums() external view returns (uint256[] memory, uint8[] memory) { return (nums, tiny); }
    function delNums(uint256 i) external { delete nums[i]; delete tiny; }
    function sum(uint256[] memory xs) public pure returns (uint256 s) { for (uint256 i = 0; i < xs.length; i++) { s += xs[i]; } }
    function sumC(uint256[] calldata xs, uint256 from, uint256 to) external pure returns (uint256) { return sum(xs[from:to]); }
    function setFixed(uint16[5] calldata v) external { fixedArr = v; }
    function getFixed(uint256 i) external view returns (uint16[5] memory, uint16) { return (fixedArr, fixedArr[i]); }
    function addBig(Big calldata b) external { bigs.push(b); bm[b.inner.b] = b; }
    function getBig(uint256 i) external view returns (Big memory, uint256) { return (bigs[i], bigs[i].list.length); }
    function editBig(uint256 i, string memory n, uint16 v) external { Big storage b = bigs[i]; b.name = n; b.list.push(v); b.inner.a += 1; b.inner = In(b.inner.a, !b.inner.b, msg.sender); }
    function delBig(uint256 i) external { delete bigs[i]; bigs.pop(); }
    function swapBig(uint256 i, uint256 j) external { Big memory t = bigs[i]; bigs[i] = bigs[j]; bigs[j] = t; }
    function memBig(uint256 n) external pure returns (Big memory b, Big[] memory many) { n %= 6; b.id = n; b.name = "hello"; b.list = new uint16[](n); for (uint256 i; i < n; i++) b.list[i] = uint16(i * i); b.inner = In({c: address(1), a: 7, b: true}); many = new Big[](2); many[1] = b; many[1].id = 99; }
    function setOne(In memory v) external returns (In memory old) { old = one; one = v; }
    function setDeep(address k, uint256 i, In calldata v) external { deep[k][i] = v; one = deep[k][i]; delete deep[k][i].c; }
    function setName(string calldata n, uint256 v) external { byName[n] = v; byName[string.concat(n, "!")] += v % 7; names[uint8(v)] = n; }
    function addList(bytes32 k, uint256 v) external returns (uint256) { lists[k].push(v); lists[k].push() ; return lists[k].length; }
    function nested(uint256[][] memory x) external returns (uint256[][] memory) { nest = x; return nest; }
    function nestPush(uint256[] memory x) external returns (uint256) { nest.push(x); nest.push(); nest[nest.length - 1].push(5); return nest[nest.length - 2].length; }
    function nestM(uint256[][] memory x, uint256 i, uint256 j) external pure returns (uint256, uint256[] memory) { return (x[i][j], x[i]); }
    function nestC(uint256[][] calldata x, uint256 i, uint256 j) external pure returns (uint256, uint256[] memory) { return (x[i][j], x[i]); }
    function setIns(In[3] memory v, uint256 i) external returns (In memory) { ins = v; ins[i].a = 1; return ins[i]; }
    function insOut() external view returns (In[3] memory, In[3] memory x) { x = ins; x[0].a = 77; return (ins, x); }
    function wmSet(uint256 k, uint256 v) external returns (uint256) { wm.k = 3; wm.m[k] = v; wm.z = 4; return wm.m[k] + wm.k + wm.z; }
    function setWords(string[] calldata w) external { words = w; }
    function pushWord(string memory w) external returns (string[] memory) { words.push(w); return words; }
    function setGrid(uint24[3][2] calldata g, uint256 i, uint256 j) external returns (uint24, uint24[3][2] memory) { grid = g; grid[i][j]++; return (grid[i][j], grid); }
    function trips(bytes3[] calldata t) external returns (bytes3[] memory) { trip = t; trip.push(0xabcdef); return trip; }
    function structs(In[] calldata v) external pure returns (In[] memory, uint256 s) { for (uint256 i; i < v.length; i++) { In calldata q = v[i]; s += q.a; } return (v, s); }
    function big(Big calldata b, uint256 i) external pure returns (string memory, uint16, bytes1, address, uint256) { return (b.name, b.list[i], bytes(b.name)[i], b.inner.c, b.list.length); }
    function bytesAt(bytes calldata b, uint256 i, uint256 j) external pure returns (bytes1, bytes memory, bytes4, bytes32) { return (b[i], b[i:j], bytes4(b[i:]), bytes32(b)); }
    function memBytes(bytes memory b, uint256 i, bytes1 v) external pure returns (bytes memory, bytes1, bytes3) { bytes1 o = b[i]; b[i] = v; return (b, o, bytes3(b)); }
    function lit() external pure returns (uint8[3] memory, string memory, bytes memory, bytes4, string memory) { return ([1, 2, 3], unicode"héllo ☃", hex"00ff10", "abcd", "a very long string literal that certainly does not fit into thirty-two bytes of memory"); }
    function tuples(uint256 a, uint256 b) external pure returns (uint256, uint256, uint256) { (a, b) = (b, a); (uint256 c, , uint256 d) = three(a); (, a) = (a, c + d); return (a, b, c); }
    function three(uint256 a) internal pure returns (uint256, uint256, uint256) { return (a, a / 2, a / 3); }
    function alias_() external pure returns (uint256[] memory) { uint256[] memory x = new uint256[](3); uint256[] memory y = x; y[1] = 9; return x; }
}
