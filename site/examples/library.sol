// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// Deployed once, called by many. The gaps in Shop's bytecode (__$...$__) are where its address goes.
library Prices {
    function withTax(uint256 price, uint256 percent) external pure returns (uint256) {
        return price + price * percent / 100;
    }
}

contract Shop {
    using Prices for uint256;
    mapping(string => uint256) public prices;

    function set(string calldata item, uint256 price) external {
        prices[item] = price.withTax(20);
    }
}
