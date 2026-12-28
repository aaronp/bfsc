// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;
import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IERC20Metadata} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";
/// An ERC-1400 shaped security token (ERC-1410 partitions, ERC-1594 issue/redeem, ERC-1643 documents, ERC-1644
/// controller) for exercising the compiler. Not audited, not for real securities.
contract Security is IERC20Metadata, AccessControl {
    bytes32 public constant ISSUER = keccak256("ISSUER"); bytes32 public constant CONTROLLER = keccak256("CONTROLLER"); bytes32 public constant DEFAULT_PARTITION = "default";
    struct Document { string uri; bytes32 hash; uint256 modified; }
    string public name; string public symbol; uint8 public constant decimals = 0; uint256 public immutable granularity; uint256 public totalSupply; bool public isIssuable = true;
    mapping(address => uint256) public balanceOf; mapping(address => mapping(address => uint256)) public allowance;
    mapping(address => mapping(bytes32 => uint256)) public balanceOfByPartition; mapping(address => bytes32[]) partitions; mapping(address => mapping(bytes32 => uint256)) partitionIndex;
    mapping(address => mapping(address => bool)) operators; mapping(address => mapping(bytes32 => mapping(address => bool))) partitionOperators; mapping(address => bool) public frozen;
    mapping(bytes32 => Document) documents; bytes32[] documentNames;
    event TransferByPartition(bytes32 indexed fromPartition, address operator, address indexed from, address indexed to, uint256 value, bytes data, bytes operatorData);
    event Issued(address indexed operator, address indexed to, uint256 value, bytes data); event Redeemed(address indexed operator, address indexed from, uint256 value, bytes data);
    event ControllerTransfer(address controller, address indexed from, address indexed to, uint256 value, bytes data, bytes operatorData);
    event AuthorizedOperator(address indexed operator, address indexed holder); event RevokedOperator(address indexed operator, address indexed holder); event DocumentUpdated(bytes32 indexed name, string uri, bytes32 documentHash);
    error Refused(bytes1 code, bytes32 reason);
    constructor(string memory n, string memory s, uint256 g) { name = n; symbol = s; granularity = g; _grantRole(DEFAULT_ADMIN_ROLE, msg.sender); _grantRole(ISSUER, msg.sender); _grantRole(CONTROLLER, msg.sender); }
    modifier issuing() { if (!isIssuable) revert Refused(0x55, "not issuable"); _; }
    function canTransferByPartition(address from, address to, bytes32 p, uint256 v, bytes calldata) public view returns (bytes1, bytes32, bytes32) {
        if (balanceOfByPartition[from][p] < v) return (0x52, "insufficient balance", p); if (frozen[from]) return (0x56, "sender", p); if (to == address(0) || frozen[to]) return (0x57, "receiver", p); if (v % granularity != 0) return (0x50, "granularity", p); return (0x51, "", p); }
    function canTransfer(address to, uint256 v, bytes calldata d) external view returns (bytes1 c, bytes32 r) { (c, r, ) = canTransferByPartition(msg.sender, to, DEFAULT_PARTITION, v, d); }
    function transfer(address to, uint256 v) external returns (bool) { _spread(msg.sender, to, v); return true; }
    function transferFrom(address from, address to, uint256 v) external returns (bool) { if (!isOperator(msg.sender, from)) { uint256 a = allowance[from][msg.sender]; require(a >= v, "allowance"); if (a != type(uint256).max) allowance[from][msg.sender] = a - v; } _spread(from, to, v); return true; }
    function approve(address s, uint256 v) external returns (bool) { allowance[msg.sender][s] = v; emit Approval(msg.sender, s, v); return true; }
    function transferByPartition(bytes32 p, address to, uint256 v, bytes calldata d) external returns (bytes32) { return _move(p, msg.sender, msg.sender, to, v, d, ""); }
    function operatorTransferByPartition(bytes32 p, address from, address to, uint256 v, bytes calldata d, bytes calldata od) external returns (bytes32) { require(isOperatorForPartition(p, msg.sender, from), "not operator"); return _move(p, msg.sender, from, to, v, d, od); }
    function controllerTransfer(address from, address to, uint256 v, bytes calldata d, bytes calldata od) external onlyRole(CONTROLLER) { _spread(from, to, v); emit ControllerTransfer(msg.sender, from, to, v, d, od); }
    function issueByPartition(bytes32 p, address to, uint256 v, bytes calldata d) public onlyRole(ISSUER) issuing { require(to != address(0) && v % granularity == 0, "bad issue"); _credit(to, p, v); totalSupply += v; emit Issued(msg.sender, to, v, d); emit Transfer(address(0), to, v); }
    function issue(address to, uint256 v, bytes calldata d) external { issueByPartition(DEFAULT_PARTITION, to, v, d); }
    function redeemByPartition(bytes32 p, uint256 v, bytes calldata d) external { _debit(msg.sender, p, v); totalSupply -= v; emit Redeemed(msg.sender, msg.sender, v, d); emit Transfer(msg.sender, address(0), v); }
    function finalizeIssuance() external onlyRole(DEFAULT_ADMIN_ROLE) { isIssuable = false; }
    function freeze(address a, bool f) external onlyRole(CONTROLLER) { frozen[a] = f; }
    function partitionsOf(address a) external view returns (bytes32[] memory) { return partitions[a]; }
    function authorizeOperator(address o) external { require(o != msg.sender); operators[msg.sender][o] = true; emit AuthorizedOperator(o, msg.sender); }
    function revokeOperator(address o) external { delete operators[msg.sender][o]; emit RevokedOperator(o, msg.sender); }
    function authorizeOperatorByPartition(bytes32 p, address o) external { partitionOperators[msg.sender][p][o] = true; }
    function isOperator(address o, address h) public view returns (bool) { return o == h || operators[h][o]; }
    function isOperatorForPartition(bytes32 p, address o, address h) public view returns (bool) { return isOperator(o, h) || partitionOperators[h][p][o]; }
    function setDocument(bytes32 n, string calldata uri, bytes32 h) external onlyRole(DEFAULT_ADMIN_ROLE) { if (documents[n].modified == 0) documentNames.push(n); documents[n] = Document({uri: uri, hash: h, modified: block.number}); emit DocumentUpdated(n, uri, h); }
    function getDocument(bytes32 n) external view returns (string memory, bytes32, uint256) { Document storage d = documents[n]; return (d.uri, d.hash, d.modified); }
    function getAllDocuments() external view returns (bytes32[] memory) { return documentNames; }
    function _move(bytes32 p, address op, address from, address to, uint256 v, bytes memory d, bytes memory od) internal returns (bytes32) { (bytes1 c, bytes32 r, ) = this.canTransferByPartition(from, to, p, v, d); if (c != 0x51) revert Refused(c, r); _debit(from, p, v); _credit(to, p, v); emit TransferByPartition(p, op, from, to, v, d, od); emit Transfer(from, to, v); return p; }
    function _spread(address from, address to, uint256 v) internal { uint256 i = partitions[from].length; while (v > 0 && i > 0) { bytes32 p = partitions[from][--i]; uint256 has = balanceOfByPartition[from][p]; uint256 k = has < v ? has : v; _move(p, msg.sender, from, to, k, "", ""); v -= k; } if (v != 0) revert Refused(0x52, "insufficient balance"); }
    function _credit(address a, bytes32 p, uint256 v) internal { if (partitionIndex[a][p] == 0 && v > 0) { partitions[a].push(p); partitionIndex[a][p] = partitions[a].length; } balanceOfByPartition[a][p] += v; balanceOf[a] += v; }
    function _debit(address a, bytes32 p, uint256 v) internal { balanceOfByPartition[a][p] -= v; balanceOf[a] -= v; if (balanceOfByPartition[a][p] == 0 && partitionIndex[a][p] != 0) { uint256 i = partitionIndex[a][p]; bytes32 last = partitions[a][partitions[a].length - 1]; partitions[a][i - 1] = last; partitionIndex[a][last] = i; partitions[a].pop(); delete partitionIndex[a][p]; } }
}
