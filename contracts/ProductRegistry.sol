// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.39;

/// @title TrueOrigin ProductRegistry
/// @notice On chain registry for TrueOrigin v0.8, Polygon Amoy testnet.
/// @dev v0.8 fixes the audit findings against v0.4. The decisions are
///      documented in contracts/README.md. Summary:
///      1. recordScan: a concealed check needs proof of knowledge
///         of the concealed code. recordScanWithConcealed verifies
///         sha256(serial "|" code) against the hash stored at
///         registration. Since v0.9.2 there is no legacy path any
///         more: recordScan with concealedCheck true always reverts
///         with ConcealedProofRequired, even for a product with no
///         stored hash, because a flag must never be burned without
///         proof. Registration flows store the hash on chain with
///         registerProductWithConcealed or
///         registerBatchWithConcealed, and a unit registered without
///         one can still get a hash later with setConcealedCodeHash,
///         before first use.
///      2. verifyMaker requires level Pending plus a non-zero evidence
///         hash. addMaker no longer instantly verifies: it only works
///         while bootstrapMode is on, a test only flag the owner
///         disables after setup with disableBootstrap.
///      3. claimCompanyPrefix no longer grants a prefix. It files a
///         pending request and only the owner grants it with
///         approvePrefixClaim, after checking the GS1 and domain proof
///         off chain. A hash on chain is never proof by itself.
///      4. disputePrefix deletes the claim struct on resolution, so a
///         second dispute can be filed for the same prefix.
///      5. Batches are keyed by maker plus batch, so deactivateBatch
///         can no longer touch another maker products.
///      6. Deactivating a maker is O(1): it sets a flag, and the scan
///         views treat every product of a deactivated maker as
///         deactivated. No loop over product keys.
///      7. _register only accepts 24 character wallet serials with a
///         valid on chain checksum. Legacy serials already on chain
///         stay readable, they cannot be newly registered.
///      8. _recoverSigner rejects high-s signatures (malleability).
///      9. Owner transfer is two step, registrations can be paused,
///         and a version registry (TrueOriginDirectory) plus a
///         previousRegistry pointer keep old serials readable after
///         a redeploy. A multisig owner is required before mainnet.
///         To make room, the read only views moved to the separate
///         ProductRegistryViews contract, and the dead verification
///         evidence struct was removed. Nothing was added on top
///         without removing code elsewhere.
///      10. registerMerkleRoot registers one root for thousands of
///         serials; units are claimed on demand with a merkle proof.
///         registerBatch up to 20 is unchanged.
/// @dev v0.4 verification levels: 0 Unverified, 1 Pending, 2 Verified,
///      3 Certified. Open registration still lets any producer test,
///      but a shopper only gets a full Green from a Verified or
///      Certified maker. An Unverified maker gets Amber, never Green.
/// @dev Backward compatibility: every v0.3 function keeps its exact
///      signature and return shape, except the two functions the audit
///      forced to change: deactivateBatch and getBatchKeys now take
///      the maker address as well, because a batch string alone cannot
///      tell two makers apart. claimCompanyPrefix keeps its signature
///      but now files a pending request instead of granting the prefix.
///      recordScan keeps its signature; a concealed check must use
///      recordScanWithConcealed with the 8 character code. The
///      legacy recordScan concealed flag for products with no stored
///      hash was removed in v0.9.2: it let a stranger burn the flag
///      with no proof.
///      The verification level is exposed by makerVerificationLevel
///      and getMakerVerification, not by changing makerInfo. Only the
///      hash of an evidence pack goes on chain, never the files.
/// @dev Only the hash of a birth record goes on chain. Full product data
///      (name, maker, lab result, certificates, journey) stays off chain
///      as portable JSON, and the stored hash proves that data was not
///      changed after registration. Identity matches core/identity.js:
///      a GS1 Digital Link, GTIN (14 digits, check digit) plus a unique
///      serial per unit. Serials are wallet style: 4 company prefix
///      plus 4 product prefix plus 12 crypto random characters plus a
///      4 character SHA 256 checksum, 24 characters in total. The
///      checksum is now verified on chain in _register, so a typo or
///      a forged serial never reaches the chain. The same serial under
///      a different GTIN is a different product, because the lookup key
///      is keccak256(gtin, serial), and a duplicate serial is rejected,
///      so a collision can never be registered twice.
///      No external dependencies. ECDSA recovery is implemented inline
///      with ecrecover, so the contract deploys with plain solc.
///      Chain id 80002 is Polygon Amoy. The deploy script enforces it
///      before sending the deployment transaction.
contract ProductRegistry {
    /// @notice v0.8: custom errors, replacing revert strings, to keep
    ///         the contract under the 24KB Spurious Dragon size limit.
    ///         The error name says what went wrong; the call that
    ///         reverted says where. Off chain, ethers decodes these
    ///         from the ABI, no string matching needed.
    error NotOwner();
    error NotMaker();
    error MakerIsDeactivated();
    error NotMakerOrOwner();
    error NotPendingOwner();
    error EmptyValue();
    error ValueTooLong();
    error InvalidCompanyPrefix();
    error InvalidGtin();
    error InvalidSerial();
    error InvalidConcealedCode();
    error InvalidSignature();
    error SignatureMismatch();
    error AlreadyExists();
    error NotFound();
    error InvalidState();
    error Paused();
    error Expired();
    error BatchError();
    error ProofMismatch();
    error NoConcealedHash();
    error ConcealedProofRequired();
    error ProductIsDeactivated();
    error ZeroAddress();

    uint256 public constant AMOY_CHAIN_ID = 80002;

    /// @notice Contract version, for the version registry.
    string public constant VERSION = "0.8.0";

    address public owner;

    /// @notice v0.8: two step owner transfer. transferOwnership names
    ///         the next owner, acceptOwnership must be called by that
    ///         address. Never transfer to an address nobody controls.
    address public pendingOwner;

    /// @notice v0.8: bootstrap mode. While true, addMaker can add a
    ///         verified maker instantly, which is test only. The deploy
    ///         script disables it right after setup. Once disabled it
    ///         cannot be turned back on.
    bool public bootstrapMode = true;

    /// @notice v0.8: when true, no new product or merkle registrations.
    ///         Scans, disputes, and verification still work while paused.
    bool public registrationsPaused;

    /// @notice v0.8: address of the registry this one replaces, set
    ///         once by the owner after deploy. Serials registered on
    ///         the old contract stay readable on the old contract; the
    ///         version registry (TrueOriginDirectory) is the lookup
    ///         for which contract holds which serials.
    address public previousRegistry;

    /// @notice Makers approved by the owner. Only an approved maker can
    ///         register a birth record, and only for its own address.
    ///         v0.3: isMaker is true for both owner approved makers and
    ///         self registered open makers. isVerifiedMaker is true only
    ///         for makers the owner has approved or verified.
    mapping(address => bool) public isMaker;
    mapping(address => string) public makerName;
    mapping(address => bool) public isOpenMaker;
    mapping(address => bool) public isVerifiedMaker;

    /// @notice v0.4 verification levels. 0 Unverified: self registered,
    ///         no evidence checked, test only, never a full Green.
    ///         1 Pending: evidence submitted, waiting for human review.
    ///         2 Verified: business registration plus GS1 company prefix
    ///         plus company domain checked by a human reviewer.
    ///         3 Certified: Verified plus a lab attestation on file.
    uint8 public constant LEVEL_UNVERIFIED = 0;
    uint8 public constant LEVEL_PENDING = 1;
    uint8 public constant LEVEL_VERIFIED = 2;
    uint8 public constant LEVEL_CERTIFIED = 3;

    mapping(address => uint8) public makerLevel;
    mapping(address => bytes32) public verificationEvidenceHash;
    mapping(address => string) public makerDomain;
    mapping(address => string) public makerGs1Prefix;
    mapping(address => string) public makerBusinessReg;
    mapping(address => string) public makerCompanyPrefix;
    mapping(address => uint64) public makerVerifiedAt;
    mapping(address => bytes32) public makerLabAttestation;
    mapping(address => bool) public makerDeactivated;
    /// @notice v0.8: product keys are public so the views contract can
    ///         read them. makerProductCount is the length.
    mapping(address => bytes32[]) public makerProductKeys;
    mapping(bytes32 => uint8) public productMakerLevel;
    /// @notice v0.8: maker list is public so the views contract can
    ///         read it. makerCount is the length.
    address[] public makerList;
    mapping(address => bool) private makerListed;

    /// @notice Prefix registry. A company prefix (4 letters, e.g. SUNR)
    ///         is owned by one maker address, tied to a GS1 company
    ///         prefix. A second claim for the same prefix does not
    ///         overwrite it: it is recorded as a dispute claim and only
    ///         the owner can resolve it with disputePrefix.
    mapping(string => address) public prefixOwner;
    mapping(string => string) public prefixGs1;
    mapping(string => bytes32) public prefixDomainProof;
    mapping(string => bytes32) public prefixGs1Proof;

    struct PrefixClaim {
        address claimant;
        bytes32 proofHash;
        uint64 claimedAt;
        bool resolved;
        bool upheld;
    }
    mapping(string => PrefixClaim) public prefixClaims;

    /// @notice v0.8: owner approved prefix claim queue. claimCompanyPrefix
    ///         only files a request. The owner grants it with
    ///         approvePrefixClaim after checking the GS1 and domain proof
    ///         off chain, or rejects it with rejectPrefixClaim. The
    ///         contract never treats a hash as proof by itself.
    struct PrefixClaimRequest {
        address claimant;
        string gs1Prefix;
        bytes32 domainProofHash;
        bytes32 gs1ProofHash;
        uint64 requestedAt;
        bool exists;
    }
    mapping(string => PrefixClaimRequest) public prefixClaimRequests;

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
        /// @notice v0.8: sha256(serial "|" concealed code), set at
        ///         registration or with setConcealedCodeHash. The code
        ///         itself is never stored on chain. Zero means no
        ///         concealed code was registered for this unit.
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

    mapping(bytes32 => Product) public products;
    mapping(bytes32 => bool) public productExists;
    /// @notice v0.8: journey events are public so the views contract
    ///         can read them. eventCount is the length.
    mapping(bytes32 => JourneyEvent[]) public productEvents;
    /// @notice v0.8: batch keys are keyed by maker plus batch, never by
    ///         the batch string alone, so one maker batch recall cannot
    ///         touch another maker products that share a batch code.
    ///         Public so the views contract can read them; the key is
    ///         keccak256(maker, batch), see getBatchKeys in the views
    ///         contract. batchKeyCount is the length.
    mapping(bytes32 => bytes32[]) public batchKeysByMaker;

    /// @notice v0.8: merkle batch registration. One root covers thousands
    ///         of serials. A unit is materialised on chain on demand with
    ///         claimMerkleUnit and a merkle proof. The leaf is
    ///         keccak256(gtin, serial, productHash, batch, expiry), see
    ///         merkleLeaf. Proofs use sorted pairs, see verifyMerkleProof
    ///         and scripts/merkle-batch.mjs.
    struct MerkleBatch {
        address maker;
        uint256 count;
        uint64 expiry;
        uint64 registeredAt;
    }
    mapping(bytes32 => MerkleBatch) public merkleBatches;
    mapping(bytes32 => bytes32) public merkleRootByBatchKey;

    event MakerAdded(address indexed maker, address indexed addedBy);
    event MakerRemoved(address indexed maker, address indexed removedBy);
    event MakerRegistered(address indexed maker, string name);
    event MakerVerified(address indexed maker, address indexed verifiedBy);
    event MakerUnverified(address indexed maker, address indexed verifiedBy);
    event MakerCertified(address indexed maker, address indexed certifiedBy, bytes32 labAttestationHash);
    event VerificationRequested(address indexed maker, bytes32 evidenceHash, string gs1Prefix, string domain);
    event VerificationEvidenceSubmitted(address indexed maker, bytes32 evidenceHash);
    event PrefixClaimRequested(string companyPrefix, address indexed claimant, string gs1Prefix);
    event PrefixClaimed(string companyPrefix, address indexed maker, string gs1Prefix);
    event PrefixClaimRejected(string companyPrefix, address indexed claimant);
    event PrefixClaimFiled(string companyPrefix, address indexed claimant, bytes32 proofHash);
    event PrefixDisputeResolved(string companyPrefix, address indexed rightfulMaker, address indexed squatter, bool upheld);
    event MakerDeactivated(address indexed maker, address indexed deactivatedBy, string reason);
    event MakerReactivated(address indexed maker, address indexed reactivatedBy, string reason);
    event BatchRegistered(address indexed maker, string batch, uint256 count);
    event ProductRegistered(
        bytes32 indexed productKey,
        string gtin,
        string serial,
        bytes32 productHash,
        address indexed maker,
        string batch,
        uint64 expiry
    );
    event EventAdded(
        bytes32 indexed productKey,
        string gtin,
        string serial,
        string eventType,
        string what,
        string location
    );
    event ScanRecorded(
        bytes32 indexed productKey,
        string gtin,
        string serial,
        string place,
        bool concealedCheck,
        bool concealedAlreadyUsed,
        uint256 scanCount
    );
    event ProductDeactivated(
        bytes32 indexed productKey,
        string gtin,
        string serial,
        string reason,
        address indexed deactivatedBy
    );
    event ConcealedCodeHashSet(
        bytes32 indexed productKey,
        string gtin,
        string serial,
        bytes32 concealedCodeHash
    );
    event MerkleBatchRegistered(address indexed maker, string batch, bytes32 indexed root, uint256 count);
    event MerkleUnitClaimed(bytes32 indexed productKey, string gtin, string serial, bytes32 indexed root);
    event OwnershipTransferRequested(address indexed currentOwner, address indexed newOwner);
    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);
    event BootstrapDisabled(address indexed disabledBy);
    event RegistrationsPaused(address indexed pausedBy);
    event RegistrationsUnpaused(address indexed unpausedBy);
    event PreviousRegistrySet(address indexed previousRegistry);

    modifier onlyOwner() {
        if (!(msg.sender == owner)) revert NotOwner();
        _;
    }

    modifier onlyMaker() {
        if (!(isMaker[msg.sender])) revert NotMaker();
        if (makerDeactivated[msg.sender]) revert MakerIsDeactivated();
        _;
    }

    function _addMakerToList(address maker) internal {
        if (!makerListed[maker]) {
            makerListed[maker] = true;
            makerList.push(maker);
        }
    }

    /// @notice v0.4: the 4 letter company prefix must be plain A to Z.
    function _validCompanyPrefix(string memory prefix) internal pure returns (bool) {
        bytes memory b = bytes(prefix);
        if (b.length != 4) {
            return false;
        }
        for (uint256 j = 0; j < 4; j++) {
            uint8 c = uint8(b[j]);
            if (c < 65 || c > 90) {
                return false;
            }
        }
        return true;
    }

    /// @notice v0.8: batch lookup key, maker plus batch. A batch string
    ///         alone is not unique across makers.
    function _batchKey(address maker, string memory batch) internal pure returns (bytes32) {
        return keccak256(abi.encodePacked(maker, batch));
    }

    /// @notice v0.8: a product is effectively deactivated when it was
    ///         deactivated itself, or when its maker was deactivated.
    ///         Maker deactivation is O(1), a flag, not a loop over
    ///         product keys, so it can never run out of gas.
    function _productDeactivated(Product storage product) internal view returns (bool) {
        return product.deactivated || makerDeactivated[product.maker];
    }

    constructor() {
        owner = msg.sender;
    }

    /// @notice True when this contract is running on Polygon Amoy.
    function isAmoy() public view returns (bool) {
        return block.chainid == AMOY_CHAIN_ID;
    }

    /// @notice v0.8: lengths for the public arrays, for the views
    ///         contract. The views contract reads the arrays through
    ///         their public getters, one element at a time.
    function makerCount() external view returns (uint256) {
        return makerList.length;
    }

    function makerProductCount(address maker) external view returns (uint256) {
        return makerProductKeys[maker].length;
    }

    function eventCount(bytes32 key) external view returns (uint256) {
        return productEvents[key].length;
    }

    function batchKeyCount(bytes32 batchKey_) external view returns (uint256) {
        return batchKeysByMaker[batchKey_].length;
    }

    /// @notice Lookup key for a unit. Matches the off chain identity:
    ///         GTIN plus serial, hashed together. The serial itself is
    ///         also stored as its own hash, see serialHash.
    /// @dev Self-audit fix, unreleased: abi.encode, not abi.encodePacked,
    ///      so two different (gtin, serial) pairs can never collide by
    ///      concatenation. This changes every product key, so it only
    ///      takes effect on the next deploy. The live v0.8 contract
    ///      still uses abi.encodePacked, and its serials stay readable
    ///      on that contract, see TrueOriginDirectory.
    function productKey(string memory gtin, string memory serial)
        public
        pure
        returns (bytes32)
    {
        return keccak256(abi.encode(gtin, serial));
    }

    /// @notice keccak256 of the full serial string. The contract stores
    ///         this hash on every product, so a serial is never used as
    ///         a raw lookup key, and a duplicate serial can never be
    ///         registered twice, because productExists is keyed by the
    ///         hash of GTIN plus serial.
    function serialHash(string memory serial) public pure returns (bytes32) {
        return keccak256(bytes(serial));
    }

    /// @notice The exact message a maker signs when registering a unit.
    ///         Includes the contract address and the chain id, so a
    ///         signature cannot be replayed on another contract or chain.
    ///         Off chain, sign this hash with ethers:
    ///         wallet.signMessage(ethers.getBytes(messageHash)).
    /// @dev Self-audit fix, unreleased: abi.encode, not abi.encodePacked,
    ///      same reason as productKey. The off chain helpers in
    ///      scripts/merkle-batch.mjs, scripts/register-demo.mjs,
    ///      relayer/handler.mjs, and the tests use the keccakAbi
    ///      helper with the same types: standard ABI encoding,
    ///      then keccak256.
    function birthMessageHash(
        string memory gtin,
        string memory serial,
        bytes32 productHash_,
        string memory batch,
        uint64 expiry
    ) public view returns (bytes32) {
        return
            keccak256(
                abi.encode(
                    gtin,
                    serial,
                    productHash_,
                    batch,
                    expiry,
                    address(this),
                    block.chainid
                )
            );
    }

    /// @notice GTIN check digit, same rule as core/identity.js.
    ///         14 digits, digits at even positions (from the left) count
    ///         triple, digits at odd positions count single. The check
    ///         digit is (10 - (total % 10)) % 10.
    function validateGtin(string memory gtin) public pure returns (bool) {
        bytes memory b = bytes(gtin);
        if (b.length != 14) {
            return false;
        }
        uint256 total = 0;
        for (uint256 j = 0; j < 13; j++) {
            uint256 d = uint256(uint8(b[j])) - 48;
            if (d > 9) {
                return false;
            }
            total += (j % 2 == 0) ? d * 3 : d;
        }
        uint256 check = uint256(uint8(b[13])) - 48;
        if (check > 9) {
            return false;
        }
        return (10 - (total % 10)) % 10 == check;
    }

    /// @notice v0.8: on chain wallet serial checksum, same rule as
    ///         core/identity.js. A wallet serial is 24 characters:
    ///         8 letters A to Z for company plus product prefix, then
    ///         16 characters A to Z plus 0 to 9 for random plus
    ///         checksum. The checksum is the first 4 bytes of the
    ///         SHA 256 of the first 20 characters, each byte mapped
    ///         into the 36 character serial set by modulo 36.
    ///         Returns false for anything that is not a wallet serial,
    ///         including legacy serials, which have no checksum.
    function validateSerialChecksum(string memory serial) public pure returns (bool) {
        bytes memory b = bytes(serial);
        if (b.length != 24) {
            return false;
        }
        for (uint256 i = 0; i < 8; i++) {
            uint8 c = uint8(b[i]);
            if (c < 65 || c > 90) {
                return false;
            }
        }
        for (uint256 i = 8; i < 24; i++) {
            uint8 c = uint8(b[i]);
            bool ok = (c >= 65 && c <= 90) || (c >= 48 && c <= 57);
            if (!ok) {
                return false;
            }
        }
        bytes20 head;
        assembly {
            head := mload(add(b, 32))
        }
        bytes32 h = sha256(abi.encodePacked(head));
        for (uint256 i = 0; i < 4; i++) {
            bytes1 expected = bytes("ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789")[uint8(h[i]) % 36];
            if (expected != b[20 + i]) {
                return false;
            }
        }
        return true;
    }

    /// @notice v0.8: the read only views for makers, prefixes, products,
    ///         batches, and scan verdicts live in ProductRegistryViews,
    ///         a separate contract that reads this registry through its
    ///         public getters. They moved out to keep this contract
    ///         under the 24KB Spurious Dragon size limit. The views
    ///         contract is deployed with the registry address, and the
    ///         scan page and relayer call the views contract for reads
    ///         and this contract for writes. Nothing about the read
    ///         results changed, only where the code lives.

    /// @notice v0.3 LIVE onboarding: any producer can register itself
    ///         as a maker, with a display name, no owner approval needed
    ///         to start. A self registered maker is an open maker, not a
    ///         verified maker, until the owner verifies it. The scan page
    ///         shows the difference, so shoppers can tell a verified
    ///         maker from an open maker.
    function registerMaker(string memory name) external {
        if (!(bytes(name).length > 0)) revert EmptyValue();
        if (!(bytes(name).length <= 64)) revert ValueTooLong();
        if (isMaker[msg.sender]) revert AlreadyExists();
        isMaker[msg.sender] = true;
        isOpenMaker[msg.sender] = true;
        isVerifiedMaker[msg.sender] = false;
        makerLevel[msg.sender] = LEVEL_UNVERIFIED;
        makerName[msg.sender] = name;
        _addMakerToList(msg.sender);
        emit MakerRegistered(msg.sender, name);
        emit MakerAdded(msg.sender, msg.sender);
    }

    /// @notice v0.4: submit the verification evidence pack. Only the
    ///         hash goes on chain, never the files. The pack holds the
    ///         legal name, business registration number, GS1 company
    ///         prefix, company domain, and a company email from that
    ///         domain, plus SHA 256 hashes of the business certificate
    ///         and the GS1 certificate files. The maker moves to
    ///         Pending, level 1, until a human reviewer checks the
    ///         evidence and the owner calls verifyMaker or
    ///         certifyMaker. A maker can resubmit while Pending.
    /// @dev v0.8: the evidence text fields are not stored on chain
    ///         any more, only the evidence hash, the domain, the GS1
    ///         prefix, and the business registration. The full pack
    ///         stays off chain with the reviewer.
    function requestVerification(
        bytes32 evidenceHash,
        string memory legalName,
        string memory businessReg,
        string memory gs1Prefix,
        string memory domain,
        string memory email
    ) external onlyMaker {
        if (!(makerLevel[msg.sender] == LEVEL_UNVERIFIED || makerLevel[msg.sender] == LEVEL_PENDING)) revert InvalidState();
        if (!(evidenceHash != bytes32(0))) revert EmptyValue();
        if (!(bytes(legalName).length > 0)) revert EmptyValue();
        if (!(bytes(businessReg).length > 0)) revert EmptyValue();
        if (!(bytes(gs1Prefix).length > 0)) revert EmptyValue();
        if (!(bytes(domain).length > 0)) revert EmptyValue();
        if (!(bytes(email).length > 0)) revert EmptyValue();
        verificationEvidenceHash[msg.sender] = evidenceHash;
        makerDomain[msg.sender] = domain;
        makerGs1Prefix[msg.sender] = gs1Prefix;
        makerBusinessReg[msg.sender] = businessReg;
        makerLevel[msg.sender] = LEVEL_PENDING;
        emit VerificationRequested(msg.sender, evidenceHash, gs1Prefix, domain);
    }

    /// @notice v0.4: update the evidence hash while Pending, for
    ///         example after a reviewer asks for a clearer document.
    function submitVerificationEvidence(bytes32 evidenceHash) external onlyMaker {
        if (!(makerLevel[msg.sender] == LEVEL_PENDING)) revert InvalidState();
        if (!(evidenceHash != bytes32(0))) revert EmptyValue();
        verificationEvidenceHash[msg.sender] = evidenceHash;
        emit VerificationEvidenceSubmitted(msg.sender, evidenceHash);
    }

    /// @notice v0.8: file a company prefix claim request. The prefix is
    ///         tied to a GS1 company prefix, and the caller must supply
    ///         a domain proof hash and a GS1 proof hash. This only files
    ///         the request: the prefix is NOT granted here. The owner
    ///         grants it with approvePrefixClaim after checking the
    ///         proofs off chain, because a hash on chain is never proof
    ///         by itself, and an invented hash must not win a prefix.
    ///         A prefix that is already owned by another maker is
    ///         rejected here: a second claim must go through claimPrefix
    ///         as a dispute, and only the owner can resolve it with
    ///         disputePrefix. A maker can only claim a prefix for
    ///         itself, and only one prefix per maker in this version.
    ///         Only one pending request per prefix.
    function claimCompanyPrefix(
        string memory companyPrefix,
        string memory gs1Prefix,
        bytes32 domainProofHash,
        bytes32 gs1ProofHash
    ) external onlyMaker {
        if (!(_validCompanyPrefix(companyPrefix))) revert InvalidCompanyPrefix();
        if (!(bytes(gs1Prefix).length > 0)) revert EmptyValue();
        if (!(domainProofHash != bytes32(0))) revert EmptyValue();
        if (!(gs1ProofHash != bytes32(0))) revert EmptyValue();
        address current = prefixOwner[companyPrefix];
        if (!(current == address(0) || current == msg.sender)) revert InvalidState();
        if (!(bytes(makerCompanyPrefix[msg.sender]).length == 0 || keccak256(bytes(makerCompanyPrefix[msg.sender])) == keccak256(bytes(companyPrefix)))) revert InvalidState();
        PrefixClaimRequest storage req = prefixClaimRequests[companyPrefix];
        if (req.exists) revert InvalidState();
        prefixClaimRequests[companyPrefix] = PrefixClaimRequest({
            claimant: msg.sender,
            gs1Prefix: gs1Prefix,
            domainProofHash: domainProofHash,
            gs1ProofHash: gs1ProofHash,
            requestedAt: uint64(block.timestamp),
            exists: true
        });
        emit PrefixClaimRequested(companyPrefix, msg.sender, gs1Prefix);
    }

    /// @notice v0.8: grant a pending prefix claim, owner only. The owner
    ///         must have checked the GS1 and domain proof off chain
    ///         before calling this: the hashes on chain prove nothing
    ///         on their own. The request is deleted when granted.
    function approvePrefixClaim(string memory companyPrefix) external onlyOwner {
        PrefixClaimRequest storage req = prefixClaimRequests[companyPrefix];
        if (!(req.exists)) revert NotFound();
        address claimant = req.claimant;
        string memory gs1Prefix = req.gs1Prefix;
        bytes32 domainProofHash = req.domainProofHash;
        bytes32 gs1ProofHash = req.gs1ProofHash;
        if (!(prefixOwner[companyPrefix] == address(0) || prefixOwner[companyPrefix] == claimant)) revert InvalidState();
        delete prefixClaimRequests[companyPrefix];
        prefixOwner[companyPrefix] = claimant;
        prefixGs1[companyPrefix] = gs1Prefix;
        prefixDomainProof[companyPrefix] = domainProofHash;
        prefixGs1Proof[companyPrefix] = gs1ProofHash;
        makerCompanyPrefix[claimant] = companyPrefix;
        makerGs1Prefix[claimant] = gs1Prefix;
        emit PrefixClaimed(companyPrefix, claimant, gs1Prefix);
    }

    /// @notice v0.8: reject a pending prefix claim, owner only. The
    ///         request is deleted, so the prefix can be claimed again.
    function rejectPrefixClaim(string memory companyPrefix) external onlyOwner {
        PrefixClaimRequest storage req = prefixClaimRequests[companyPrefix];
        if (!(req.exists)) revert NotFound();
        address claimant = req.claimant;
        delete prefixClaimRequests[companyPrefix];
        emit PrefixClaimRejected(companyPrefix, claimant);
    }

    /// @notice v0.4: file a dispute claim against a prefix that
    ///         someone else already owns. The proof hash covers the
    ///         trademark and GS1 proof for the real company. Only one
    ///         open claim per prefix: a second claim while one is open
    ///         is rejected. The owner resolves it with disputePrefix.
    function claimPrefix(string memory companyPrefix, bytes32 proofHash) external onlyMaker {
        if (!(_validCompanyPrefix(companyPrefix))) revert InvalidCompanyPrefix();
        if (!(proofHash != bytes32(0))) revert EmptyValue();
        address current = prefixOwner[companyPrefix];
        if (!(current != address(0))) revert NotFound();
        if (!(current != msg.sender)) revert InvalidState();
        PrefixClaim storage claim = prefixClaims[companyPrefix];
        // v0.9.2 self-audit fix: an open dispute cannot be
        // overwritten. Before this fix, filing a second dispute
        // while one was open silently replaced the first claim,
        // so the first claimant lost their dispute with no trace.
        // The claim is deleted when it is resolved, so a dispute
        // filed after a resolution is still allowed.
        if (claim.claimant != address(0)) revert InvalidState();
        prefixClaims[companyPrefix] = PrefixClaim({
            claimant: msg.sender,
            proofHash: proofHash,
            claimedAt: uint64(block.timestamp),
            resolved: false,
            upheld: false
        });
        emit PrefixClaimFiled(companyPrefix, msg.sender, proofHash);
    }

    /// @notice v0.4: resolve a prefix dispute, owner only. When the
    ///         claim is upheld, the prefix moves to the claimant, the
    ///         squatter maker is deactivated, and every product the
    ///         squatter registered shows Red on the scan page, because
    ///         a deactivated maker deactivates their products at scan
    ///         time. When the claim is rejected, the prefix stays with
    ///         its owner and the claim is closed.
    /// @dev v0.8: the claim struct is deleted on resolution, so a
    ///         second dispute can be filed for the same prefix later.
    function disputePrefix(string memory companyPrefix, bool upholdClaim) external onlyOwner {
        PrefixClaim storage claim = prefixClaims[companyPrefix];
        if (!(claim.claimant != address(0))) revert NotFound();
        if (claim.resolved) revert InvalidState();
        address claimant = claim.claimant;
        address squatter = prefixOwner[companyPrefix];
        delete prefixClaims[companyPrefix];
        if (upholdClaim) {
            prefixOwner[companyPrefix] = claimant;
            makerCompanyPrefix[claimant] = companyPrefix;
            makerCompanyPrefix[squatter] = "";
            _deactivateMakerInternal(squatter);
            emit PrefixDisputeResolved(companyPrefix, claimant, squatter, true);
        } else {
            emit PrefixDisputeResolved(companyPrefix, squatter, claimant, false);
        }
    }

    /// @notice v0.4: deactivate a maker, owner only. Used for a proven
    ///         squatter or a fraud finding. Deactivated makers cannot
    ///         register new products, and their old products show Red
    ///         on scan.
    /// @dev v0.8: O(1). Only the maker flag is set here. The scan views
    ///         treat every product of a deactivated maker as deactivated,
    ///         so no loop over product keys is needed and this can never
    ///         run out of gas, however many products the maker has.
    function deactivateMaker(address maker, string memory reason) external onlyOwner {
        if (!(isMaker[maker])) revert NotFound();
        _deactivateMakerInternal(maker);
        emit MakerDeactivated(maker, msg.sender, reason);
    }

    /// @notice v0.8-verify: reinstate a deactivated maker, owner only,
    ///         after a successful appeal. This is the reinstatement
    ///         path the review queue uses: a deactivated maker is
    ///         restored to Pending, level 1, so the owner can call
    ///         verifyMaker again after re-checking the evidence. The
    ///         maker keeps its evidence hash, but a prefix taken away
    ///         by an upheld dispute is NOT restored here: the maker
    ///         must claim a prefix again, and the dispute winner
    ///         keeps theirs. A maker that was never deactivated
    ///         cannot be reinstated, and a reinstated maker is
    ///         Unverified until verifyMaker runs again, so its
    ///         products stay Amber, never Green, until then.
    function reactivateMaker(address maker, string memory reason) external onlyOwner {
        if (!(makerDeactivated[maker])) revert InvalidState();
        makerDeactivated[maker] = false;
        isMaker[maker] = true;
        isVerifiedMaker[maker] = false;
        makerLevel[maker] = LEVEL_PENDING;
        emit MakerReactivated(maker, msg.sender, reason);
    }

    function _deactivateMakerInternal(address maker) internal {
        makerDeactivated[maker] = true;
        isMaker[maker] = false;
        isVerifiedMaker[maker] = false;
        makerLevel[maker] = LEVEL_UNVERIFIED;
    }

    /// @notice v0.8: owner marks a maker verified, only after the maker
    ///         submitted verification evidence and is Pending. A maker
    ///         with no evidence, or one that never asked, cannot be
    ///         verified. Verified makers are shown as verified on the
    ///         scan page.
    function verifyMaker(address maker) external onlyOwner {
        if (makerDeactivated[maker]) revert MakerIsDeactivated();
        if (!(isMaker[maker])) revert NotFound();
        if (isVerifiedMaker[maker]) revert InvalidState();
        if (!(makerLevel[maker] == LEVEL_PENDING)) revert InvalidState();
        if (!(verificationEvidenceHash[maker] != bytes32(0))) revert InvalidState();
        isVerifiedMaker[maker] = true;
        makerLevel[maker] = LEVEL_VERIFIED;
        makerVerifiedAt[maker] = uint64(block.timestamp);
        emit MakerVerified(maker, msg.sender);
    }

    /// @notice v0.4: certify a maker, owner only, after a lab
    ///         attestation is on file. The lab attestation hash is
    ///         stored on chain, so the scan page can show that a lab
    ///         signed for this maker. Only a Verified maker can be
    ///         certified.
    function certifyMaker(address maker, bytes32 labAttestationHash) external onlyOwner {
        if (!(isMaker[maker])) revert NotFound();
        if (!(makerLevel[maker] == LEVEL_VERIFIED)) revert InvalidState();
        if (!(labAttestationHash != bytes32(0))) revert EmptyValue();
        makerLabAttestation[maker] = labAttestationHash;
        makerLevel[maker] = LEVEL_CERTIFIED;
        emit MakerCertified(maker, msg.sender, labAttestationHash);
    }

    function unverifyMaker(address maker) external onlyOwner {
        if (!(isVerifiedMaker[maker])) revert InvalidState();
        isVerifiedMaker[maker] = false;
        makerLevel[maker] = LEVEL_UNVERIFIED;
        emit MakerUnverified(maker, msg.sender);
    }

    /// @notice v0.8: add a maker as Verified, owner only, TEST ONLY.
    ///         Only works while bootstrapMode is on. The deploy script
    ///         disables bootstrap right after setup, so on a live
    ///         contract this function always reverts and every maker
    ///         must go through requestVerification plus verifyMaker.
    ///         Do not re-enable bootstrap on a live contract.
    function addMaker(address maker) external onlyOwner {
        if (!(bootstrapMode)) revert InvalidState();
        if (!(maker != address(0))) revert ZeroAddress();
        if (isMaker[maker]) revert AlreadyExists();
        isMaker[maker] = true;
        isVerifiedMaker[maker] = true;
        isOpenMaker[maker] = false;
        makerLevel[maker] = LEVEL_VERIFIED;
        makerVerifiedAt[maker] = uint64(block.timestamp);
        _addMakerToList(maker);
        emit MakerAdded(maker, msg.sender);
    }

    /// @notice v0.8: turn bootstrap mode off, owner only, one way.
    ///         Call this right after deploy setup, before any real
    ///         maker is onboarded.
    function disableBootstrap() external onlyOwner {
        if (!(bootstrapMode)) revert InvalidState();
        bootstrapMode = false;
        emit BootstrapDisabled(msg.sender);
    }

    function removeMaker(address maker) external onlyOwner {
        if (!(isMaker[maker])) revert InvalidState();
        isMaker[maker] = false;
        isVerifiedMaker[maker] = false;
        isOpenMaker[maker] = false;
        makerLevel[maker] = LEVEL_UNVERIFIED;
        emit MakerRemoved(maker, msg.sender);
    }

    /// @notice v0.8: propose a new owner, owner only. The new owner
    ///         must call acceptOwnership. A single key owner is for
    ///         testnet only: before mainnet, transfer ownership to a
    ///         multisig. See contracts/README.md for the exact steps.
    function transferOwnership(address newOwner) external onlyOwner {
        if (!(newOwner != address(0))) revert ZeroAddress();
        if (!(newOwner != owner)) revert InvalidState();
        pendingOwner = newOwner;
        emit OwnershipTransferRequested(owner, newOwner);
    }

    /// @notice v0.8: accept a proposed ownership transfer. Only the
    ///         address named by transferOwnership can call this.
    function acceptOwnership() external {
        if (!(msg.sender == pendingOwner)) revert NotPendingOwner();
        address oldOwner = owner;
        owner = pendingOwner;
        pendingOwner = address(0);
        emit OwnershipTransferred(oldOwner, owner);
    }

    /// @notice v0.8: pause new registrations, owner only. Scans,
    ///         disputes, and verification keep working while paused.
    function pauseRegistrations() external onlyOwner {
        if (registrationsPaused) revert InvalidState();
        registrationsPaused = true;
        emit RegistrationsPaused(msg.sender);
    }

    /// @notice v0.8: unpause new registrations, owner only.
    function unpauseRegistrations() external onlyOwner {
        if (!(registrationsPaused)) revert InvalidState();
        registrationsPaused = false;
        emit RegistrationsUnpaused(msg.sender);
    }

    /// @notice v0.8: record the registry this one replaces, owner only,
    ///         one time only. Used by the version registry so old serials
    ///         stay findable after a redeploy.
    function setPreviousRegistry(address previous) external onlyOwner {
        if (!(previousRegistry == address(0))) revert InvalidState();
        if (!(previous != address(0))) revert ZeroAddress();
        previousRegistry = previous;
        emit PreviousRegistrySet(previous);
    }

    /// @notice Register one unit. Caller must be an approved maker, and
    ///         the signature must recover to the caller, proving the maker
    ///         signed this exact birth record.
    /// @dev v0.8: the serial must be a 24 character wallet serial with
    ///         a valid checksum, checked on chain. Legacy serials such as
    ///         HON2026A001 are still readable on contracts that already
    ///         hold them, they verify by ledger lookup only, but they
    ///         cannot be newly registered here. The contract accepts
    ///         serial strings up to 32 characters in storage, but
    ///         _register now rejects anything that is not a valid wallet
    ///         serial. A serial that is already registered is rejected,
    ///         so a collision can never be registered twice.
    /// @param gtin 14 digit GTIN with a valid check digit.
    /// @param serial Unique serial for this unit, a 24 character wallet
    ///        style serial, e.g. SUNRHONELNE9GHGZMTAGR3N2.
    /// @param productHash_ keccak256 of the canonical off chain birth
    ///        record JSON. Only this hash is stored on chain.
    /// @param batch Batch code, e.g. HON2026A.
    /// @param expiry Expiry as a unix timestamp in seconds.
    /// @param signature Maker signature over birthMessageHash, made with
    ///        signMessage (Ethereum signed message prefix).
    function registerProduct(
        string memory gtin,
        string memory serial,
        bytes32 productHash_,
        string memory batch,
        uint64 expiry,
        bytes memory signature
    ) external onlyMaker returns (bytes32) {
        return _register(gtin, serial, productHash_, batch, expiry, signature, bytes32(0));
    }

    /// @notice v0.8: register one unit with its concealed code hash.
    ///         The hash is sha256(serial "|" code), see
    ///         core/identity.js concealedCodeHash. The code itself is
    ///         never sent on chain at registration. A concealed check
    ///         later must prove the code with recordScanWithConcealed.
    function registerProductWithConcealed(
        string memory gtin,
        string memory serial,
        bytes32 productHash_,
        string memory batch,
        uint64 expiry,
        bytes memory signature,
        bytes32 concealedCodeHash_
    ) external onlyMaker returns (bytes32) {
        return _register(gtin, serial, productHash_, batch, expiry, signature, concealedCodeHash_);
    }

    /// @notice v0.3 LIVE: register up to 20 units in one transaction.
    ///         All arrays must have the same length. Each unit is signed
    ///         separately, with its own birth message, so one bad unit
    ///         reverts the whole batch and no unit is half registered.
    ///         This saves gas for a producer registering a full batch.
    function registerBatch(
        string[] memory gtins,
        string[] memory serials,
        bytes32[] memory productHashes,
        string[] memory batches,
        uint64[] memory expiries,
        bytes[] memory signatures
    ) external onlyMaker returns (bytes32[] memory) {
        uint256 n = gtins.length;
        if (!(n > 0)) revert BatchError();
        if (!(n <= 20)) revert BatchError();
        if (!(serials.length == n)) revert BatchError();
        if (!(productHashes.length == n)) revert BatchError();
        if (!(batches.length == n)) revert BatchError();
        if (!(expiries.length == n)) revert BatchError();
        if (!(signatures.length == n)) revert BatchError();
        bytes32[] memory keys = new bytes32[](n);
        for (uint256 i = 0; i < n; i++) {
            keys[i] = _register(gtins[i], serials[i], productHashes[i], batches[i], expiries[i], signatures[i], bytes32(0));
        }
        emit BatchRegistered(msg.sender, batches[0], n);
        return keys;
    }

    /// @notice v0.8: register up to 20 units in one transaction, each
    ///         with its concealed code hash. Same rules as registerBatch.
    function registerBatchWithConcealed(
        string[] memory gtins,
        string[] memory serials,
        bytes32[] memory productHashes,
        string[] memory batches,
        uint64[] memory expiries,
        bytes[] memory signatures,
        bytes32[] memory concealedCodeHashes
    ) external onlyMaker returns (bytes32[] memory) {
        uint256 n = gtins.length;
        if (!(n > 0)) revert BatchError();
        if (!(n <= 20)) revert BatchError();
        if (!(serials.length == n)) revert BatchError();
        if (!(productHashes.length == n)) revert BatchError();
        if (!(batches.length == n)) revert BatchError();
        if (!(expiries.length == n)) revert BatchError();
        if (!(signatures.length == n)) revert BatchError();
        if (!(concealedCodeHashes.length == n)) revert BatchError();
        bytes32[] memory keys = new bytes32[](n);
        for (uint256 i = 0; i < n; i++) {
            keys[i] = _register(gtins[i], serials[i], productHashes[i], batches[i], expiries[i], signatures[i], concealedCodeHashes[i]);
        }
        emit BatchRegistered(msg.sender, batches[0], n);
        return keys;
    }

    function _register(
        string memory gtin,
        string memory serial,
        bytes32 productHash_,
        string memory batch,
        uint64 expiry,
        bytes memory signature,
        bytes32 concealedCodeHash_
    ) internal returns (bytes32) {
        if (registrationsPaused) revert Paused();
        if (!(validateGtin(gtin))) revert InvalidGtin();
        if (!(validateSerialChecksum(serial))) revert InvalidSerial();
        if (!(bytes(batch).length > 0)) revert BatchError();
        if (!(expiry > block.timestamp)) revert Expired();

        bytes32 key = productKey(gtin, serial);
        if (productExists[key]) revert AlreadyExists();

        bytes32 messageHash = birthMessageHash(
            gtin,
            serial,
            productHash_,
            batch,
            expiry
        );
        address signer = _recoverSigner(messageHash, signature);
        if (!(signer == msg.sender)) revert SignatureMismatch();
        if (!(isMaker[signer])) revert SignatureMismatch();

        products[key] = Product({
            gtin: gtin,
            serial: serial,
            serialHash: serialHash(serial),
            productHash: productHash_,
            maker: msg.sender,
            batch: batch,
            expiry: expiry,
            registeredAt: uint64(block.timestamp),
            deactivated: false,
            deactivatedReason: "",
            concealedUsed: false,
            scanCount: 0,
            signature: signature,
            signer: signer,
            concealedCodeHash: concealedCodeHash_
        });
        productExists[key] = true;
        batchKeysByMaker[_batchKey(msg.sender, batch)].push(key);
        makerProductKeys[msg.sender].push(key);
        productMakerLevel[key] = makerLevel[msg.sender];

        emit ProductRegistered(
            key,
            gtin,
            serial,
            productHash_,
            msg.sender,
            batch,
            expiry
        );
        return key;
    }

    /// @notice v0.8: leaf for one unit in a merkle batch. The leaf binds
    ///         the GTIN, serial, product hash, batch, and expiry, so a
    ///         proof cannot be reused for a different unit.
    /// @dev Self-audit fix, unreleased: abi.encode, not abi.encodePacked,
    ///      same reason as productKey. scripts/merkle-batch.mjs uses
    ///      the keccakAbi helper with the same types.
    function merkleLeaf(
        string memory gtin,
        string memory serial,
        bytes32 productHash_,
        string memory batch,
        uint64 expiry
    ) public pure returns (bytes32) {
        return keccak256(abi.encode(gtin, serial, productHash_, batch, expiry));
    }

    /// @notice v0.8: sorted pair merkle proof check, the same rule as
    ///         scripts/merkle-batch.mjs. Each pair is hashed with the
    ///         smaller element first, so the proof does not depend on
    ///         left or right order.
    function verifyMerkleProof(bytes32 root, bytes32 leaf, bytes32[] calldata proof)
        public
        pure
        returns (bool)
    {
        bytes32 computed = leaf;
        for (uint256 i = 0; i < proof.length; i++) {
            bytes32 element = proof[i];
            computed = computed <= element
                ? keccak256(abi.encodePacked(computed, element))
                : keccak256(abi.encodePacked(element, computed));
        }
        return computed == root;
    }

    /// @notice v0.8: register one merkle root for a whole batch, up to
    ///         thousands of serials in one transaction. The units
    ///         themselves are not stored on chain here: each unit is
    ///         materialised on demand with claimMerkleUnit and a proof.
    ///         One root per maker plus batch.
    function registerMerkleRoot(bytes32 root, string memory batch, uint256 count, uint64 expiry)
        external
        onlyMaker
    {
        if (registrationsPaused) revert Paused();
        if (!(root != bytes32(0))) revert EmptyValue();
        if (!(bytes(batch).length > 0)) revert BatchError();
        if (!(count > 0)) revert EmptyValue();
        if (!(expiry > block.timestamp)) revert Expired();
        bytes32 batchKey_ = _batchKey(msg.sender, batch);
        if (!(merkleRootByBatchKey[batchKey_] == bytes32(0))) revert AlreadyExists();
        if (!(merkleBatches[root].maker == address(0))) revert AlreadyExists();
        merkleBatches[root] = MerkleBatch({
            maker: msg.sender,
            count: count,
            expiry: expiry,
            registeredAt: uint64(block.timestamp)
        });
        merkleRootByBatchKey[batchKey_] = root;
        emit MerkleBatchRegistered(msg.sender, batch, root, count);
    }

    /// @notice v0.8: materialise one unit from a merkle batch on chain.
    ///         The caller must be the maker that registered the root for
    ///         this batch, the leaf must be in the root, and the unit is
    ///         then registered exactly like registerProduct, including
    ///         the signature and serial checksum checks. A claimed unit
    ///         cannot be claimed twice, because the serial is then
    ///         already registered.
    function claimMerkleUnit(
        string memory gtin,
        string memory serial,
        bytes32 productHash_,
        string memory batch,
        uint64 expiry,
        bytes memory signature,
        bytes32[] calldata proof
    ) external onlyMaker returns (bytes32) {
        bytes32 root = merkleRootByBatchKey[_batchKey(msg.sender, batch)];
        if (!(root != bytes32(0))) revert NotFound();
        bytes32 leaf = merkleLeaf(gtin, serial, productHash_, batch, expiry);
        if (!(verifyMerkleProof(root, leaf, proof))) revert ProofMismatch();
        bytes32 key = _register(gtin, serial, productHash_, batch, expiry, signature, bytes32(0));
        emit MerkleUnitClaimed(key, gtin, serial, root);
        return key;
    }

    /// @notice v0.8: store the concealed code hash for one unit, maker
    ///         or owner only, only while the concealed code has not been
    ///         used. The hash is sha256(serial "|" code), the code
    ///         itself is never sent on chain. Use this for units
    ///         registered with registerProduct or registerBatch, which
    ///         take no concealed hash. Prefer registerProductWithConcealed
    ///         or registerBatchWithConcealed to set it at registration.
    function setConcealedCodeHash(
        string memory gtin,
        string memory serial,
        bytes32 concealedCodeHash_
    ) external {
        bytes32 key = productKey(gtin, serial);
        if (!(productExists[key])) revert NotFound();
        Product storage product = products[key];
        if (!(msg.sender == product.maker || msg.sender == owner)) revert NotMakerOrOwner();
        if (product.concealedUsed) revert InvalidState();
        if (!(concealedCodeHash_ != bytes32(0))) revert EmptyValue();
        product.concealedCodeHash = concealedCodeHash_;
        emit ConcealedCodeHashSet(key, gtin, serial, concealedCodeHash_);
    }

    /// @notice Add one journey event, in EPCIS 2.0 shape: what, when,
    ///         where, why (here stored as how). Only the maker that
    ///         registered the unit, or the owner, can add events.
    function addEvent(
        string memory gtin,
        string memory serial,
        string memory eventType,
        string memory what,
        string memory location,
        string memory whenText,
        string memory how
    ) external {
        bytes32 key = productKey(gtin, serial);
        if (!(productExists[key])) revert NotFound();
        Product storage product = products[key];
        if (_productDeactivated(product)) revert ProductIsDeactivated();
        if (!(msg.sender == product.maker || msg.sender == owner)) revert NotMakerOrOwner();
        productEvents[key].push(
            JourneyEvent({
                eventType: eventType,
                what: what,
                location: location,
                whenText: whenText,
                how: how,
                recordedAt: uint64(block.timestamp),
                recorder: msg.sender
            })
        );
        emit EventAdded(key, gtin, serial, eventType, what, location);
    }

    /// @notice Record one scan. Anyone can call this, because a shopper
    ///         has no wallet and no account. In the live scan page this
    ///         call is made by a relayer or batched, so the shopper still
    ///         scans free.
    /// @dev v0.9.2 self-audit fix: the legacy branch is gone. A
    ///         concealed check here always reverts with
    ///         ConcealedProofRequired, even when no concealed code hash
    ///         is stored for the unit. Before this fix, a product with
    ///         no stored hash let any stranger burn the concealed flag
    ///         with no proof, just by passing concealedCheck true, and
    ///         both registration flows, the producer page wallet flow
    ///         and the relayer, registered without storing a hash on
    ///         chain, so the hole was reachable for every new product.
    ///         Registration now stores the hash on chain, and a
    ///         concealed check must prove the code with
    ///         recordScanWithConcealed. A unit registered before the
    ///         fix, with no hash, can still get one from its maker with
    ///         setConcealedCodeHash, before first use. Until then its
    ///         concealed code cannot be checked, and the scan page says
    ///         so instead of treating it as a first use. A plain scan,
    ///         concealedCheck false, is unchanged.
    function recordScan(
        string memory gtin,
        string memory serial,
        string memory place,
        bool concealedCheck
    ) external returns (uint256) {
        bytes32 key = productKey(gtin, serial);
        if (!(productExists[key])) revert NotFound();
        Product storage product = products[key];
        bool alreadyUsed = false;
        if (concealedCheck) {
            revert ConcealedProofRequired();
        }
        product.scanCount += 1;
        emit ScanRecorded(
            key,
            gtin,
            serial,
            place,
            concealedCheck,
            alreadyUsed,
            product.scanCount
        );
        return product.scanCount;
    }

    /// @notice v0.8: record a concealed code check with proof of
    ///         knowledge. The caller supplies the 8 character code, and
    ///         the contract checks sha256(serial "|" code) against the
    ///         hash stored at registration. A wrong code reverts and
    ///         spends no state change. A right code marks the concealed
    ///         code as used on first use; a second check with the same
    ///         code is recorded with concealedAlreadyUsed set, which is
    ///         what makes a copied code show Red on the next scan.
    ///         Anyone can call this, because a shopper has no wallet,
    ///         but only someone who knows the code can pass the check.
    function recordScanWithConcealed(
        string memory gtin,
        string memory serial,
        string memory place,
        string memory code
    ) external returns (uint256) {
        bytes32 key = productKey(gtin, serial);
        if (!(productExists[key])) revert NotFound();
        Product storage product = products[key];
        if (!(product.concealedCodeHash != bytes32(0))) revert NoConcealedHash();
        bytes memory codeBytes = bytes(code);
        if (!(codeBytes.length == 8)) revert InvalidConcealedCode();
        for (uint256 i = 0; i < 8; i++) {
            uint8 c = uint8(codeBytes[i]);
            bool ok = (c >= 65 && c <= 90) || (c >= 48 && c <= 57);
            if (!(ok)) revert InvalidConcealedCode();
        }
        bytes32 hash = sha256(abi.encodePacked(serial, "|", code));
        if (!(hash == product.concealedCodeHash)) revert ProofMismatch();
        bool alreadyUsed = product.concealedUsed;
        if (!alreadyUsed) {
            product.concealedUsed = true;
        }
        product.scanCount += 1;
        emit ScanRecorded(
            key,
            gtin,
            serial,
            place,
            true,
            alreadyUsed,
            product.scanCount
        );
        return product.scanCount;
    }

    /// @notice Deactivate one unit, for a recall, a theft report, or a
    ///         compromised code. Only the maker that registered it, or
    ///         the owner, can do this.
    function deactivateProduct(
        string memory gtin,
        string memory serial,
        string memory reason
    ) external {
        bytes32 key = productKey(gtin, serial);
        if (!(productExists[key])) revert NotFound();
        Product storage product = products[key];
        if (!(msg.sender == product.maker || msg.sender == owner)) revert NotMakerOrOwner();
        if (_productDeactivated(product)) revert InvalidState();
        product.deactivated = true;
        product.deactivatedReason = reason;
        emit ProductDeactivated(key, gtin, serial, reason, msg.sender);
    }

    /// @notice v0.8: deactivate a whole batch at once, for a recall.
    ///         Owner only, because a batch recall is a regulator or
    ///         platform action, not a single maker action. The maker
    ///         address is required: a batch code alone is shared across
    ///         makers, so only that maker products in the batch are
    ///         deactivated.
    function deactivateBatch(address maker, string memory batch, string memory reason)
        external
        onlyOwner
        returns (uint256)
    {
        bytes32[] storage keys = batchKeysByMaker[_batchKey(maker, batch)];
        if (!(keys.length > 0)) revert NotFound();
        uint256 count = 0;
        for (uint256 i = 0; i < keys.length; i++) {
            Product storage product = products[keys[i]];
            if (!product.deactivated) {
                product.deactivated = true;
                product.deactivatedReason = reason;
                count += 1;
                emit ProductDeactivated(
                    keys[i],
                    product.gtin,
                    product.serial,
                    reason,
                    msg.sender
                );
            }
        }
        return count;
    }

    /// @notice v0.8: the product, batch, and scan verdict views
    ///         (getProduct, getEvents, getBatchKeys, verifyProduct,
    ///         isSerialUsed) live in ProductRegistryViews. See the
    ///         note above the maker views.

    /// @notice v0.8: signature recovery with a low-s check, so a
    ///         malleated signature (s replaced by n minus s, v flipped)
    ///         is rejected instead of recovering to the same signer.
    ///         The bound is half the secp256k1 curve order.
    uint256 private constant MAX_SIGNATURE_S =
        0x7FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF5D576E7357A4501DDFE92F46681B20A0;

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
