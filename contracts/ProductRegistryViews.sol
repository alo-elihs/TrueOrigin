// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.39;

/// @title TrueOrigin ProductRegistryViews
/// @notice Read only views for the TrueOrigin ProductRegistry, v0.8.
/// @dev The views moved out of ProductRegistry so the registry stays
///      under the 24KB Spurious Dragon size limit. This contract holds
///      no state of its own: it reads the registry through its public
///      getters, and the registry address is fixed at deploy time.
///      The scan page and the relayer call this contract for reads
///      and the registry for writes. Every view here returns exactly
///      what the v0.4 registry returned, so the scan verdicts do not
///      change, only where the code lives.
///      Deploy after the registry, with the registry address, and
///      record both addresses in deployments/amoy.json. A redeploy of
///      the registry needs a redeploy of this contract with the new
///      address, because the registry address is immutable here.
interface IProductRegistry {
    struct Product {
        string gtin;
        string serial;
        bytes32 serialHash;
        bytes32 productHash;
        address maker;
        string batch;
        uint64 expiry;
        uint64 registeredAt;
        bool deactivated;
        string deactivatedReason;
        bool concealedUsed;
        uint256 scanCount;
        bytes signature;
        address signer;
        bytes32 concealedCodeHash;
    }

    struct JourneyEvent {
        string eventType;
        string what;
        string location;
        string whenText;
        string how;
        uint64 recordedAt;
        address recorder;
    }

    struct PrefixClaimRequest {
        address claimant;
        string gs1Prefix;
        bytes32 domainProofHash;
        bytes32 gs1ProofHash;
        uint64 requestedAt;
        bool exists;
    }

    /// @notice The registry getter returns the product as a flat
    ///         tuple, not as a struct: a cross contract call declared
    ///         to return a struct reverts on this stack, while the
    ///         flat tuple decodes fine. The views contract reassembles
    ///         the struct from the tuple, see _readProduct.
    function products(bytes32 key)
        external
        view
        returns (
            string memory gtin,
            string memory serial,
            bytes32 serialHash,
            bytes32 productHash,
            address maker,
            string memory batch,
            uint64 expiry,
            uint64 registeredAt,
            bool deactivated,
            string memory deactivatedReason,
            bool concealedUsed,
            uint256 scanCount,
            bytes memory signature,
            address signer,
            bytes32 concealedCodeHash
        );

    function productExists(bytes32 key) external view returns (bool);

    /// @notice Same flat tuple rule as products, see _readEvent.
    function productEvents(bytes32 key, uint256 index)
        external
        view
        returns (
            string memory eventType,
            string memory what,
            string memory location,
            string memory whenText,
            string memory how,
            uint64 recordedAt,
            address recorder
        );

    function eventCount(bytes32 key) external view returns (uint256);

    function makerList(uint256 index) external view returns (address);

    function makerCount() external view returns (uint256);

    function makerProductKeys(address maker, uint256 index) external view returns (bytes32);

    function makerProductCount(address maker) external view returns (uint256);

    function batchKeysByMaker(bytes32 batchKey, uint256 index) external view returns (bytes32);

    function batchKeyCount(bytes32 batchKey) external view returns (uint256);

    function isMaker(address maker) external view returns (bool);

    function makerName(address maker) external view returns (string memory);

    function isOpenMaker(address maker) external view returns (bool);

    function isVerifiedMaker(address maker) external view returns (bool);

    function makerLevel(address maker) external view returns (uint8);

    function verificationEvidenceHash(address maker) external view returns (bytes32);

    function makerVerifiedAt(address maker) external view returns (uint64);

    function makerLabAttestation(address maker) external view returns (bytes32);

    function makerDeactivated(address maker) external view returns (bool);

    function makerCompanyPrefix(address maker) external view returns (string memory);

    function makerDomain(address maker) external view returns (string memory);

    function makerGs1Prefix(address maker) external view returns (string memory);

    function makerBusinessReg(address maker) external view returns (string memory);

    function productMakerLevel(bytes32 key) external view returns (uint8);

    function prefixOwner(string memory companyPrefix) external view returns (address);

    /// @notice The registry getter returns the request as a flat
    ///         tuple, not as a struct: a cross contract call declared
    ///         to return a struct reverts on this stack, while the
    ///         flat tuple decodes fine. Same rule as products, above.
    function prefixClaimRequests(string memory companyPrefix)
        external
        view
        returns (
            address claimant,
            string memory gs1Prefix,
            bytes32 domainProofHash,
            bytes32 gs1ProofHash,
            uint64 requestedAt,
            bool exists
        );

    function productKey(string memory gtin, string memory serial) external view returns (bytes32);

    function birthMessageHash(string memory gtin, string memory serial, bytes32 productHash_, string memory batch, uint64 expiry)
        external
        view
        returns (bytes32);
}

contract ProductRegistryViews {
    /// @notice v0.8: custom errors, same set as ProductRegistry, see
    ///         there. Only the three errors this contract can revert
    ///         with are defined here.
    error NotFound();
    error InvalidSignature();
    error ZeroAddress();

    IProductRegistry public immutable registry;

    /// @notice v0.8: low-s bound, half the secp256k1 curve order, same
    ///         as ProductRegistry._recoverSigner. A malleated signature
    ///         is rejected here too, so verifyProduct cannot be tricked
    ///         by a high-s signature.
    uint256 private constant MAX_SIGNATURE_S =
        0x7FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF5D576E7357A4501DDFE92F46681B20A0;

    constructor(address registry_) {
        if (registry_ == address(0)) revert ZeroAddress();
        registry = IProductRegistry(registry_);
    }

    /// @notice Read one product from the registry and reassemble the
    ///         struct from the flat tuple getter. The registry getter
    ///         returns 15 values; the views struct has the same 15
    ///         fields in the same order.
    function _readProduct(bytes32 key) internal view returns (IProductRegistry.Product memory result) {
        (
            result.gtin,
            result.serial,
            result.serialHash,
            result.productHash,
            result.maker,
            result.batch,
            result.expiry,
            result.registeredAt,
            result.deactivated,
            result.deactivatedReason,
            result.concealedUsed,
            result.scanCount,
            result.signature,
            result.signer,
            result.concealedCodeHash
        ) = registry.products(key);
    }

    /// @notice Read one journey event the same way, flat tuple to struct.
    function _readEvent(bytes32 key, uint256 index)
        internal
        view
        returns (IProductRegistry.JourneyEvent memory result)
    {
        (
            result.eventType,
            result.what,
            result.location,
            result.whenText,
            result.how,
            result.recordedAt,
            result.recorder
        ) = registry.productEvents(key, index);
    }

    /// @notice Read one pending prefix claim the same way, flat tuple
    ///         to struct.
    function _readClaimRequest(string memory companyPrefix)
        internal
        view
        returns (IProductRegistry.PrefixClaimRequest memory result)
    {
        (
            result.claimant,
            result.gs1Prefix,
            result.domainProofHash,
            result.gs1ProofHash,
            result.requestedAt,
            result.exists
        ) = registry.prefixClaimRequests(companyPrefix);
    }

    /// @notice Maker record for one address: approved, verified, open,
    ///         and the display name the maker gave at onboarding.
    /// @dev v0.4 keeps this exact 4 value shape for backward
    ///         compatibility with the v0.3 site. The verification
    ///         level is in makerVerificationLevel and
    ///         getMakerVerification. verified true maps to level 2
    ///         or 3, verified false maps to level 0 or 1.
    function makerInfo(address maker)
        external
        view
        returns (
            bool approved,
            bool verified,
            bool openMaker,
            string memory name
        )
    {
        return (
            registry.isMaker(maker),
            registry.isVerifiedMaker(maker),
            registry.isOpenMaker(maker),
            registry.makerName(maker)
        );
    }

    /// @notice v0.4: verification level for one maker.
    ///         0 Unverified, 1 Pending, 2 Verified, 3 Certified.
    function makerVerificationLevel(address maker) external view returns (uint8) {
        return registry.makerLevel(maker);
    }

    /// @notice v0.4: verification record for one maker, for the
    ///         scan page and the public verified makers list. Fixed
    ///         size values only, so the stack stays shallow. The
    ///         text fields are in getMakerProfile.
    function getMakerVerification(address maker)
        external
        view
        returns (
            uint8 level,
            bytes32 evidenceHash,
            uint64 verifiedAt,
            bytes32 labAttestationHash,
            bool deactivated
        )
    {
        return (
            registry.makerLevel(maker),
            registry.verificationEvidenceHash(maker),
            registry.makerVerifiedAt(maker),
            registry.makerLabAttestation(maker),
            registry.makerDeactivated(maker)
        );
    }

    /// @notice v0.4: text identity for one maker: company prefix,
    ///         domain, GS1 company prefix, and business registration.
    function getMakerProfile(address maker)
        external
        view
        returns (
            string memory companyPrefix,
            string memory domain,
            string memory gs1Prefix,
            string memory businessReg
        )
    {
        return (
            registry.makerCompanyPrefix(maker),
            registry.makerDomain(maker),
            registry.makerGs1Prefix(maker),
            registry.makerBusinessReg(maker)
        );
    }

    /// @notice v0.4: every maker address ever registered, in order.
    ///         The public makers list page reads this, then calls
    ///         getMakerVerification for each address.
    function getMakers() external view returns (address[] memory) {
        uint256 n = registry.makerCount();
        address[] memory list = new address[](n);
        for (uint256 i = 0; i < n; i++) {
            list[i] = registry.makerList(i);
        }
        return list;
    }

    /// @notice v0.4: product keys registered by one maker, in order.
    function getMakerProducts(address maker) external view returns (bytes32[] memory) {
        uint256 n = registry.makerProductCount(maker);
        bytes32[] memory keys = new bytes32[](n);
        for (uint256 i = 0; i < n; i++) {
            keys[i] = registry.makerProductKeys(maker, i);
        }
        return keys;
    }

    /// @notice v0.4: verification level of the maker at the time one
    ///         unit was registered. 0 means the maker was Unverified
    ///         when the unit was registered, so the scan page must
    ///         never give it a full Green, even if the maker is
    ///         verified later.
    function productVerificationLevel(string memory gtin, string memory serial)
        external
        view
        returns (uint8)
    {
        return registry.productMakerLevel(registry.productKey(gtin, serial));
    }

    /// @notice v0.4: owner of a company prefix, or the zero address
    ///         when the prefix was never claimed.
    function getPrefixOwner(string memory companyPrefix) external view returns (address) {
        return registry.prefixOwner(companyPrefix);
    }

    /// @notice v0.8: the pending prefix claim request for one prefix,
    ///         or an empty request when none is pending.
    function getPrefixClaimRequest(string memory companyPrefix)
        external
        view
        returns (
            address claimant,
            string memory gs1Prefix,
            bytes32 domainProofHash,
            bytes32 gs1ProofHash,
            uint64 requestedAt,
            bool exists
        )
    {
        IProductRegistry.PrefixClaimRequest memory req = _readClaimRequest(companyPrefix);
        return (
            req.claimant,
            req.gs1Prefix,
            req.domainProofHash,
            req.gs1ProofHash,
            req.requestedAt,
            req.exists
        );
    }

    /// @notice v0.8: whether a concealed code hash is stored for one
    ///         unit. When false, a concealed check cannot be proved:
    ///         since v0.9.2 recordScan with concealedCheck true always
    ///         reverts, and recordScanWithConcealed reverts with
    ///         NoConcealedHash. The maker can still store a hash with
    ///         setConcealedCodeHash, before first use.
    function hasConcealedCodeHash(string memory gtin, string memory serial)
        external
        view
        returns (bool)
    {
        bytes32 key = registry.productKey(gtin, serial);
        if (!registry.productExists(key)) {
            return false;
        }
        return _readProduct(key).concealedCodeHash != bytes32(0);
    }

    /// @notice Full on chain record for one unit.
    /// @dev v0.8: when the maker is deactivated, the returned record
    ///         reports the unit as deactivated, even though no per
    ///         product flag was written. Maker deactivation is a flag,
    ///         not a loop.
    function getProduct(string memory gtin, string memory serial)
        external
        view
        returns (IProductRegistry.Product memory)
    {
        bytes32 key = registry.productKey(gtin, serial);
        if (!(registry.productExists(key))) revert NotFound();
        IProductRegistry.Product memory result = _readProduct(key);
        if (registry.makerDeactivated(result.maker) && !result.deactivated) {
            result.deactivated = true;
            result.deactivatedReason = "Maker deactivated";
        }
        return result;
    }

    /// @notice Journey events for one unit, in the order they were added.
    function getEvents(string memory gtin, string memory serial)
        external
        view
        returns (IProductRegistry.JourneyEvent[] memory)
    {
        bytes32 key = registry.productKey(gtin, serial);
        if (!(registry.productExists(key))) revert NotFound();
        uint256 n = registry.eventCount(key);
        IProductRegistry.JourneyEvent[] memory events = new IProductRegistry.JourneyEvent[](n);
        for (uint256 i = 0; i < n; i++) {
            events[i] = _readEvent(key, i);
        }
        return events;
    }

    /// @notice v0.8: all product keys registered by one maker under one
    ///         batch code. The maker address is required, because a
    ///         batch code alone is shared across makers.
    function getBatchKeys(address maker, string memory batch)
        external
        view
        returns (bytes32[] memory)
    {
        bytes32 batchKey = keccak256(abi.encodePacked(maker, batch));
        uint256 n = registry.batchKeyCount(batchKey);
        bytes32[] memory keys = new bytes32[](n);
        for (uint256 i = 0; i < n; i++) {
            keys[i] = registry.batchKeysByMaker(batchKey, i);
        }
        return keys;
    }

    /// @notice Verdict inputs for scan.html, from the chain only.
    ///         exists: the serial was registered by an approved maker.
    ///         hashMatches: the stored hash equals the hash the caller
    ///         computed from the off chain record.
    ///         signatureOk: the stored signature recovers to the maker.
    ///         deactivated / concealedUsed / scanCount: as stored.
    /// @dev v0.8: deactivated is true when the unit was deactivated
    ///         itself, or when its maker was deactivated.
    function verifyProduct(
        string memory gtin,
        string memory serial,
        bytes32 expectedHash
    )
        external
        view
        returns (
            bool exists,
            bool hashMatches,
            address signer,
            bool signatureOk,
            bool deactivated,
            bool concealedUsed,
            uint256 scanCount
        )
    {
        bytes32 key = registry.productKey(gtin, serial);
        if (!registry.productExists(key)) {
            return (false, false, address(0), false, false, false, 0);
        }
        IProductRegistry.Product memory product = _readProduct(key);
        bytes32 messageHash = registry.birthMessageHash(
            product.gtin,
            product.serial,
            product.productHash,
            product.batch,
            product.expiry
        );
        address recovered = _recoverSigner(messageHash, product.signature);
        return (
            true,
            product.productHash == expectedHash,
            product.signer,
            recovered == product.maker && recovered == product.signer,
            product.deactivated || registry.makerDeactivated(product.maker),
            product.concealedUsed,
            product.scanCount
        );
    }

    /// @notice Lightweight check: is this serial known, how many times
    ///         has it been scanned, and was the concealed code used.
    function isSerialUsed(string memory gtin, string memory serial)
        external
        view
        returns (bool exists, uint256 scanCount, bool concealedUsed)
    {
        bytes32 key = registry.productKey(gtin, serial);
        if (!registry.productExists(key)) {
            return (false, 0, false);
        }
        IProductRegistry.Product memory product = _readProduct(key);
        return (true, product.scanCount, product.concealedUsed);
    }

    function _recoverSigner(bytes32 messageHash, bytes memory signature)
        internal
        pure
        returns (address)
    {
        if (!(signature.length == 65)) revert InvalidSignature();
        bytes32 r;
        bytes32 s;
        uint8 v;
        assembly {
            r := mload(add(signature, 32))
            s := mload(add(signature, 64))
            v := byte(0, mload(add(signature, 96)))
        }
        if (v < 27) {
            v += 27;
        }
        if (!(v == 27 || v == 28)) revert InvalidSignature();
        if (!(uint256(s) <= MAX_SIGNATURE_S)) revert InvalidSignature();
        bytes32 ethHash = keccak256(
            abi.encodePacked("\x19Ethereum Signed Message:\n32", messageHash)
        );
        address signer = ecrecover(ethHash, v, r, s);
        if (!(signer != address(0))) revert InvalidSignature();
        return signer;
    }
}
