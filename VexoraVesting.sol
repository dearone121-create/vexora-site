// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;
interface IERC20 { function transfer(address,uint256) external returns(bool); function balanceOf(address) external view returns(uint256); }
contract VexoraVesting {
    IERC20 public token;
    address public beneficiary;
    uint256 public start;
    uint256 public duration;
    uint256 public total;
    uint256 public released;
    constructor(address _token, address _beneficiary, uint256 _durationDays) {
        token = IERC20(_token);
        beneficiary = _beneficiary;
        start = block.timestamp;
        duration = _durationDays * 1 days;
    }
    function fund() external { total = token.balanceOf(address(this)); }
    function vested() public view returns(uint256) {
        if (block.timestamp >= start + duration) return total;
        return total * (block.timestamp - start) / duration;
    }
    function release() external {
        uint256 amount = vested() - released;
        require(amount > 0, "nothing");
        released += amount;
        require(token.transfer(beneficiary, amount), "transfer failed");
    }
}
