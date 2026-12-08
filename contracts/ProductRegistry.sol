// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.20;

/// @title TrueOrigin ProductRegistry
/// @notice On chain registry for TrueOrigin v0.3, Polygon Amoy testnet.
/// @dev v0.3 is LIVE, not demo: any producer can self register as a maker
///      with registerMaker, and register up to 20 units in one transaction
///      with registerBatch. Owner approved makers are marked verified;
///      self registered makers are open makers until the owner verifies them.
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
        _;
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
        makerName[msg.sender] = name;
        emit MakerRegistered(msg.sender, name);
        emit MakerAdded(msg.sender, msg.sender);
    }

    /// @notice Owner marks a maker verified. Verified makers are shown
    ///         as verified on the scan page. Owner approved makers added
    ///         with addMaker are verified by default.
    function verifyMaker(address maker) external onlyOwner {
        require(isMaker[maker], "TrueOrigin: maker is not registered");
        require(!isVerifiedMaker[maker], "TrueOrigin: maker already verified");
        isVerifiedMaker[maker] = true;
        emit MakerVerified(maker, msg.sender);
    }

    function unverifyMaker(address maker) external onlyOwner {
        require(isVerifiedMaker[maker], "TrueOrigin: maker is not verified");
        isVerifiedMaker[maker] = false;
        emit MakerUnverified(maker, msg.sender);
    }

    function addMaker(address maker) external onlyOwner {
        require(maker != address(0), "TrueOrigin: maker is the zero address");
        require(!isMaker[maker], "TrueOrigin: maker already approved");
        isMaker[maker] = true;
        isVerifiedMaker[maker] = true;
        isOpenMaker[maker] = false;
        emit MakerAdded(maker, msg.sender);
    }

    function removeMaker(address maker) external onlyOwner {
        require(isMaker[maker], "TrueOrigin: maker is not approved");
        isMaker[maker] = false;
        isVerifiedMaker[maker] = false;
        isOpenMaker[maker] = false;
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
