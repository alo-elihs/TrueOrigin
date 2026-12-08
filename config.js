// TrueOrigin config, GENERATED. Do not edit by hand.
// Regenerate with: node scripts/generate-config.mjs
// Source of truth: VERSION.json (address, chain, relayer URL)
// plus build/ProductRegistry.json (ABI, from `npm run compile`).
// Pages should read window.TrueOriginConfig instead of keeping
// their own copy of the address and ABI. See the header of
// scripts/generate-config.mjs for the copies still to rewire.
window.TrueOriginConfig = {
  "version": "0.9.3",
  "versionStatus": "local only, unreleased",
  "contractVersion": "0.9.2 pending deploy",
  "contractName": "ProductRegistry",
  "contract": "0xaFF5F745F14B41503DeD190e506CCBc8428bD1C7",
  "viewsContract": "0x18e018F13884f6eaaE01ac2b44ac3e2affffEfF1",
  "directoryContract": "0x18AAC3dD7f1b4703042AEE002660dFE989ccfA34",
  "chainId": 80002,
  "chain": "Polygon Amoy",
  "mainnetChainId": 137,
  "explorer": "https://amoy.polygonscan.com/address/0xaFF5F745F14B41503DeD190e506CCBc8428bD1C7",
  "rpcs": [
    "https://polygon-amoy-bor-rpc.publicnode.com",
    "https://rpc-amoy.polygon.technology"
  ],
  "relayerUrl": "https://trueorigin-relayer.trueorigin.workers.dev",
  "relayerStatus": "deployed live on Cloudflare Workers, v0.9.1",
  "auditStatus": "self-audited",
  "liveSiteVersion": "0.9.1",
  "abi": [
    {
      "inputs": [],
      "stateMutability": "nonpayable",
      "type": "constructor"
    },
    {
      "inputs": [],
      "name": "AlreadyExists",
      "type": "error"
    },
    {
      "inputs": [],
      "name": "BatchError",
      "type": "error"
    },
    {
      "inputs": [],
      "name": "ConcealedProofRequired",
      "type": "error"
    },
    {
      "inputs": [],
      "name": "EmptyValue",
      "type": "error"
    },
    {
      "inputs": [],
      "name": "Expired",
      "type": "error"
    },
    {
      "inputs": [],
      "name": "InvalidCompanyPrefix",
      "type": "error"
    },
    {
      "inputs": [],
      "name": "InvalidConcealedCode",
      "type": "error"
    },
    {
      "inputs": [],
      "name": "InvalidGtin",
      "type": "error"
    },
    {
      "inputs": [],
      "name": "InvalidSerial",
      "type": "error"
    },
    {
      "inputs": [],
      "name": "InvalidSignature",
      "type": "error"
    },
    {
      "inputs": [],
      "name": "InvalidState",
      "type": "error"
    },
    {
      "inputs": [],
      "name": "MakerIsDeactivated",
      "type": "error"
    },
    {
      "inputs": [],
      "name": "NoConcealedHash",
      "type": "error"
    },
    {
      "inputs": [],
      "name": "NotFound",
      "type": "error"
    },
    {
      "inputs": [],
      "name": "NotMaker",
      "type": "error"
    },
    {
      "inputs": [],
      "name": "NotMakerOrOwner",
      "type": "error"
    },
    {
      "inputs": [],
      "name": "NotOwner",
      "type": "error"
    },
    {
      "inputs": [],
      "name": "NotPendingOwner",
      "type": "error"
    },
    {
      "inputs": [],
      "name": "Paused",
      "type": "error"
    },
    {
      "inputs": [],
      "name": "ProductIsDeactivated",
      "type": "error"
    },
    {
      "inputs": [],
      "name": "ProofMismatch",
      "type": "error"
    },
    {
      "inputs": [],
      "name": "SignatureMismatch",
      "type": "error"
    },
    {
      "inputs": [],
      "name": "ValueTooLong",
      "type": "error"
    },
    {
      "inputs": [],
      "name": "ZeroAddress",
      "type": "error"
    },
    {
      "anonymous": false,
      "inputs": [
        {
          "indexed": true,
          "internalType": "address",
          "name": "maker",
          "type": "address"
        },
        {
          "indexed": false,
          "internalType": "string",
          "name": "batch",
          "type": "string"
        },
        {
          "indexed": false,
          "internalType": "uint256",
          "name": "count",
          "type": "uint256"
        }
      ],
      "name": "BatchRegistered",
      "type": "event"
    },
    {
      "anonymous": false,
      "inputs": [
        {
          "indexed": true,
          "internalType": "address",
          "name": "disabledBy",
          "type": "address"
        }
      ],
      "name": "BootstrapDisabled",
      "type": "event"
    },
    {
      "anonymous": false,
      "inputs": [
        {
          "indexed": true,
          "internalType": "bytes32",
          "name": "productKey",
          "type": "bytes32"
        },
        {
          "indexed": false,
          "internalType": "string",
          "name": "gtin",
          "type": "string"
        },
        {
          "indexed": false,
          "internalType": "string",
          "name": "serial",
          "type": "string"
        },
        {
          "indexed": false,
          "internalType": "bytes32",
          "name": "concealedCodeHash",
          "type": "bytes32"
        }
      ],
      "name": "ConcealedCodeHashSet",
      "type": "event"
    },
    {
      "anonymous": false,
      "inputs": [
        {
          "indexed": true,
          "internalType": "bytes32",
          "name": "productKey",
          "type": "bytes32"
        },
        {
          "indexed": false,
          "internalType": "string",
          "name": "gtin",
          "type": "string"
        },
        {
          "indexed": false,
          "internalType": "string",
          "name": "serial",
          "type": "string"
        },
        {
          "indexed": false,
          "internalType": "string",
          "name": "eventType",
          "type": "string"
        },
        {
          "indexed": false,
          "internalType": "string",
          "name": "what",
          "type": "string"
        },
        {
          "indexed": false,
          "internalType": "string",
          "name": "location",
          "type": "string"
        }
      ],
      "name": "EventAdded",
      "type": "event"
    },
    {
      "anonymous": false,
      "inputs": [
        {
          "indexed": true,
          "internalType": "address",
          "name": "maker",
          "type": "address"
        },
        {
          "indexed": true,
          "internalType": "address",
          "name": "addedBy",
          "type": "address"
        }
      ],
      "name": "MakerAdded",
      "type": "event"
    },
    {
      "anonymous": false,
      "inputs": [
        {
          "indexed": true,
          "internalType": "address",
          "name": "maker",
          "type": "address"
        },
        {
          "indexed": true,
          "internalType": "address",
          "name": "certifiedBy",
          "type": "address"
        },
        {
          "indexed": false,
          "internalType": "bytes32",
          "name": "labAttestationHash",
          "type": "bytes32"
        }
      ],
      "name": "MakerCertified",
      "type": "event"
    },
    {
      "anonymous": false,
      "inputs": [
        {
          "indexed": true,
          "internalType": "address",
          "name": "maker",
          "type": "address"
        },
        {
          "indexed": true,
          "internalType": "address",
          "name": "deactivatedBy",
          "type": "address"
        },
        {
          "indexed": false,
          "internalType": "string",
          "name": "reason",
          "type": "string"
        }
      ],
      "name": "MakerDeactivated",
      "type": "event"
    },
    {
      "anonymous": false,
      "inputs": [
        {
          "indexed": true,
          "internalType": "address",
          "name": "maker",
          "type": "address"
        },
        {
          "indexed": true,
          "internalType": "address",
          "name": "reactivatedBy",
          "type": "address"
        },
        {
          "indexed": false,
          "internalType": "string",
          "name": "reason",
          "type": "string"
        }
      ],
      "name": "MakerReactivated",
      "type": "event"
    },
    {
      "anonymous": false,
      "inputs": [
        {
          "indexed": true,
          "internalType": "address",
          "name": "maker",
          "type": "address"
        },
        {
          "indexed": false,
          "internalType": "string",
          "name": "name",
          "type": "string"
        }
      ],
      "name": "MakerRegistered",
      "type": "event"
    },
    {
      "anonymous": false,
      "inputs": [
        {
          "indexed": true,
          "internalType": "address",
          "name": "maker",
          "type": "address"
        },
        {
          "indexed": true,
          "internalType": "address",
          "name": "removedBy",
          "type": "address"
        }
      ],
      "name": "MakerRemoved",
      "type": "event"
    },
    {
      "anonymous": false,
      "inputs": [
        {
          "indexed": true,
          "internalType": "address",
          "name": "maker",
          "type": "address"
        },
        {
          "indexed": true,
          "internalType": "address",
          "name": "verifiedBy",
          "type": "address"
        }
      ],
      "name": "MakerUnverified",
      "type": "event"
    },
    {
      "anonymous": false,
      "inputs": [
        {
          "indexed": true,
          "internalType": "address",
          "name": "maker",
          "type": "address"
        },
        {
          "indexed": true,
          "internalType": "address",
          "name": "verifiedBy",
          "type": "address"
        }
      ],
      "name": "MakerVerified",
      "type": "event"
    },
    {
      "anonymous": false,
      "inputs": [
        {
          "indexed": true,
          "internalType": "address",
          "name": "maker",
          "type": "address"
        },
        {
          "indexed": false,
          "internalType": "string",
          "name": "batch",
          "type": "string"
        },
        {
          "indexed": true,
          "internalType": "bytes32",
          "name": "root",
          "type": "bytes32"
        },
        {
          "indexed": false,
          "internalType": "uint256",
          "name": "count",
          "type": "uint256"
        }
      ],
      "name": "MerkleBatchRegistered",
      "type": "event"
    },
    {
      "anonymous": false,
      "inputs": [
        {
          "indexed": true,
          "internalType": "bytes32",
          "name": "productKey",
          "type": "bytes32"
        },
        {
          "indexed": false,
          "internalType": "string",
          "name": "gtin",
          "type": "string"
        },
        {
          "indexed": false,
          "internalType": "string",
          "name": "serial",
          "type": "string"
        },
        {
          "indexed": true,
          "internalType": "bytes32",
          "name": "root",
          "type": "bytes32"
        }
      ],
      "name": "MerkleUnitClaimed",
      "type": "event"
    },
    {
      "anonymous": false,
      "inputs": [
        {
          "indexed": true,
          "internalType": "address",
          "name": "currentOwner",
          "type": "address"
        },
        {
          "indexed": true,
          "internalType": "address",
          "name": "newOwner",
          "type": "address"
        }
      ],
      "name": "OwnershipTransferRequested",
      "type": "event"
    },
    {
      "anonymous": false,
      "inputs": [
        {
          "indexed": true,
          "internalType": "address",
          "name": "previousOwner",
          "type": "address"
        },
        {
          "indexed": true,
          "internalType": "address",
          "name": "newOwner",
          "type": "address"
        }
      ],
      "name": "OwnershipTransferred",
      "type": "event"
    },
    {
      "anonymous": false,
      "inputs": [
        {
          "indexed": false,
          "internalType": "string",
          "name": "companyPrefix",
          "type": "string"
        },
        {
          "indexed": true,
          "internalType": "address",
          "name": "claimant",
          "type": "address"
        },
        {
          "indexed": false,
          "internalType": "bytes32",
          "name": "proofHash",
          "type": "bytes32"
        }
      ],
      "name": "PrefixClaimFiled",
      "type": "event"
    },
    {
      "anonymous": false,
      "inputs": [
        {
          "indexed": false,
          "internalType": "string",
          "name": "companyPrefix",
          "type": "string"
        },
        {
          "indexed": true,
          "internalType": "address",
          "name": "claimant",
          "type": "address"
        }
      ],
      "name": "PrefixClaimRejected",
      "type": "event"
    },
    {
      "anonymous": false,
      "inputs": [
        {
          "indexed": false,
          "internalType": "string",
          "name": "companyPrefix",
          "type": "string"
        },
        {
          "indexed": true,
          "internalType": "address",
          "name": "claimant",
          "type": "address"
        },
        {
          "indexed": false,
          "internalType": "string",
          "name": "gs1Prefix",
          "type": "string"
        }
      ],
      "name": "PrefixClaimRequested",
      "type": "event"
    },
    {
      "anonymous": false,
      "inputs": [
        {
          "indexed": false,
          "internalType": "string",
          "name": "companyPrefix",
          "type": "string"
        },
        {
          "indexed": true,
          "internalType": "address",
          "name": "maker",
          "type": "address"
        },
        {
          "indexed": false,
          "internalType": "string",
          "name": "gs1Prefix",
          "type": "string"
        }
      ],
      "name": "PrefixClaimed",
      "type": "event"
    },
    {
      "anonymous": false,
      "inputs": [
        {
          "indexed": false,
          "internalType": "string",
          "name": "companyPrefix",
          "type": "string"
        },
        {
          "indexed": true,
          "internalType": "address",
          "name": "rightfulMaker",
          "type": "address"
        },
        {
          "indexed": true,
          "internalType": "address",
          "name": "squatter",
          "type": "address"
        },
        {
          "indexed": false,
          "internalType": "bool",
          "name": "upheld",
          "type": "bool"
        }
      ],
      "name": "PrefixDisputeResolved",
      "type": "event"
    },
    {
      "anonymous": false,
      "inputs": [
        {
          "indexed": true,
          "internalType": "address",
          "name": "previousRegistry",
          "type": "address"
        }
      ],
      "name": "PreviousRegistrySet",
      "type": "event"
    },
    {
      "anonymous": false,
      "inputs": [
        {
          "indexed": true,
          "internalType": "bytes32",
          "name": "productKey",
          "type": "bytes32"
        },
        {
          "indexed": false,
          "internalType": "string",
          "name": "gtin",
          "type": "string"
        },
        {
          "indexed": false,
          "internalType": "string",
          "name": "serial",
          "type": "string"
        },
        {
          "indexed": false,
          "internalType": "string",
          "name": "reason",
          "type": "string"
        },
        {
          "indexed": true,
          "internalType": "address",
          "name": "deactivatedBy",
          "type": "address"
        }
      ],
      "name": "ProductDeactivated",
      "type": "event"
    },
    {
      "anonymous": false,
      "inputs": [
        {
          "indexed": true,
          "internalType": "bytes32",
          "name": "productKey",
          "type": "bytes32"
        },
        {
          "indexed": false,
          "internalType": "string",
          "name": "gtin",
          "type": "string"
        },
        {
          "indexed": false,
          "internalType": "string",
          "name": "serial",
          "type": "string"
        },
        {
          "indexed": false,
          "internalType": "bytes32",
          "name": "productHash",
          "type": "bytes32"
        },
        {
          "indexed": true,
          "internalType": "address",
          "name": "maker",
          "type": "address"
        },
        {
          "indexed": false,
          "internalType": "string",
          "name": "batch",
          "type": "string"
        },
        {
          "indexed": false,
          "internalType": "uint64",
          "name": "expiry",
          "type": "uint64"
        }
      ],
      "name": "ProductRegistered",
      "type": "event"
    },
    {
      "anonymous": false,
      "inputs": [
        {
          "indexed": true,
          "internalType": "address",
          "name": "pausedBy",
          "type": "address"
        }
      ],
      "name": "RegistrationsPaused",
      "type": "event"
    },
    {
      "anonymous": false,
      "inputs": [
        {
          "indexed": true,
          "internalType": "address",
          "name": "unpausedBy",
          "type": "address"
        }
      ],
      "name": "RegistrationsUnpaused",
      "type": "event"
    },
    {
      "anonymous": false,
      "inputs": [
        {
          "indexed": true,
          "internalType": "bytes32",
          "name": "productKey",
          "type": "bytes32"
        },
        {
          "indexed": false,
          "internalType": "string",
          "name": "gtin",
          "type": "string"
        },
        {
          "indexed": false,
          "internalType": "string",
          "name": "serial",
          "type": "string"
        },
        {
          "indexed": false,
          "internalType": "string",
          "name": "place",
          "type": "string"
        },
        {
          "indexed": false,
          "internalType": "bool",
          "name": "concealedCheck",
          "type": "bool"
        },
        {
          "indexed": false,
          "internalType": "bool",
          "name": "concealedAlreadyUsed",
          "type": "bool"
        },
        {
          "indexed": false,
          "internalType": "uint256",
          "name": "scanCount",
          "type": "uint256"
        }
      ],
      "name": "ScanRecorded",
      "type": "event"
    },
    {
      "anonymous": false,
      "inputs": [
        {
          "indexed": true,
          "internalType": "address",
          "name": "maker",
          "type": "address"
        },
        {
          "indexed": false,
          "internalType": "bytes32",
          "name": "evidenceHash",
          "type": "bytes32"
        }
      ],
      "name": "VerificationEvidenceSubmitted",
      "type": "event"
    },
    {
      "anonymous": false,
      "inputs": [
        {
          "indexed": true,
          "internalType": "address",
          "name": "maker",
          "type": "address"
        },
        {
          "indexed": false,
          "internalType": "bytes32",
          "name": "evidenceHash",
          "type": "bytes32"
        },
        {
          "indexed": false,
          "internalType": "string",
          "name": "gs1Prefix",
          "type": "string"
        },
        {
          "indexed": false,
          "internalType": "string",
          "name": "domain",
          "type": "string"
        }
      ],
      "name": "VerificationRequested",
      "type": "event"
    },
    {
      "inputs": [],
      "name": "AMOY_CHAIN_ID",
      "outputs": [
        {
          "internalType": "uint256",
          "name": "",
          "type": "uint256"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [],
      "name": "LEVEL_CERTIFIED",
      "outputs": [
        {
          "internalType": "uint8",
          "name": "",
          "type": "uint8"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [],
      "name": "LEVEL_PENDING",
      "outputs": [
        {
          "internalType": "uint8",
          "name": "",
          "type": "uint8"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [],
      "name": "LEVEL_UNVERIFIED",
      "outputs": [
        {
          "internalType": "uint8",
          "name": "",
          "type": "uint8"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [],
      "name": "LEVEL_VERIFIED",
      "outputs": [
        {
          "internalType": "uint8",
          "name": "",
          "type": "uint8"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [],
      "name": "VERSION",
      "outputs": [
        {
          "internalType": "string",
          "name": "",
          "type": "string"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [],
      "name": "acceptOwnership",
      "outputs": [],
      "stateMutability": "nonpayable",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "gtin",
          "type": "string"
        },
        {
          "internalType": "string",
          "name": "serial",
          "type": "string"
        },
        {
          "internalType": "string",
          "name": "eventType",
          "type": "string"
        },
        {
          "internalType": "string",
          "name": "what",
          "type": "string"
        },
        {
          "internalType": "string",
          "name": "location",
          "type": "string"
        },
        {
          "internalType": "string",
          "name": "whenText",
          "type": "string"
        },
        {
          "internalType": "string",
          "name": "how",
          "type": "string"
        }
      ],
      "name": "addEvent",
      "outputs": [],
      "stateMutability": "nonpayable",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "address",
          "name": "maker",
          "type": "address"
        }
      ],
      "name": "addMaker",
      "outputs": [],
      "stateMutability": "nonpayable",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "companyPrefix",
          "type": "string"
        }
      ],
      "name": "approvePrefixClaim",
      "outputs": [],
      "stateMutability": "nonpayable",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "bytes32",
          "name": "batchKey_",
          "type": "bytes32"
        }
      ],
      "name": "batchKeyCount",
      "outputs": [
        {
          "internalType": "uint256",
          "name": "",
          "type": "uint256"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "bytes32",
          "name": "",
          "type": "bytes32"
        },
        {
          "internalType": "uint256",
          "name": "",
          "type": "uint256"
        }
      ],
      "name": "batchKeysByMaker",
      "outputs": [
        {
          "internalType": "bytes32",
          "name": "",
          "type": "bytes32"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "gtin",
          "type": "string"
        },
        {
          "internalType": "string",
          "name": "serial",
          "type": "string"
        },
        {
          "internalType": "bytes32",
          "name": "productHash_",
          "type": "bytes32"
        },
        {
          "internalType": "string",
          "name": "batch",
          "type": "string"
        },
        {
          "internalType": "uint64",
          "name": "expiry",
          "type": "uint64"
        }
      ],
      "name": "birthMessageHash",
      "outputs": [
        {
          "internalType": "bytes32",
          "name": "",
          "type": "bytes32"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [],
      "name": "bootstrapMode",
      "outputs": [
        {
          "internalType": "bool",
          "name": "",
          "type": "bool"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "address",
          "name": "maker",
          "type": "address"
        },
        {
          "internalType": "bytes32",
          "name": "labAttestationHash",
          "type": "bytes32"
        }
      ],
      "name": "certifyMaker",
      "outputs": [],
      "stateMutability": "nonpayable",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "companyPrefix",
          "type": "string"
        },
        {
          "internalType": "string",
          "name": "gs1Prefix",
          "type": "string"
        },
        {
          "internalType": "bytes32",
          "name": "domainProofHash",
          "type": "bytes32"
        },
        {
          "internalType": "bytes32",
          "name": "gs1ProofHash",
          "type": "bytes32"
        }
      ],
      "name": "claimCompanyPrefix",
      "outputs": [],
      "stateMutability": "nonpayable",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "gtin",
          "type": "string"
        },
        {
          "internalType": "string",
          "name": "serial",
          "type": "string"
        },
        {
          "internalType": "bytes32",
          "name": "productHash_",
          "type": "bytes32"
        },
        {
          "internalType": "string",
          "name": "batch",
          "type": "string"
        },
        {
          "internalType": "uint64",
          "name": "expiry",
          "type": "uint64"
        },
        {
          "internalType": "bytes",
          "name": "signature",
          "type": "bytes"
        },
        {
          "internalType": "bytes32[]",
          "name": "proof",
          "type": "bytes32[]"
        }
      ],
      "name": "claimMerkleUnit",
      "outputs": [
        {
          "internalType": "bytes32",
          "name": "",
          "type": "bytes32"
        }
      ],
      "stateMutability": "nonpayable",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "companyPrefix",
          "type": "string"
        },
        {
          "internalType": "bytes32",
          "name": "proofHash",
          "type": "bytes32"
        }
      ],
      "name": "claimPrefix",
      "outputs": [],
      "stateMutability": "nonpayable",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "address",
          "name": "maker",
          "type": "address"
        },
        {
          "internalType": "string",
          "name": "batch",
          "type": "string"
        },
        {
          "internalType": "string",
          "name": "reason",
          "type": "string"
        }
      ],
      "name": "deactivateBatch",
      "outputs": [
        {
          "internalType": "uint256",
          "name": "",
          "type": "uint256"
        }
      ],
      "stateMutability": "nonpayable",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "address",
          "name": "maker",
          "type": "address"
        },
        {
          "internalType": "string",
          "name": "reason",
          "type": "string"
        }
      ],
      "name": "deactivateMaker",
      "outputs": [],
      "stateMutability": "nonpayable",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "gtin",
          "type": "string"
        },
        {
          "internalType": "string",
          "name": "serial",
          "type": "string"
        },
        {
          "internalType": "string",
          "name": "reason",
          "type": "string"
        }
      ],
      "name": "deactivateProduct",
      "outputs": [],
      "stateMutability": "nonpayable",
      "type": "function"
    },
    {
      "inputs": [],
      "name": "disableBootstrap",
      "outputs": [],
      "stateMutability": "nonpayable",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "companyPrefix",
          "type": "string"
        },
        {
          "internalType": "bool",
          "name": "upholdClaim",
          "type": "bool"
        }
      ],
      "name": "disputePrefix",
      "outputs": [],
      "stateMutability": "nonpayable",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "bytes32",
          "name": "key",
          "type": "bytes32"
        }
      ],
      "name": "eventCount",
      "outputs": [
        {
          "internalType": "uint256",
          "name": "",
          "type": "uint256"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [],
      "name": "isAmoy",
      "outputs": [
        {
          "internalType": "bool",
          "name": "",
          "type": "bool"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "address",
          "name": "",
          "type": "address"
        }
      ],
      "name": "isMaker",
      "outputs": [
        {
          "internalType": "bool",
          "name": "",
          "type": "bool"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "address",
          "name": "",
          "type": "address"
        }
      ],
      "name": "isOpenMaker",
      "outputs": [
        {
          "internalType": "bool",
          "name": "",
          "type": "bool"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "address",
          "name": "",
          "type": "address"
        }
      ],
      "name": "isVerifiedMaker",
      "outputs": [
        {
          "internalType": "bool",
          "name": "",
          "type": "bool"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "address",
          "name": "",
          "type": "address"
        }
      ],
      "name": "makerBusinessReg",
      "outputs": [
        {
          "internalType": "string",
          "name": "",
          "type": "string"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "address",
          "name": "",
          "type": "address"
        }
      ],
      "name": "makerCompanyPrefix",
      "outputs": [
        {
          "internalType": "string",
          "name": "",
          "type": "string"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [],
      "name": "makerCount",
      "outputs": [
        {
          "internalType": "uint256",
          "name": "",
          "type": "uint256"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "address",
          "name": "",
          "type": "address"
        }
      ],
      "name": "makerDeactivated",
      "outputs": [
        {
          "internalType": "bool",
          "name": "",
          "type": "bool"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "address",
          "name": "",
          "type": "address"
        }
      ],
      "name": "makerDomain",
      "outputs": [
        {
          "internalType": "string",
          "name": "",
          "type": "string"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "address",
          "name": "",
          "type": "address"
        }
      ],
      "name": "makerGs1Prefix",
      "outputs": [
        {
          "internalType": "string",
          "name": "",
          "type": "string"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "address",
          "name": "",
          "type": "address"
        }
      ],
      "name": "makerLabAttestation",
      "outputs": [
        {
          "internalType": "bytes32",
          "name": "",
          "type": "bytes32"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "address",
          "name": "",
          "type": "address"
        }
      ],
      "name": "makerLevel",
      "outputs": [
        {
          "internalType": "uint8",
          "name": "",
          "type": "uint8"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "uint256",
          "name": "",
          "type": "uint256"
        }
      ],
      "name": "makerList",
      "outputs": [
        {
          "internalType": "address",
          "name": "",
          "type": "address"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "address",
          "name": "",
          "type": "address"
        }
      ],
      "name": "makerName",
      "outputs": [
        {
          "internalType": "string",
          "name": "",
          "type": "string"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "address",
          "name": "maker",
          "type": "address"
        }
      ],
      "name": "makerProductCount",
      "outputs": [
        {
          "internalType": "uint256",
          "name": "",
          "type": "uint256"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "address",
          "name": "",
          "type": "address"
        },
        {
          "internalType": "uint256",
          "name": "",
          "type": "uint256"
        }
      ],
      "name": "makerProductKeys",
      "outputs": [
        {
          "internalType": "bytes32",
          "name": "",
          "type": "bytes32"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "address",
          "name": "",
          "type": "address"
        }
      ],
      "name": "makerVerifiedAt",
      "outputs": [
        {
          "internalType": "uint64",
          "name": "",
          "type": "uint64"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "bytes32",
          "name": "",
          "type": "bytes32"
        }
      ],
      "name": "merkleBatches",
      "outputs": [
        {
          "internalType": "address",
          "name": "maker",
          "type": "address"
        },
        {
          "internalType": "uint256",
          "name": "count",
          "type": "uint256"
        },
        {
          "internalType": "uint64",
          "name": "expiry",
          "type": "uint64"
        },
        {
          "internalType": "uint64",
          "name": "registeredAt",
          "type": "uint64"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "gtin",
          "type": "string"
        },
        {
          "internalType": "string",
          "name": "serial",
          "type": "string"
        },
        {
          "internalType": "bytes32",
          "name": "productHash_",
          "type": "bytes32"
        },
        {
          "internalType": "string",
          "name": "batch",
          "type": "string"
        },
        {
          "internalType": "uint64",
          "name": "expiry",
          "type": "uint64"
        }
      ],
      "name": "merkleLeaf",
      "outputs": [
        {
          "internalType": "bytes32",
          "name": "",
          "type": "bytes32"
        }
      ],
      "stateMutability": "pure",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "bytes32",
          "name": "",
          "type": "bytes32"
        }
      ],
      "name": "merkleRootByBatchKey",
      "outputs": [
        {
          "internalType": "bytes32",
          "name": "",
          "type": "bytes32"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [],
      "name": "owner",
      "outputs": [
        {
          "internalType": "address",
          "name": "",
          "type": "address"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [],
      "name": "pauseRegistrations",
      "outputs": [],
      "stateMutability": "nonpayable",
      "type": "function"
    },
    {
      "inputs": [],
      "name": "pendingOwner",
      "outputs": [
        {
          "internalType": "address",
          "name": "",
          "type": "address"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "",
          "type": "string"
        }
      ],
      "name": "prefixClaimRequests",
      "outputs": [
        {
          "internalType": "address",
          "name": "claimant",
          "type": "address"
        },
        {
          "internalType": "string",
          "name": "gs1Prefix",
          "type": "string"
        },
        {
          "internalType": "bytes32",
          "name": "domainProofHash",
          "type": "bytes32"
        },
        {
          "internalType": "bytes32",
          "name": "gs1ProofHash",
          "type": "bytes32"
        },
        {
          "internalType": "uint64",
          "name": "requestedAt",
          "type": "uint64"
        },
        {
          "internalType": "bool",
          "name": "exists",
          "type": "bool"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "",
          "type": "string"
        }
      ],
      "name": "prefixClaims",
      "outputs": [
        {
          "internalType": "address",
          "name": "claimant",
          "type": "address"
        },
        {
          "internalType": "bytes32",
          "name": "proofHash",
          "type": "bytes32"
        },
        {
          "internalType": "uint64",
          "name": "claimedAt",
          "type": "uint64"
        },
        {
          "internalType": "bool",
          "name": "resolved",
          "type": "bool"
        },
        {
          "internalType": "bool",
          "name": "upheld",
          "type": "bool"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "",
          "type": "string"
        }
      ],
      "name": "prefixDomainProof",
      "outputs": [
        {
          "internalType": "bytes32",
          "name": "",
          "type": "bytes32"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "",
          "type": "string"
        }
      ],
      "name": "prefixGs1",
      "outputs": [
        {
          "internalType": "string",
          "name": "",
          "type": "string"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "",
          "type": "string"
        }
      ],
      "name": "prefixGs1Proof",
      "outputs": [
        {
          "internalType": "bytes32",
          "name": "",
          "type": "bytes32"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "",
          "type": "string"
        }
      ],
      "name": "prefixOwner",
      "outputs": [
        {
          "internalType": "address",
          "name": "",
          "type": "address"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [],
      "name": "previousRegistry",
      "outputs": [
        {
          "internalType": "address",
          "name": "",
          "type": "address"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "bytes32",
          "name": "",
          "type": "bytes32"
        },
        {
          "internalType": "uint256",
          "name": "",
          "type": "uint256"
        }
      ],
      "name": "productEvents",
      "outputs": [
        {
          "internalType": "string",
          "name": "eventType",
          "type": "string"
        },
        {
          "internalType": "string",
          "name": "what",
          "type": "string"
        },
        {
          "internalType": "string",
          "name": "location",
          "type": "string"
        },
        {
          "internalType": "string",
          "name": "whenText",
          "type": "string"
        },
        {
          "internalType": "string",
          "name": "how",
          "type": "string"
        },
        {
          "internalType": "uint64",
          "name": "recordedAt",
          "type": "uint64"
        },
        {
          "internalType": "address",
          "name": "recorder",
          "type": "address"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "bytes32",
          "name": "",
          "type": "bytes32"
        }
      ],
      "name": "productExists",
      "outputs": [
        {
          "internalType": "bool",
          "name": "",
          "type": "bool"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "gtin",
          "type": "string"
        },
        {
          "internalType": "string",
          "name": "serial",
          "type": "string"
        }
      ],
      "name": "productKey",
      "outputs": [
        {
          "internalType": "bytes32",
          "name": "",
          "type": "bytes32"
        }
      ],
      "stateMutability": "pure",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "bytes32",
          "name": "",
          "type": "bytes32"
        }
      ],
      "name": "productMakerLevel",
      "outputs": [
        {
          "internalType": "uint8",
          "name": "",
          "type": "uint8"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "bytes32",
          "name": "",
          "type": "bytes32"
        }
      ],
      "name": "products",
      "outputs": [
        {
          "internalType": "string",
          "name": "gtin",
          "type": "string"
        },
        {
          "internalType": "string",
          "name": "serial",
          "type": "string"
        },
        {
          "internalType": "bytes32",
          "name": "serialHash",
          "type": "bytes32"
        },
        {
          "internalType": "bytes32",
          "name": "productHash",
          "type": "bytes32"
        },
        {
          "internalType": "address",
          "name": "maker",
          "type": "address"
        },
        {
          "internalType": "string",
          "name": "batch",
          "type": "string"
        },
        {
          "internalType": "uint64",
          "name": "expiry",
          "type": "uint64"
        },
        {
          "internalType": "uint64",
          "name": "registeredAt",
          "type": "uint64"
        },
        {
          "internalType": "bool",
          "name": "deactivated",
          "type": "bool"
        },
        {
          "internalType": "string",
          "name": "deactivatedReason",
          "type": "string"
        },
        {
          "internalType": "bool",
          "name": "concealedUsed",
          "type": "bool"
        },
        {
          "internalType": "uint256",
          "name": "scanCount",
          "type": "uint256"
        },
        {
          "internalType": "bytes",
          "name": "signature",
          "type": "bytes"
        },
        {
          "internalType": "address",
          "name": "signer",
          "type": "address"
        },
        {
          "internalType": "bytes32",
          "name": "concealedCodeHash",
          "type": "bytes32"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "address",
          "name": "maker",
          "type": "address"
        },
        {
          "internalType": "string",
          "name": "reason",
          "type": "string"
        }
      ],
      "name": "reactivateMaker",
      "outputs": [],
      "stateMutability": "nonpayable",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "gtin",
          "type": "string"
        },
        {
          "internalType": "string",
          "name": "serial",
          "type": "string"
        },
        {
          "internalType": "string",
          "name": "place",
          "type": "string"
        },
        {
          "internalType": "bool",
          "name": "concealedCheck",
          "type": "bool"
        }
      ],
      "name": "recordScan",
      "outputs": [
        {
          "internalType": "uint256",
          "name": "",
          "type": "uint256"
        }
      ],
      "stateMutability": "nonpayable",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "gtin",
          "type": "string"
        },
        {
          "internalType": "string",
          "name": "serial",
          "type": "string"
        },
        {
          "internalType": "string",
          "name": "place",
          "type": "string"
        },
        {
          "internalType": "string",
          "name": "code",
          "type": "string"
        }
      ],
      "name": "recordScanWithConcealed",
      "outputs": [
        {
          "internalType": "uint256",
          "name": "",
          "type": "uint256"
        }
      ],
      "stateMutability": "nonpayable",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string[]",
          "name": "gtins",
          "type": "string[]"
        },
        {
          "internalType": "string[]",
          "name": "serials",
          "type": "string[]"
        },
        {
          "internalType": "bytes32[]",
          "name": "productHashes",
          "type": "bytes32[]"
        },
        {
          "internalType": "string[]",
          "name": "batches",
          "type": "string[]"
        },
        {
          "internalType": "uint64[]",
          "name": "expiries",
          "type": "uint64[]"
        },
        {
          "internalType": "bytes[]",
          "name": "signatures",
          "type": "bytes[]"
        }
      ],
      "name": "registerBatch",
      "outputs": [
        {
          "internalType": "bytes32[]",
          "name": "",
          "type": "bytes32[]"
        }
      ],
      "stateMutability": "nonpayable",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string[]",
          "name": "gtins",
          "type": "string[]"
        },
        {
          "internalType": "string[]",
          "name": "serials",
          "type": "string[]"
        },
        {
          "internalType": "bytes32[]",
          "name": "productHashes",
          "type": "bytes32[]"
        },
        {
          "internalType": "string[]",
          "name": "batches",
          "type": "string[]"
        },
        {
          "internalType": "uint64[]",
          "name": "expiries",
          "type": "uint64[]"
        },
        {
          "internalType": "bytes[]",
          "name": "signatures",
          "type": "bytes[]"
        },
        {
          "internalType": "bytes32[]",
          "name": "concealedCodeHashes",
          "type": "bytes32[]"
        }
      ],
      "name": "registerBatchWithConcealed",
      "outputs": [
        {
          "internalType": "bytes32[]",
          "name": "",
          "type": "bytes32[]"
        }
      ],
      "stateMutability": "nonpayable",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "name",
          "type": "string"
        }
      ],
      "name": "registerMaker",
      "outputs": [],
      "stateMutability": "nonpayable",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "bytes32",
          "name": "root",
          "type": "bytes32"
        },
        {
          "internalType": "string",
          "name": "batch",
          "type": "string"
        },
        {
          "internalType": "uint256",
          "name": "count",
          "type": "uint256"
        },
        {
          "internalType": "uint64",
          "name": "expiry",
          "type": "uint64"
        }
      ],
      "name": "registerMerkleRoot",
      "outputs": [],
      "stateMutability": "nonpayable",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "gtin",
          "type": "string"
        },
        {
          "internalType": "string",
          "name": "serial",
          "type": "string"
        },
        {
          "internalType": "bytes32",
          "name": "productHash_",
          "type": "bytes32"
        },
        {
          "internalType": "string",
          "name": "batch",
          "type": "string"
        },
        {
          "internalType": "uint64",
          "name": "expiry",
          "type": "uint64"
        },
        {
          "internalType": "bytes",
          "name": "signature",
          "type": "bytes"
        }
      ],
      "name": "registerProduct",
      "outputs": [
        {
          "internalType": "bytes32",
          "name": "",
          "type": "bytes32"
        }
      ],
      "stateMutability": "nonpayable",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "gtin",
          "type": "string"
        },
        {
          "internalType": "string",
          "name": "serial",
          "type": "string"
        },
        {
          "internalType": "bytes32",
          "name": "productHash_",
          "type": "bytes32"
        },
        {
          "internalType": "string",
          "name": "batch",
          "type": "string"
        },
        {
          "internalType": "uint64",
          "name": "expiry",
          "type": "uint64"
        },
        {
          "internalType": "bytes",
          "name": "signature",
          "type": "bytes"
        },
        {
          "internalType": "bytes32",
          "name": "concealedCodeHash_",
          "type": "bytes32"
        }
      ],
      "name": "registerProductWithConcealed",
      "outputs": [
        {
          "internalType": "bytes32",
          "name": "",
          "type": "bytes32"
        }
      ],
      "stateMutability": "nonpayable",
      "type": "function"
    },
    {
      "inputs": [],
      "name": "registrationsPaused",
      "outputs": [
        {
          "internalType": "bool",
          "name": "",
          "type": "bool"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "companyPrefix",
          "type": "string"
        }
      ],
      "name": "rejectPrefixClaim",
      "outputs": [],
      "stateMutability": "nonpayable",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "address",
          "name": "maker",
          "type": "address"
        }
      ],
      "name": "removeMaker",
      "outputs": [],
      "stateMutability": "nonpayable",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "bytes32",
          "name": "evidenceHash",
          "type": "bytes32"
        },
        {
          "internalType": "string",
          "name": "legalName",
          "type": "string"
        },
        {
          "internalType": "string",
          "name": "businessReg",
          "type": "string"
        },
        {
          "internalType": "string",
          "name": "gs1Prefix",
          "type": "string"
        },
        {
          "internalType": "string",
          "name": "domain",
          "type": "string"
        },
        {
          "internalType": "string",
          "name": "email",
          "type": "string"
        }
      ],
      "name": "requestVerification",
      "outputs": [],
      "stateMutability": "nonpayable",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "serial",
          "type": "string"
        }
      ],
      "name": "serialHash",
      "outputs": [
        {
          "internalType": "bytes32",
          "name": "",
          "type": "bytes32"
        }
      ],
      "stateMutability": "pure",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "gtin",
          "type": "string"
        },
        {
          "internalType": "string",
          "name": "serial",
          "type": "string"
        },
        {
          "internalType": "bytes32",
          "name": "concealedCodeHash_",
          "type": "bytes32"
        }
      ],
      "name": "setConcealedCodeHash",
      "outputs": [],
      "stateMutability": "nonpayable",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "address",
          "name": "previous",
          "type": "address"
        }
      ],
      "name": "setPreviousRegistry",
      "outputs": [],
      "stateMutability": "nonpayable",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "bytes32",
          "name": "evidenceHash",
          "type": "bytes32"
        }
      ],
      "name": "submitVerificationEvidence",
      "outputs": [],
      "stateMutability": "nonpayable",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "address",
          "name": "newOwner",
          "type": "address"
        }
      ],
      "name": "transferOwnership",
      "outputs": [],
      "stateMutability": "nonpayable",
      "type": "function"
    },
    {
      "inputs": [],
      "name": "unpauseRegistrations",
      "outputs": [],
      "stateMutability": "nonpayable",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "address",
          "name": "maker",
          "type": "address"
        }
      ],
      "name": "unverifyMaker",
      "outputs": [],
      "stateMutability": "nonpayable",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "gtin",
          "type": "string"
        }
      ],
      "name": "validateGtin",
      "outputs": [
        {
          "internalType": "bool",
          "name": "",
          "type": "bool"
        }
      ],
      "stateMutability": "pure",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "serial",
          "type": "string"
        }
      ],
      "name": "validateSerialChecksum",
      "outputs": [
        {
          "internalType": "bool",
          "name": "",
          "type": "bool"
        }
      ],
      "stateMutability": "pure",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "address",
          "name": "",
          "type": "address"
        }
      ],
      "name": "verificationEvidenceHash",
      "outputs": [
        {
          "internalType": "bytes32",
          "name": "",
          "type": "bytes32"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "address",
          "name": "maker",
          "type": "address"
        }
      ],
      "name": "verifyMaker",
      "outputs": [],
      "stateMutability": "nonpayable",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "bytes32",
          "name": "root",
          "type": "bytes32"
        },
        {
          "internalType": "bytes32",
          "name": "leaf",
          "type": "bytes32"
        },
        {
          "internalType": "bytes32[]",
          "name": "proof",
          "type": "bytes32[]"
        }
      ],
      "name": "verifyMerkleProof",
      "outputs": [
        {
          "internalType": "bool",
          "name": "",
          "type": "bool"
        }
      ],
      "stateMutability": "pure",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "address",
          "name": "registry_",
          "type": "address"
        }
      ],
      "stateMutability": "nonpayable",
      "type": "constructor"
    },
    {
      "inputs": [
        {
          "internalType": "address",
          "name": "maker",
          "type": "address"
        },
        {
          "internalType": "string",
          "name": "batch",
          "type": "string"
        }
      ],
      "name": "getBatchKeys",
      "outputs": [
        {
          "internalType": "bytes32[]",
          "name": "",
          "type": "bytes32[]"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "gtin",
          "type": "string"
        },
        {
          "internalType": "string",
          "name": "serial",
          "type": "string"
        }
      ],
      "name": "getEvents",
      "outputs": [
        {
          "components": [
            {
              "internalType": "string",
              "name": "eventType",
              "type": "string"
            },
            {
              "internalType": "string",
              "name": "what",
              "type": "string"
            },
            {
              "internalType": "string",
              "name": "location",
              "type": "string"
            },
            {
              "internalType": "string",
              "name": "whenText",
              "type": "string"
            },
            {
              "internalType": "string",
              "name": "how",
              "type": "string"
            },
            {
              "internalType": "uint64",
              "name": "recordedAt",
              "type": "uint64"
            },
            {
              "internalType": "address",
              "name": "recorder",
              "type": "address"
            }
          ],
          "internalType": "struct IProductRegistry.JourneyEvent[]",
          "name": "",
          "type": "tuple[]"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "address",
          "name": "maker",
          "type": "address"
        }
      ],
      "name": "getMakerProducts",
      "outputs": [
        {
          "internalType": "bytes32[]",
          "name": "",
          "type": "bytes32[]"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "address",
          "name": "maker",
          "type": "address"
        }
      ],
      "name": "getMakerProfile",
      "outputs": [
        {
          "internalType": "string",
          "name": "companyPrefix",
          "type": "string"
        },
        {
          "internalType": "string",
          "name": "domain",
          "type": "string"
        },
        {
          "internalType": "string",
          "name": "gs1Prefix",
          "type": "string"
        },
        {
          "internalType": "string",
          "name": "businessReg",
          "type": "string"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "address",
          "name": "maker",
          "type": "address"
        }
      ],
      "name": "getMakerVerification",
      "outputs": [
        {
          "internalType": "uint8",
          "name": "level",
          "type": "uint8"
        },
        {
          "internalType": "bytes32",
          "name": "evidenceHash",
          "type": "bytes32"
        },
        {
          "internalType": "uint64",
          "name": "verifiedAt",
          "type": "uint64"
        },
        {
          "internalType": "bytes32",
          "name": "labAttestationHash",
          "type": "bytes32"
        },
        {
          "internalType": "bool",
          "name": "deactivated",
          "type": "bool"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [],
      "name": "getMakers",
      "outputs": [
        {
          "internalType": "address[]",
          "name": "",
          "type": "address[]"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "companyPrefix",
          "type": "string"
        }
      ],
      "name": "getPrefixClaimRequest",
      "outputs": [
        {
          "internalType": "address",
          "name": "claimant",
          "type": "address"
        },
        {
          "internalType": "string",
          "name": "gs1Prefix",
          "type": "string"
        },
        {
          "internalType": "bytes32",
          "name": "domainProofHash",
          "type": "bytes32"
        },
        {
          "internalType": "bytes32",
          "name": "gs1ProofHash",
          "type": "bytes32"
        },
        {
          "internalType": "uint64",
          "name": "requestedAt",
          "type": "uint64"
        },
        {
          "internalType": "bool",
          "name": "exists",
          "type": "bool"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "companyPrefix",
          "type": "string"
        }
      ],
      "name": "getPrefixOwner",
      "outputs": [
        {
          "internalType": "address",
          "name": "",
          "type": "address"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "gtin",
          "type": "string"
        },
        {
          "internalType": "string",
          "name": "serial",
          "type": "string"
        }
      ],
      "name": "getProduct",
      "outputs": [
        {
          "components": [
            {
              "internalType": "string",
              "name": "gtin",
              "type": "string"
            },
            {
              "internalType": "string",
              "name": "serial",
              "type": "string"
            },
            {
              "internalType": "bytes32",
              "name": "serialHash",
              "type": "bytes32"
            },
            {
              "internalType": "bytes32",
              "name": "productHash",
              "type": "bytes32"
            },
            {
              "internalType": "address",
              "name": "maker",
              "type": "address"
            },
            {
              "internalType": "string",
              "name": "batch",
              "type": "string"
            },
            {
              "internalType": "uint64",
              "name": "expiry",
              "type": "uint64"
            },
            {
              "internalType": "uint64",
              "name": "registeredAt",
              "type": "uint64"
            },
            {
              "internalType": "bool",
              "name": "deactivated",
              "type": "bool"
            },
            {
              "internalType": "string",
              "name": "deactivatedReason",
              "type": "string"
            },
            {
              "internalType": "bool",
              "name": "concealedUsed",
              "type": "bool"
            },
            {
              "internalType": "uint256",
              "name": "scanCount",
              "type": "uint256"
            },
            {
              "internalType": "bytes",
              "name": "signature",
              "type": "bytes"
            },
            {
              "internalType": "address",
              "name": "signer",
              "type": "address"
            },
            {
              "internalType": "bytes32",
              "name": "concealedCodeHash",
              "type": "bytes32"
            }
          ],
          "internalType": "struct IProductRegistry.Product",
          "name": "",
          "type": "tuple"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "gtin",
          "type": "string"
        },
        {
          "internalType": "string",
          "name": "serial",
          "type": "string"
        }
      ],
      "name": "hasConcealedCodeHash",
      "outputs": [
        {
          "internalType": "bool",
          "name": "",
          "type": "bool"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "gtin",
          "type": "string"
        },
        {
          "internalType": "string",
          "name": "serial",
          "type": "string"
        }
      ],
      "name": "isSerialUsed",
      "outputs": [
        {
          "internalType": "bool",
          "name": "exists",
          "type": "bool"
        },
        {
          "internalType": "uint256",
          "name": "scanCount",
          "type": "uint256"
        },
        {
          "internalType": "bool",
          "name": "concealedUsed",
          "type": "bool"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "address",
          "name": "maker",
          "type": "address"
        }
      ],
      "name": "makerInfo",
      "outputs": [
        {
          "internalType": "bool",
          "name": "approved",
          "type": "bool"
        },
        {
          "internalType": "bool",
          "name": "verified",
          "type": "bool"
        },
        {
          "internalType": "bool",
          "name": "openMaker",
          "type": "bool"
        },
        {
          "internalType": "string",
          "name": "name",
          "type": "string"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "address",
          "name": "maker",
          "type": "address"
        }
      ],
      "name": "makerVerificationLevel",
      "outputs": [
        {
          "internalType": "uint8",
          "name": "",
          "type": "uint8"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "gtin",
          "type": "string"
        },
        {
          "internalType": "string",
          "name": "serial",
          "type": "string"
        }
      ],
      "name": "productVerificationLevel",
      "outputs": [
        {
          "internalType": "uint8",
          "name": "",
          "type": "uint8"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [],
      "name": "registry",
      "outputs": [
        {
          "internalType": "contract IProductRegistry",
          "name": "",
          "type": "address"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "gtin",
          "type": "string"
        },
        {
          "internalType": "string",
          "name": "serial",
          "type": "string"
        },
        {
          "internalType": "bytes32",
          "name": "expectedHash",
          "type": "bytes32"
        }
      ],
      "name": "verifyProduct",
      "outputs": [
        {
          "internalType": "bool",
          "name": "exists",
          "type": "bool"
        },
        {
          "internalType": "bool",
          "name": "hashMatches",
          "type": "bool"
        },
        {
          "internalType": "address",
          "name": "signer",
          "type": "address"
        },
        {
          "internalType": "bool",
          "name": "signatureOk",
          "type": "bool"
        },
        {
          "internalType": "bool",
          "name": "deactivated",
          "type": "bool"
        },
        {
          "internalType": "bool",
          "name": "concealedUsed",
          "type": "bool"
        },
        {
          "internalType": "uint256",
          "name": "scanCount",
          "type": "uint256"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    }
  ],
  "viewsAbi": [
    {
      "inputs": [
        {
          "internalType": "address",
          "name": "registry_",
          "type": "address"
        }
      ],
      "stateMutability": "nonpayable",
      "type": "constructor"
    },
    {
      "inputs": [],
      "name": "InvalidSignature",
      "type": "error"
    },
    {
      "inputs": [],
      "name": "NotFound",
      "type": "error"
    },
    {
      "inputs": [],
      "name": "ZeroAddress",
      "type": "error"
    },
    {
      "inputs": [
        {
          "internalType": "address",
          "name": "maker",
          "type": "address"
        },
        {
          "internalType": "string",
          "name": "batch",
          "type": "string"
        }
      ],
      "name": "getBatchKeys",
      "outputs": [
        {
          "internalType": "bytes32[]",
          "name": "",
          "type": "bytes32[]"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "gtin",
          "type": "string"
        },
        {
          "internalType": "string",
          "name": "serial",
          "type": "string"
        }
      ],
      "name": "getEvents",
      "outputs": [
        {
          "components": [
            {
              "internalType": "string",
              "name": "eventType",
              "type": "string"
            },
            {
              "internalType": "string",
              "name": "what",
              "type": "string"
            },
            {
              "internalType": "string",
              "name": "location",
              "type": "string"
            },
            {
              "internalType": "string",
              "name": "whenText",
              "type": "string"
            },
            {
              "internalType": "string",
              "name": "how",
              "type": "string"
            },
            {
              "internalType": "uint64",
              "name": "recordedAt",
              "type": "uint64"
            },
            {
              "internalType": "address",
              "name": "recorder",
              "type": "address"
            }
          ],
          "internalType": "struct IProductRegistry.JourneyEvent[]",
          "name": "",
          "type": "tuple[]"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "address",
          "name": "maker",
          "type": "address"
        }
      ],
      "name": "getMakerProducts",
      "outputs": [
        {
          "internalType": "bytes32[]",
          "name": "",
          "type": "bytes32[]"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "address",
          "name": "maker",
          "type": "address"
        }
      ],
      "name": "getMakerProfile",
      "outputs": [
        {
          "internalType": "string",
          "name": "companyPrefix",
          "type": "string"
        },
        {
          "internalType": "string",
          "name": "domain",
          "type": "string"
        },
        {
          "internalType": "string",
          "name": "gs1Prefix",
          "type": "string"
        },
        {
          "internalType": "string",
          "name": "businessReg",
          "type": "string"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "address",
          "name": "maker",
          "type": "address"
        }
      ],
      "name": "getMakerVerification",
      "outputs": [
        {
          "internalType": "uint8",
          "name": "level",
          "type": "uint8"
        },
        {
          "internalType": "bytes32",
          "name": "evidenceHash",
          "type": "bytes32"
        },
        {
          "internalType": "uint64",
          "name": "verifiedAt",
          "type": "uint64"
        },
        {
          "internalType": "bytes32",
          "name": "labAttestationHash",
          "type": "bytes32"
        },
        {
          "internalType": "bool",
          "name": "deactivated",
          "type": "bool"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [],
      "name": "getMakers",
      "outputs": [
        {
          "internalType": "address[]",
          "name": "",
          "type": "address[]"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "companyPrefix",
          "type": "string"
        }
      ],
      "name": "getPrefixClaimRequest",
      "outputs": [
        {
          "internalType": "address",
          "name": "claimant",
          "type": "address"
        },
        {
          "internalType": "string",
          "name": "gs1Prefix",
          "type": "string"
        },
        {
          "internalType": "bytes32",
          "name": "domainProofHash",
          "type": "bytes32"
        },
        {
          "internalType": "bytes32",
          "name": "gs1ProofHash",
          "type": "bytes32"
        },
        {
          "internalType": "uint64",
          "name": "requestedAt",
          "type": "uint64"
        },
        {
          "internalType": "bool",
          "name": "exists",
          "type": "bool"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "companyPrefix",
          "type": "string"
        }
      ],
      "name": "getPrefixOwner",
      "outputs": [
        {
          "internalType": "address",
          "name": "",
          "type": "address"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "gtin",
          "type": "string"
        },
        {
          "internalType": "string",
          "name": "serial",
          "type": "string"
        }
      ],
      "name": "getProduct",
      "outputs": [
        {
          "components": [
            {
              "internalType": "string",
              "name": "gtin",
              "type": "string"
            },
            {
              "internalType": "string",
              "name": "serial",
              "type": "string"
            },
            {
              "internalType": "bytes32",
              "name": "serialHash",
              "type": "bytes32"
            },
            {
              "internalType": "bytes32",
              "name": "productHash",
              "type": "bytes32"
            },
            {
              "internalType": "address",
              "name": "maker",
              "type": "address"
            },
            {
              "internalType": "string",
              "name": "batch",
              "type": "string"
            },
            {
              "internalType": "uint64",
              "name": "expiry",
              "type": "uint64"
            },
            {
              "internalType": "uint64",
              "name": "registeredAt",
              "type": "uint64"
            },
            {
              "internalType": "bool",
              "name": "deactivated",
              "type": "bool"
            },
            {
              "internalType": "string",
              "name": "deactivatedReason",
              "type": "string"
            },
            {
              "internalType": "bool",
              "name": "concealedUsed",
              "type": "bool"
            },
            {
              "internalType": "uint256",
              "name": "scanCount",
              "type": "uint256"
            },
            {
              "internalType": "bytes",
              "name": "signature",
              "type": "bytes"
            },
            {
              "internalType": "address",
              "name": "signer",
              "type": "address"
            },
            {
              "internalType": "bytes32",
              "name": "concealedCodeHash",
              "type": "bytes32"
            }
          ],
          "internalType": "struct IProductRegistry.Product",
          "name": "",
          "type": "tuple"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "gtin",
          "type": "string"
        },
        {
          "internalType": "string",
          "name": "serial",
          "type": "string"
        }
      ],
      "name": "hasConcealedCodeHash",
      "outputs": [
        {
          "internalType": "bool",
          "name": "",
          "type": "bool"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "gtin",
          "type": "string"
        },
        {
          "internalType": "string",
          "name": "serial",
          "type": "string"
        }
      ],
      "name": "isSerialUsed",
      "outputs": [
        {
          "internalType": "bool",
          "name": "exists",
          "type": "bool"
        },
        {
          "internalType": "uint256",
          "name": "scanCount",
          "type": "uint256"
        },
        {
          "internalType": "bool",
          "name": "concealedUsed",
          "type": "bool"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "address",
          "name": "maker",
          "type": "address"
        }
      ],
      "name": "makerInfo",
      "outputs": [
        {
          "internalType": "bool",
          "name": "approved",
          "type": "bool"
        },
        {
          "internalType": "bool",
          "name": "verified",
          "type": "bool"
        },
        {
          "internalType": "bool",
          "name": "openMaker",
          "type": "bool"
        },
        {
          "internalType": "string",
          "name": "name",
          "type": "string"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "address",
          "name": "maker",
          "type": "address"
        }
      ],
      "name": "makerVerificationLevel",
      "outputs": [
        {
          "internalType": "uint8",
          "name": "",
          "type": "uint8"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "gtin",
          "type": "string"
        },
        {
          "internalType": "string",
          "name": "serial",
          "type": "string"
        }
      ],
      "name": "productVerificationLevel",
      "outputs": [
        {
          "internalType": "uint8",
          "name": "",
          "type": "uint8"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [],
      "name": "registry",
      "outputs": [
        {
          "internalType": "contract IProductRegistry",
          "name": "",
          "type": "address"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "gtin",
          "type": "string"
        },
        {
          "internalType": "string",
          "name": "serial",
          "type": "string"
        },
        {
          "internalType": "bytes32",
          "name": "expectedHash",
          "type": "bytes32"
        }
      ],
      "name": "verifyProduct",
      "outputs": [
        {
          "internalType": "bool",
          "name": "exists",
          "type": "bool"
        },
        {
          "internalType": "bool",
          "name": "hashMatches",
          "type": "bool"
        },
        {
          "internalType": "address",
          "name": "signer",
          "type": "address"
        },
        {
          "internalType": "bool",
          "name": "signatureOk",
          "type": "bool"
        },
        {
          "internalType": "bool",
          "name": "deactivated",
          "type": "bool"
        },
        {
          "internalType": "bool",
          "name": "concealedUsed",
          "type": "bool"
        },
        {
          "internalType": "uint256",
          "name": "scanCount",
          "type": "uint256"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    }
  ]
};
