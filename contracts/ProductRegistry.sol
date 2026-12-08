// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.20;

/// @title TrueOrigin ProductRegistry
/// @notice On chain registry for TrueOrigin v0.4, Polygon Amoy testnet.
/// @dev v0.4 adds verified makers. v0.3 is LIVE, not demo: any producer
///      can self register as a maker with registerMaker, and register
///      up to 20 units in one transaction with registerBatch.
/// @dev v0.4 verification levels: 0 Unverified, 1 Pending, 2 Verified,
///      3 Certified. Open registration still lets any producer test,
///      but a shopper only gets a full Green from a Verified or
///      Certified maker. An Unverified maker gets Amber, never Green.
///      A company prefix is not first come: it is tied to a GS1 company
///      prefix and a company domain, and a second claim for the same
///      prefix is a dispute the owner must resolve. A scammer who
///      registers first with a real company name can be deactivated,
///      with their products, by disputePrefix.
/// @dev Backward compatibility: every v0.3 function keeps its exact
///      signature and return shape, so the live v0.3 site and its
///      tests keep working against the v0.4 contract. The verification
///      level is exposed by the NEW functions makerVerificationLevel
///      and getMakerVerification, not by changing makerInfo, and the
///      unverified flag for a product is exposed by the NEW view
///      productVerificationLevel, not by changing getProduct. Only
///      the hash of an evidence pack goes on chain, never the files.
/// @dev Only the hash of a birth record goes on chain. Full product data
///      (name, maker, lab result, certificates, journey) stays off chain
///      as portable JSON, and the stored hash proves that data was not
///      changed after registration. Identity matches core/identity.js:
///      a GS1 Digital Link, GTIN (14 digits, check digit) plus a unique
///      serial per unit. Serials are wallet style in v0.2: 4 company
///      prefix plus 4 product prefix plus 12 crypto random characters
///      plus a 4 character SHA 256 checksum, 24 characters in total.
///      The checksum is verified off chain before registration, so a
///      typo or a forged serial never reaches the chain. The same serial
///      under a different GTIN is a different product, because the lookup
///      key is keccak256(gtin, serial), and a duplicate serial is
///      rejected, so a collision can never be registered twice.
///      No external dependencies. ECDSA recovery is implemented inline
///      with ecrecover, so the contract deploys with plain solc.
///      Chain id 80002 is Polygon Amoy. The deploy script enforces it
///      before sending the deployment transaction.
contract ProductRegistry {
    uint256 public constant AMOY_CHAIN_ID = 80002;

    address public owner;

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
    mapping(address => bytes32[]) private makerProductKeys;
    mapping(bytes32 => uint8) public productMakerLevel;
    address[] private makerList;
    mapping(address => bool) private makerListed;

    struct VerificationEvidence {
        bytes32 evidenceHash;
        string legalName;
        string businessReg;
        string gs1Prefix;
        string domain;
        string email;
        uint64 submittedAt;
    }
    mapping(address => VerificationEvidence) private verificationEvidence;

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

    mapping(bytes32 => Product) private products;
    mapping(bytes32 => bool) public productExists;
    mapping(bytes32 => JourneyEvent[]) private productEvents;
    mapping(string => bytes32[]) private batchKeys;

    event MakerAdded(address indexed maker, address indexed addedBy);
    event MakerRemoved(address indexed maker, address indexed removedBy);
    event MakerRegistered(address indexed maker, string name);
    event MakerVerified(address indexed maker, address indexed verifiedBy);
    event MakerUnverified(address indexed maker, address indexed verifiedBy);
    event MakerCertified(address indexed maker, address indexed certifiedBy, bytes32 labAttestationHash);
    event VerificationRequested(address indexed maker, bytes32 evidenceHash, string gs1Prefix, string domain);
    event VerificationEvidenceSubmitted(address indexed maker, bytes32 evidenceHash);
    event PrefixClaimed(string companyPrefix, address indexed maker, string gs1Prefix);
    event PrefixClaimFiled(string companyPrefix, address indexed claimant, bytes32 proofHash);
    event PrefixDisputeResolved(string companyPrefix, address indexed rightfulMaker, address indexed squatter, bool upheld);
    event MakerDeactivated(address indexed maker, address indexed deactivatedBy, string reason);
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

    modifier onlyOwner() {
        require(msg.sender == owner, "TrueOrigin: caller is not the owner");
        _;
    }

    modifier onlyMaker() {
        require(isMaker[msg.sender], "TrueOrigin: caller is not an approved maker");
        require(!makerDeactivated[msg.sender], "TrueOrigin: maker is deactivated after a claim");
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

    constructor() {
        owner = msg.sender;
    }

    /// @notice True when this contract is running on Polygon Amoy.
    function isAmoy() public view returns (bool) {
        return block.chainid == AMOY_CHAIN_ID;
    }

    /// @notice Lookup key for a unit. Matches the off chain identity:
    ///         GTIN plus serial, hashed together. The serial itself is
    ///         also stored as its own hash, see serialHash.
    function productKey(string memory gtin, string memory serial)
        public
        pure
        returns (bytes32)
    {
        return keccak256(abi.encodePacked(gtin, serial));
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
    function birthMessageHash(
        string memory gtin,
        string memory serial,
        bytes32 productHash_,
        string memory batch,
        uint64 expiry
    ) public view returns (bytes32) {
        return
            keccak256(
                abi.encodePacked(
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
        return (isMaker[maker], isVerifiedMaker[maker], isOpenMaker[maker], makerName[maker]);
    }

    /// @notice v0.4: verification level for one maker.
    ///         0 Unverified, 1 Pending, 2 Verified, 3 Certified.
    function makerVerificationLevel(address maker) external view returns (uint8) {
        return makerLevel[maker];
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
            makerLevel[maker],
            verificationEvidenceHash[maker],
            makerVerifiedAt[maker],
            makerLabAttestation[maker],
            makerDeactivated[maker]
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
            makerCompanyPrefix[maker],
            makerDomain[maker],
            makerGs1Prefix[maker],
            makerBusinessReg[maker]
        );
    }

    /// @notice v0.4: every maker address ever registered, in order.
    ///         The public makers list page reads this, then calls
    ///         getMakerVerification for each address.
    function getMakers() external view returns (address[] memory) {
        return makerList;
    }

    /// @notice v0.4: product keys registered by one maker, in order.
    ///         Used by disputePrefix to deactivate a squatter maker
    ///         and every product they registered.
    function getMakerProducts(address maker) external view returns (bytes32[] memory) {
        return makerProductKeys[maker];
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
        return productMakerLevel[productKey(gtin, serial)];
    }

    /// @notice v0.4: owner of a company prefix, or the zero address
    ///         when the prefix was never claimed.
    function getPrefixOwner(string memory companyPrefix) external view returns (address) {
        return prefixOwner[companyPrefix];
    }

    /// @notice v0.3 LIVE onboarding: any producer can register itself
    ///         as a maker, with a display name, no owner approval needed
    ///         to start. A self registered maker is an open maker, not a
    ///         verified maker, until the owner verifies it. The scan page
    ///         shows the difference, so shoppers can tell a verified
    ///         maker from an open maker.
    function registerMaker(string memory name) external {
        require(bytes(name).length > 0, "TrueOrigin: maker name is empty");
        require(bytes(name).length <= 64, "TrueOrigin: maker name is too long");
        require(!isMaker[msg.sender], "TrueOrigin: maker already registered");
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
    function requestVerification(
        bytes32 evidenceHash,
        string memory legalName,
        string memory businessReg,
        string memory gs1Prefix,
        string memory domain,
        string memory email
    ) external onlyMaker {
        require(makerLevel[msg.sender] == LEVEL_UNVERIFIED || makerLevel[msg.sender] == LEVEL_PENDING, "TrueOrigin: maker is already verified");
        require(evidenceHash != bytes32(0), "TrueOrigin: evidence hash is empty");
        require(bytes(legalName).length > 0, "TrueOrigin: legal name is empty");
        require(bytes(businessReg).length > 0, "TrueOrigin: business registration is empty");
        require(bytes(gs1Prefix).length > 0, "TrueOrigin: GS1 company prefix is empty");
        require(bytes(domain).length > 0, "TrueOrigin: domain is empty");
        require(bytes(email).length > 0, "TrueOrigin: email is empty");
        verificationEvidence[msg.sender] = VerificationEvidence({
            evidenceHash: evidenceHash,
            legalName: legalName,
            businessReg: businessReg,
            gs1Prefix: gs1Prefix,
            domain: domain,
            email: email,
            submittedAt: uint64(block.timestamp)
        });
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
        require(makerLevel[msg.sender] == LEVEL_PENDING, "TrueOrigin: maker is not pending verification");
        require(evidenceHash != bytes32(0), "TrueOrigin: evidence hash is empty");
        verificationEvidenceHash[msg.sender] = evidenceHash;
        verificationEvidence[msg.sender].evidenceHash = evidenceHash;
        emit VerificationEvidenceSubmitted(msg.sender, evidenceHash);
    }

    /// @notice v0.4: claim a company prefix. The prefix is tied to a
    ///         GS1 company prefix, and the caller must supply a domain
    ///         proof hash and a GS1 proof hash. A prefix that is
    ///         already owned by another maker is rejected here: a
    ///         second claim must go through claimPrefix as a dispute,
    ///         and only the owner can resolve it with disputePrefix.
    ///         A maker can only claim a prefix for itself, and only
    ///         one prefix per maker in this version.
    function claimCompanyPrefix(
        string memory companyPrefix,
        string memory gs1Prefix,
        bytes32 domainProofHash,
        bytes32 gs1ProofHash
    ) external onlyMaker {
        require(_validCompanyPrefix(companyPrefix), "TrueOrigin: company prefix must be 4 letters A to Z");
        require(bytes(gs1Prefix).length > 0, "TrueOrigin: GS1 company prefix is empty");
        require(domainProofHash != bytes32(0), "TrueOrigin: domain proof hash is empty");
        require(gs1ProofHash != bytes32(0), "TrueOrigin: GS1 proof hash is empty");
        address current = prefixOwner[companyPrefix];
        require(current == address(0) || current == msg.sender, "TrueOrigin: prefix is already claimed, file a dispute with claimPrefix");
        require(bytes(makerCompanyPrefix[msg.sender]).length == 0 || keccak256(bytes(makerCompanyPrefix[msg.sender])) == keccak256(bytes(companyPrefix)), "TrueOrigin: maker already claimed a different prefix");
        prefixOwner[companyPrefix] = msg.sender;
        prefixGs1[companyPrefix] = gs1Prefix;
        prefixDomainProof[companyPrefix] = domainProofHash;
        prefixGs1Proof[companyPrefix] = gs1ProofHash;
        makerCompanyPrefix[msg.sender] = companyPrefix;
        makerGs1Prefix[msg.sender] = gs1Prefix;
        emit PrefixClaimed(companyPrefix, msg.sender, gs1Prefix);
    }

    /// @notice v0.4: file a dispute claim against a prefix that
    ///         someone else already owns. The proof hash covers the
    ///         trademark and GS1 proof for the real company. Only one
    ///         open claim per prefix: a second claim while one is open
    ///         is rejected. The owner resolves it with disputePrefix.
    function claimPrefix(string memory companyPrefix, bytes32 proofHash) external onlyMaker {
        require(_validCompanyPrefix(companyPrefix), "TrueOrigin: company prefix must be 4 letters A to Z");
        require(proofHash != bytes32(0), "TrueOrigin: proof hash is empty");
        address current = prefixOwner[companyPrefix];
        require(current != address(0), "TrueOrigin: prefix was never claimed");
        require(current != msg.sender, "TrueOrigin: maker already owns this prefix");
        PrefixClaim storage claim = prefixClaims[companyPrefix];
        require(!claim.resolved && claim.claimant == address(0), "TrueOrigin: a dispute claim is already open for this prefix");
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
    ///         squatter registered is deactivated too, so their serials
    ///         show Red, Maker deactivated after a claim, on the scan
    ///         page. When the claim is rejected, the prefix stays with
    ///         its owner and the claim is closed.
    function disputePrefix(string memory companyPrefix, bool upholdClaim) external onlyOwner {
        PrefixClaim storage claim = prefixClaims[companyPrefix];
        require(claim.claimant != address(0), "TrueOrigin: no dispute claim is open for this prefix");
        require(!claim.resolved, "TrueOrigin: dispute claim is already resolved");
        address squatter = prefixOwner[companyPrefix];
        claim.resolved = true;
        claim.upheld = upholdClaim;
        if (upholdClaim) {
            address rightful = claim.claimant;
            prefixOwner[companyPrefix] = rightful;
            makerCompanyPrefix[rightful] = companyPrefix;
            makerCompanyPrefix[squatter] = "";
            _deactivateMakerInternal(squatter, "Prefix dispute upheld, prefix claimed by the rightful company");
            emit PrefixDisputeResolved(companyPrefix, rightful, squatter, true);
        } else {
            emit PrefixDisputeResolved(companyPrefix, squatter, claim.claimant, false);
        }
    }

    /// @notice v0.4: deactivate a maker and every product they
    ///         registered, owner only. Used for a proven squatter or
    ///         a fraud finding. Deactivated makers cannot register
    ///         new products, and their old products show Red on scan.
    function deactivateMaker(address maker, string memory reason) external onlyOwner {
        require(isMaker[maker], "TrueOrigin: maker is not registered");
        _deactivateMakerInternal(maker, reason);
        emit MakerDeactivated(maker, msg.sender, reason);
    }

    function _deactivateMakerInternal(address maker, string memory reason) internal {
        if (!makerDeactivated[maker]) {
            makerDeactivated[maker] = true;
        }
        isMaker[maker] = false;
        isVerifiedMaker[maker] = false;
        makerLevel[maker] = LEVEL_UNVERIFIED;
        bytes32[] storage keys = makerProductKeys[maker];
        for (uint256 i = 0; i < keys.length; i++) {
            Product storage product = products[keys[i]];
            if (!product.deactivated) {
                product.deactivated = true;
                product.deactivatedReason = reason;
                emit ProductDeactivated(keys[i], product.gtin, product.serial, reason, msg.sender);
            }
        }
    }

    /// @notice Owner marks a maker verified. Verified makers are shown
    ///         as verified on the scan page. Owner approved makers added
    ///         with addMaker are verified by default.
    function verifyMaker(address maker) external onlyOwner {
        require(isMaker[maker], "TrueOrigin: maker is not registered");
        require(!isVerifiedMaker[maker], "TrueOrigin: maker already verified");
        require(!makerDeactivated[maker], "TrueOrigin: maker is deactivated");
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
        require(isMaker[maker], "TrueOrigin: maker is not registered");
        require(makerLevel[maker] == LEVEL_VERIFIED, "TrueOrigin: maker must be Verified before it can be Certified");
        require(labAttestationHash != bytes32(0), "TrueOrigin: lab attestation hash is empty");
        makerLabAttestation[maker] = labAttestationHash;
        makerLevel[maker] = LEVEL_CERTIFIED;
        emit MakerCertified(maker, msg.sender, labAttestationHash);
    }

    function unverifyMaker(address maker) external onlyOwner {
        require(isVerifiedMaker[maker], "TrueOrigin: maker is not verified");
        isVerifiedMaker[maker] = false;
        makerLevel[maker] = LEVEL_UNVERIFIED;
        emit MakerUnverified(maker, msg.sender);
    }

    function addMaker(address maker) external onlyOwner {
        require(maker != address(0), "TrueOrigin: maker is the zero address");
        require(!isMaker[maker], "TrueOrigin: maker already approved");
        isMaker[maker] = true;
        isVerifiedMaker[maker] = true;
        isOpenMaker[maker] = false;
        makerLevel[maker] = LEVEL_VERIFIED;
        makerVerifiedAt[maker] = uint64(block.timestamp);
        _addMakerToList(maker);
        emit MakerAdded(maker, msg.sender);
    }

    function removeMaker(address maker) external onlyOwner {
        require(isMaker[maker], "TrueOrigin: maker is not approved");
        isMaker[maker] = false;
        isVerifiedMaker[maker] = false;
        isOpenMaker[maker] = false;
        makerLevel[maker] = LEVEL_UNVERIFIED;
        emit MakerRemoved(maker, msg.sender);
    }

    /// @notice Register one unit. Caller must be an approved maker, and
    ///         the signature must recover to the caller, proving the maker
    ///         signed this exact birth record. Serials are wallet style
    ///         in v0.2, 24 characters, 4 company plus 4 product plus 12
    ///         random plus 4 checksum, with the checksum verified off
    ///         chain before registration. Legacy serials such as
    ///         HON2026A001 are still accepted, they verify by ledger
    ///         lookup only, not by checksum. The contract accepts serial
    ///         strings up to 32 characters, and a serial that is already
    ///         registered is rejected, so a collision can never be
    ///         registered twice.
    /// @param gtin 14 digit GTIN with a valid check digit.
    /// @param serial Unique serial for this unit, e.g. a 24 character
    ///        wallet style serial, or a legacy serial like HON2026A001.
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
        return _register(gtin, serial, productHash_, batch, expiry, signature);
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
        require(n > 0, "TrueOrigin: batch is empty");
        require(n <= 20, "TrueOrigin: batch has more than 20 units");
        require(serials.length == n, "TrueOrigin: serials length mismatch");
        require(productHashes.length == n, "TrueOrigin: hashes length mismatch");
        require(batches.length == n, "TrueOrigin: batches length mismatch");
        require(expiries.length == n, "TrueOrigin: expiries length mismatch");
        require(signatures.length == n, "TrueOrigin: signatures length mismatch");
        bytes32[] memory keys = new bytes32[](n);
        for (uint256 i = 0; i < n; i++) {
            keys[i] = _register(gtins[i], serials[i], productHashes[i], batches[i], expiries[i], signatures[i]);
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
        bytes memory signature
    ) internal returns (bytes32) {
        require(validateGtin(gtin), "TrueOrigin: GTIN check digit is not valid");
        bytes memory serialBytes = bytes(serial);
        require(
            serialBytes.length >= 6 && serialBytes.length <= 32,
            "TrueOrigin: serial must be 6 to 32 characters"
        );
        require(bytes(batch).length > 0, "TrueOrigin: batch is empty");
        require(expiry > block.timestamp, "TrueOrigin: expiry is in the past");

        bytes32 key = productKey(gtin, serial);
        require(!productExists[key], "TrueOrigin: serial already registered");

        bytes32 messageHash = birthMessageHash(
            gtin,
            serial,
            productHash_,
            batch,
            expiry
        );
        address signer = _recoverSigner(messageHash, signature);
        require(signer == msg.sender, "TrueOrigin: signature is not from the caller");
        require(isMaker[signer], "TrueOrigin: signer is not an approved maker");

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
            signer: signer
        });
        productExists[key] = true;
        batchKeys[batch].push(key);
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
        require(productExists[key], "TrueOrigin: product is not registered");
        Product storage product = products[key];
        require(!product.deactivated, "TrueOrigin: product is deactivated");
        require(
            msg.sender == product.maker || msg.sender == owner,
            "TrueOrigin: caller is not the maker or the owner"
        );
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
    ///         scans free. A concealed check marks the concealed code as
    ///         used on first use; a second concealed check is recorded
    ///         with concealedAlreadyUsed set, which is what makes a copied
    ///         code show Red on the next scan.
    function recordScan(
        string memory gtin,
        string memory serial,
        string memory place,
        bool concealedCheck
    ) external returns (uint256) {
        bytes32 key = productKey(gtin, serial);
        require(productExists[key], "TrueOrigin: product is not registered");
        Product storage product = products[key];
        bool alreadyUsed = false;
        if (concealedCheck) {
            if (product.concealedUsed) {
                alreadyUsed = true;
            } else {
                product.concealedUsed = true;
            }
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

    /// @notice Deactivate one unit, for a recall, a theft report, or a
    ///         compromised code. Only the maker that registered it, or
    ///         the owner, can do this.
    function deactivateProduct(
        string memory gtin,
        string memory serial,
        string memory reason
    ) external {
        bytes32 key = productKey(gtin, serial);
        require(productExists[key], "TrueOrigin: product is not registered");
        Product storage product = products[key];
        require(
            msg.sender == product.maker || msg.sender == owner,
            "TrueOrigin: caller is not the maker or the owner"
        );
        require(!product.deactivated, "TrueOrigin: product already deactivated");
        product.deactivated = true;
        product.deactivatedReason = reason;
        emit ProductDeactivated(key, gtin, serial, reason, msg.sender);
    }

    /// @notice Deactivate a whole batch at once, for a recall. Owner
    ///         only, because a batch recall is a regulator or platform
    ///         action, not a single maker action.
    function deactivateBatch(string memory batch, string memory reason)
        external
        onlyOwner
        returns (uint256)
    {
        bytes32[] storage keys = batchKeys[batch];
        require(keys.length > 0, "TrueOrigin: batch has no products");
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

    /// @notice Full on chain record for one unit.
    function getProduct(string memory gtin, string memory serial)
        external
        view
        returns (Product memory)
    {
        bytes32 key = productKey(gtin, serial);
        require(productExists[key], "TrueOrigin: product is not registered");
        return products[key];
    }

    /// @notice Journey events for one unit, in the order they were added.
    function getEvents(string memory gtin, string memory serial)
        external
        view
        returns (JourneyEvent[] memory)
    {
        bytes32 key = productKey(gtin, serial);
        require(productExists[key], "TrueOrigin: product is not registered");
        return productEvents[key];
    }

    /// @notice All product keys registered under one batch code.
    function getBatchKeys(string memory batch)
        external
        view
        returns (bytes32[] memory)
    {
        return batchKeys[batch];
    }

    /// @notice Verdict inputs for scan.html, from the chain only.
    ///         exists: the serial was registered by an approved maker.
    ///         hashMatches: the stored hash equals the hash the caller
    ///         computed from the off chain record.
    ///         signatureOk: the stored signature recovers to the maker.
    ///         deactivated / concealedUsed / scanCount: as stored.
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
        bytes32 key = productKey(gtin, serial);
        if (!productExists[key]) {
            return (false, false, address(0), false, false, false, 0);
        }
        Product storage product = products[key];
        bytes32 messageHash = birthMessageHash(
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
            product.deactivated,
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
        bytes32 key = productKey(gtin, serial);
        if (!productExists[key]) {
            return (false, 0, false);
        }
        Product storage product = products[key];
        return (true, product.scanCount, product.concealedUsed);
    }

    function _recoverSigner(bytes32 messageHash, bytes memory signature)
        internal
        pure
        returns (address)
    {
        require(
            signature.length == 65,
            "TrueOrigin: signature must be 65 bytes"
        );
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
        require(v == 27 || v == 28, "TrueOrigin: signature v is not valid");
        bytes32 ethHash = keccak256(
            abi.encodePacked("\x19Ethereum Signed Message:\n32", messageHash)
        );
        address signer = ecrecover(ethHash, v, r, s);
        require(signer != address(0), "TrueOrigin: signature recovers to zero");
        return signer;
    }
}
