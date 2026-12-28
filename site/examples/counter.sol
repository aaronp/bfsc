// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract Counter {
    uint public count;
    event Added(address indexed by, uint n);

    function add(uint n) external {
        count += n;
        emit Added(msg.sender, n);
    }
}
