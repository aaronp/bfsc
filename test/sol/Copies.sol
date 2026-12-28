// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;
/// A storage array or string given for a memory parameter is copied before the next argument runs.
library L { function msum(uint256[] memory a,uint256 b) internal pure returns(uint256){return a[0]*100+b;} } contract K { uint256 public v; constructor(uint256[] memory a,uint256 b){v=a[0]*100+b;} }
contract Copies { using L for uint256[]; struct R{uint256[] a;uint256 b;} uint256[] xs; uint256[][] zs; R[] rs; string st='abc'; bytes bs; mapping(string=>uint256) ms; event E(uint256[] a,uint256 b); event F(uint256[] indexed a,uint256 indexed b,uint256[] c,uint256 d); error Er(uint256[] a,uint256 b); constructor() payable { xs.push(3); }
 function mut() internal returns(uint256){ return ++xs[0]; } function mm(uint256[] memory a) internal pure returns(uint256){ return ++a[0]; } function smut() internal returns(string memory){ st='a much longer string than thirty-two bytes!'; return st; } function ys() internal returns(uint256[] memory){ xs.push(1); return xs; } function rt() internal returns(uint256[] memory,uint256){ return (xs, mut()); }
 function sum(uint256[] memory a,uint256 b) internal returns(uint256){return a[0]*100+b;} function sum2(uint256 c,uint256[] memory a,uint256 b) internal returns(uint256){return a[0]*100+b*10+c;} function esum(uint256[] memory a,uint256 b) external returns(uint256){return a[0]*100+b;}
 function t_call() external returns(uint256){ return sum(xs, mut()); }
 function t_call2() external returns(uint256){ return sum2(mut(), xs, mut()); }
 function t_ptr() external returns(uint256){ function(uint256[] memory,uint256) internal returns(uint256) g = sum; return g(xs, mut()); }
 function t_using_() external returns(uint256){ return xs.msum(mut()); }
 function t_stru() external returns(uint256){ R memory r = R(xs, mut()); return r.a[0]*100+r.b; }
 function t_strun() external returns(uint256){ R memory r = R({b: mut(), a: xs}); return r.a[0]*100+r.b; }
 function t_lit() external returns(uint256){ uint256[][2] memory z = [ys(), ys()]; return z[0].length; }
 function t_litst() external returns(uint256){ string[2] memory z = [st, smut()]; return bytes(z[0]).length*100+bytes(z[1]).length; }
 function t_tup() external returns(uint256){ (uint256[] memory a, uint256 b) = (xs, mut()); return a[0]*100+b; }
 function t_ret() external returns(uint256){ (uint256[] memory a, uint256 b) = rt(); return a[0]*100+b; }
 function t_enc() external returns(uint256){ return uint256(keccak256(abi.encode(xs, mut()))); }
 function t_encp() external returns(uint256){ return uint256(keccak256(abi.encodePacked(st, smut()))); }
 function t_tern() external returns(uint256){ uint256[] memory a = mut() > 0 ? xs : xs; return a[0]; }
 function t_ext() external returns(uint256){ return this.esum(xs, mut()); }
 function t_neu() external returns(uint256){ return new K(xs, mut()).v(); }
 function t_emit_() external returns(uint256){ emit E(xs, mut()); return 1; }
 function t_emit2() external returns(uint256){ emit F(xs, mut(), xs, mut()); return 1; }
 function t_concat() external returns(uint256){ return bytes(string.concat(st, smut(), st)).length; }
 function t_err() external returns(uint256){ revert Er(xs, mut()); }
 function t_asg() external returns(uint256){ uint256[] memory a; a = xs; mut(); return a[0]; }
 function t_map() external returns(uint256){ ms[st] = 5; ms[smut()] = ms[st] + 1; return ms[st]; }
 function t_memalias() external returns(uint256){ uint256[] memory a = xs; return sum(a, mm(a)); }
 function t_pushs() external returns(uint256){ uint256[][] storage z = zs; z.push(xs); z[0].push(mut()); return z[0][0]*10+z[0].length; }
 function t_pushv() external returns(uint256){ uint256 k = xs.length; xs.push() = 9; xs.push() += 4; return xs[k]*10+xs[k+1]; }
 function t_pushb() external returns(uint256){ bs.push() = 0x41; return uint8(bs[bs.length-1]); }
 function t_pushst() external returns(uint256){ R[] storage q = rs; q.push().b = 7; q.push() = R(xs, 8); return q[0].b*10+q[1].b+q[1].a[0]; }
 function t_dl() external returns(uint256){ uint256 a = xs.length; delete xs; return a + xs.length; } }
