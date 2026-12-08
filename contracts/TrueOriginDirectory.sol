// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.20;

/// @title TrueOriginDirectory
/// @notice Version registry for TrueOrigin ProductRegistry deployments.
/// @dev A redeploy must never orphan prior serials. Each registry
///      version is recorded here once, with its address and label, and
///      the latest version is tracked. The scan page and the relayer
///      look up the registry for the version they need: serials
///      registered on v0.4 stay readable on the v0.4 contract at its
///      recorded address, serials registered on v0.8 stay readable on
///      the v0.8 contract, and so on. Versions are small numbers: 4 is
///      v0.4, 8 is v0.8. A version can only be recorded once, so an
///      old address can never be overwritten by mistake.
///      This is not a proxy: each registry is its own immutable
///      contract, and no proxy is deployed to mainnet. The owner of
///      this directory is the same owner as the registries, and must
///      be a multisig before mainnet, see contracts/README.md.
contract TrueOriginDirectory {
    /// @notice v0.8: custom errors, same style as ProductRegistry.
    error NotOwner();
    error ZeroAddress();
    error AlreadyExists();

    address public owner;
    uint16 public latestVersion;
    mapping(uint16 => address) public registryForVersion;
    mapping(uint16 => string) public versionLabel;

    event RegistrySet(uint16 indexed version, address indexed registry, string label);
    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);

    modifier onlyOwner() {
        if (!(msg.sender == owner)) revert NotOwner();
        _;
    }

    constructor() {
        owner = msg.sender;
    }

    /// @notice Record one registry version, owner only, once per version.
    function setRegistry(uint16 version, address registry, string memory label) external onlyOwner {
        if (!(registry != address(0))) revert ZeroAddress();
        if (!(registryForVersion[version] == address(0))) revert AlreadyExists();
        registryForVersion[version] = registry;
        versionLabel[version] = label;
        if (version > latestVersion) {
            latestVersion = version;
        }
        emit RegistrySet(version, registry, label);
    }

    /// @notice Address of the newest recorded registry, or zero when
    ///         no version has been recorded yet.
    function latestRegistry() external view returns (address) {
        return registryForVersion[latestVersion];
    }

    /// @notice Transfer directory ownership, owner only. Before mainnet
    ///         this must go to a multisig, see contracts/README.md.
    function transferOwnership(address newOwner) external onlyOwner {
        if (!(newOwner != address(0))) revert ZeroAddress();
        address oldOwner = owner;
        owner = newOwner;
        emit OwnershipTransferred(oldOwner, newOwner);
    }
}
