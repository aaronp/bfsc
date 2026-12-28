// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {Strings} from "@openzeppelin/contracts/utils/Strings.sol";

contract Badges is ERC721 {
    uint256 public total;

    constructor() ERC721("Badges", "BDG") {}

    function claim() external returns (uint256 id) {
        id = ++total;
        _safeMint(msg.sender, id);
    }

    function tokenURI(uint256 id) public view override returns (string memory) {
        _requireOwned(id);
        return string.concat("https://example.com/badge/", Strings.toString(id));
    }
}
