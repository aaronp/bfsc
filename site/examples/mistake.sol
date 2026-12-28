// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract Safe {
    address owner = msg.sender;

    // "pure" promises not to look at the contract's state. This does.
    function isOwner() public pure returns (bool) {
        return msg.sender == owner;
    }
}
