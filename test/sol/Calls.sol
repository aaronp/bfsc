// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;
/// In every shape of call: what is evaluated first, and what `push()` gives.
type N is uint256; using {ad, pl as +} for N global; function ad(N a, N b) pure returns(N){return a;} function pl(N a,N b) pure returns(N){return b;} struct S{uint256 a;uint256 b;}
library L { function add(uint256 a,uint256 b) internal pure returns(uint256){return a+b;} function add3(uint256 a,uint256 b,uint256 c) internal pure returns(uint256){return a+b*2+c*3;} function len(uint256[] storage a,uint256 b) internal view returns(uint256){return a.length+b;} function go(S storage s,uint256 v) internal { s.a+=v; } }
contract Calls { using L for *; event E(uint256 a, uint256 indexed b); uint256 public n; uint256[][5] arr; S[5] ss; mapping(uint256=>mapping(uint256=>uint256)) mm; constructor() payable { arr[1].push(4); arr[2].push(3); }
 function f(uint256 v) internal returns(uint256){ n = n*10+v; return v; } function p0(uint256 a) internal returns(uint256){return f(8)+a;} function p1(uint256 a) internal returns(uint256){return f(9)+a;} function q0(uint256 a,uint256 b) internal returns(uint256){return f(8)+a;} function q1(uint256 a,uint256 b) internal returns(uint256){return f(9)+a;}
 function two() internal returns(uint256,uint256){return (f(1),f(2));} function w(uint256 a,uint256 b) external view returns(uint256){return a+b;} function sl(bytes calldata b) external returns(uint256){ b[f(1):f(4)]; return n; }
 function t_ptr() external returns(uint256){ n=0; (f(1)==1 ? p0 : p1)(f(2)); return n; }
 function t_ptr2() external returns(uint256){ n=0; (f(1)==1 ? q0 : q1)(f(2), f(3)); return n; }
 function t_using1() external returns(uint256){ n=0; f(1).add(f(2)); return n; }
 function t_using3() external returns(uint256){ n=0; f(1).add3(f(2), f(3)); return n; }
 function t_chain() external returns(uint256){ n=0; f(1).add(f(2)).add(f(3)); return n; }
 function t_named() external returns(uint256){ n=0; f(1).add3({c: f(2), b: f(3)}); return n; }
 function t_st() external returns(uint256){ n=0; arr[f(1)].len(f(2)); return n; }
 function t_push() external returns(uint256){ n=0; arr[f(1)].push(f(2)); return n; }
 function t_push2() external returns(uint256){ n=0; arr[f(1)].push() = f(2); return n; }
 function t_pop() external returns(uint256){ n=0; arr[f(1)].push(1); n = 0; arr[f(1)].pop(); return n; }
 function t_lib() external returns(uint256){ n=0; L.add(f(1), f(2)); return n; }
 function t_member() external returns(uint256){ n=0; ss[f(1)].go(f(2)); return n; }
 function t_ext() external returns(uint256){ n=0; Calls(address(uint160(f(1)*0+uint160(address(this))))).w(f(2), f(3)); return n; }
 function t_extv() external returns(uint256){ n=0; Calls(address(uint160(f(1)*0+uint160(address(this))))).w{gas: 100000 + f(2)}(f(3), f(4)); return n; }
 function t_low() external returns(uint256){ n=0; address(uint160(f(1))).call(abi.encode(f(2))); return n; }
 function t_lowv() external returns(uint256){ n=0; address(uint160(f(1)+99)).call{value: f(2), gas: f(3)*1000}(abi.encode(f(4))); return n; }
 function t_bal() external returns(uint256){ n=0; address(uint160(f(1)+99)).balance + f(2); return n; }
 function t_xfer() external returns(uint256){ n=0; payable(address(uint160(f(1)+99))).transfer(f(2)); return n; }
 function t_enc() external returns(uint256){ n=0; abi.encodeCall(Calls(address(uint160(f(1)))).w, (f(2), f(3))); return n; }
 function t_slice() external returns(uint256){ n=0; this.sl(hex"010203040506"); return n; }
 function t_wrap() external returns(uint256){ n=0; N.wrap(f(1)).ad(N.wrap(f(2))); return n; }
 function t_op() external returns(uint256){ n=0; N x = N.wrap(f(1)) + N.wrap(f(2)); x; return n; }
 function t_tern() external returns(uint256){ n=0; (f(1)==1 ? f(2) : f(3)) + f(4); return n; }
 function t_mapp() external returns(uint256){ n=0; mm[f(1)][f(2)] = mm[f(3)][f(4)]; return n; }
 function t_del() external returns(uint256){ n=0; delete mm[f(1)][f(2)]; return n; }
 function t_arrlit() external returns(uint256){ n=0; uint256[2] memory z = [f(1), f(2)]; z[f(0)] += z[f(1)]; return n; }
 function t_stru() external returns(uint256){ n=0; S memory s = S(f(1), f(2)); s.a = f(3) + s.b; (s.a, s.b) = (f(4), f(5)); return n; }
 function t_concat() external returns(uint256){ n=0; string.concat(string(abi.encode(f(1))), string(abi.encode(f(2)))); return n; }
 function t_pre() external returns(uint256){ n=0; n += f(1); n -= f(1); n = n * 2 + (n = 5) + n; return n; }
 function t_opass() external returns(uint256){ n=0; arr[f(1)][f(0)] += f(2); return n; }
 function t_ptrs() external returns(uint256){ n=0; function(uint256) internal returns (uint256) g = f; g(1) + g(2) * g(3); return n; }
 function t_newa() external returns(uint256){ n=0; new uint256[](f(1)).length + f(2); return n; }
 function t_cmpd() external returns(uint256){ n=0; uint256 y = f(1); y += y++ + ++y; n = n * 100 + y; return n; }
 function t_ret() external returns(uint256){ n=0; (uint256 a, uint256 b) = two(); n = n*100 + a*10 + b; return n; }
 function t_idxm() external returns(uint256){ n=0; uint256[] memory z = new uint256[](5); z[f(1)] = f(2); z[f(1)] = z[f(2)] + f(3); return n; }
 function t_bb() external returns(uint256){ n=0; bytes32 h = bytes32(f(1)); h[f(2)]; f(3); return n; }
 function t_expn() external returns(uint256){ n=0; f(2) ** f(3) ** f(1); return n; }
 function t_emi() external returns(uint256){ n=0; emit E(f(1).add(f(2)), f(3)); return n; } }
