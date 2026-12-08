// Live chain adapter for the TrueOrigin relayer, v0.6.
// Talks to the v0.4 ProductRegistry on Polygon Amoy with ethers.
// Amoy only: the adapter refuses any chain id other than 80002.
// The relayer private key is passed in, never read from a file
// here, never printed, never logged. Only the relayer wallet
// address is ever exposed, in the health check.
import { ethers } from "ethers";

export const CHAIN_ID = 80002;
export const CONTRACT_ADDRESS_DEFAULT =
  "0x98d1A32A550dFA85584F537dF4b60a1bB88c01d9";

// Minimal ABI: only the functions the relayer calls. The full
// ABI is in build/ProductRegistry.json.
export const RELAYER_ABI = [
  "function registerMaker(string name) external",
  "function registerBatch(string[] gtins, string[] serials, bytes32[] productHashes, string[] batches, uint64[] expiries, bytes[] signatures) external returns (bytes32[])",
  "function recordScan(string gtin, string serial, string place, bool concealedCheck) external returns (uint256)",
  "function requestVerification(bytes32 evidenceHash, string legalName, string businessReg, string gs1Prefix, string domain, string email) external",
  "function claimCompanyPrefix(string companyPrefix, string gs1Prefix, bytes32 domainProofHash, bytes32 gs1ProofHash) external",
  "function claimPrefix(string companyPrefix, bytes32 proofHash) external",
  "function isSerialUsed(string gtin, string serial) view returns (bool exists, uint256 scanCount, bool concealedUsed)",
  "function makerVerificationLevel(address maker) view returns (uint8)",
  "function isMaker(address maker) view returns (bool)",
  "function getMakerVerification(address maker) view returns (uint8 level, bytes32 evidenceHash, uint64 verifiedAt, bytes32 labAttestationHash, bool deactivated)",
  "function getPrefixOwner(string companyPrefix) view returns (address)",
];

export function createLiveChain({ rpcUrl, privateKey, contractAddress }) {
  if (!rpcUrl) throw new Error("AMOY_RPC_URL is required.");
  if (!privateKey) throw new Error("RELAYER_PRIVATE_KEY is required.");
  const address = contractAddress || CONTRACT_ADDRESS_DEFAULT;
  const provider = new ethers.JsonRpcProvider(rpcUrl);
  const relayerWallet = new ethers.Wallet(privateKey, provider);
  const contract = new ethers.Contract(address, RELAYER_ABI, provider);
  const relayerContract = new ethers.Contract(address, RELAYER_ABI, relayerWallet);

  async function checkChainId() {
    const network = await provider.getNetwork();
    if (network.chainId !== BigInt(CHAIN_ID)) {
      throw new Error(
        `Refusing to run: chain id is ${network.chainId}, expected ${CHAIN_ID} (Polygon Amoy).`
      );
    }
  }

  return {
    relayerAddress: relayerWallet.address,
    contractAddress: address,
    provider,
    checkChainId,
    async getMakerLevel(maker) {
      return Number(await contract.makerVerificationLevel(maker));
    },
    async isMaker(maker) {
      return await contract.isMaker(maker);
    },
    async isDeactivated(maker) {
      const v = await contract.getMakerVerification(maker);
      return !!v[4];
    },
    async isSerialUsed(gtin, serial) {
      const r = await contract.isSerialUsed(gtin, serial);
      return { exists: r[0], scanCount: Number(r[1]), concealedUsed: r[2] };
    },
    async getPrefixOwner(companyPrefix) {
      return await contract.getPrefixOwner(companyPrefix);
    },
    async fund(to, amountPol) {
      // Top up only when the wallet is below the amount asked
      // for, so a batch does not drain the relayer test POL
      // when the producer wallet already holds enough.
      const want = ethers.parseEther(String(amountPol));
      const balance = await provider.getBalance(to);
      if (balance >= want) {
        return { hash: null, blockNumber: null, skipped: true };
      }
      const tx = await relayerWallet.sendTransaction({
        to,
        value: want - balance,
      });
      const receipt = await tx.wait();
      return { hash: tx.hash, blockNumber: receipt.blockNumber, skipped: false };
    },
    async requestVerification(wallet, evidenceHash, legalName, businessReg, gs1Prefix, domain, email) {
      const signer = wallet.connect(provider);
      const c = new ethers.Contract(address, RELAYER_ABI, signer);
      const tx = await c.requestVerification(evidenceHash, legalName, businessReg, gs1Prefix, domain, email);
      const receipt = await tx.wait();
      return { hash: tx.hash, blockNumber: receipt.blockNumber };
    },
    async claimCompanyPrefix(wallet, companyPrefix, gs1Prefix, domainProofHash, gs1ProofHash) {
      const signer = wallet.connect(provider);
      const c = new ethers.Contract(address, RELAYER_ABI, signer);
      const tx = await c.claimCompanyPrefix(companyPrefix, gs1Prefix, domainProofHash, gs1ProofHash);
      const receipt = await tx.wait();
      return { hash: tx.hash, blockNumber: receipt.blockNumber };
    },
    async claimPrefix(wallet, companyPrefix, proofHash) {
      const signer = wallet.connect(provider);
      const c = new ethers.Contract(address, RELAYER_ABI, signer);
      const tx = await c.claimPrefix(companyPrefix, proofHash);
      const receipt = await tx.wait();
      return { hash: tx.hash, blockNumber: receipt.blockNumber };
    },
    async registerMaker(wallet, name) {
      const signer = wallet.connect(provider);
      const c = new ethers.Contract(address, RELAYER_ABI, signer);
      const tx = await c.registerMaker(name);
      const receipt = await tx.wait();
      return { hash: tx.hash, blockNumber: receipt.blockNumber };
    },
    async registerBatch(wallet, units) {
      const signer = wallet.connect(provider);
      const c = new ethers.Contract(address, RELAYER_ABI, signer);
      const tx = await c.registerBatch(
        units.map((u) => u.gtin),
        units.map((u) => u.serial),
        units.map((u) => u.productHash),
        units.map((u) => u.batch),
        units.map((u) => u.expiry),
        units.map((u) => u.signature)
      );
      const receipt = await tx.wait();
      return { hash: tx.hash, blockNumber: receipt.blockNumber };
    },
    async recordScan(gtin, serial, place, concealedCheck) {
      // Capture the used flag before the call, because after a
      // first concealed use the flag is true, and that must not
      // be reported as already used.
      const before = await contract.isSerialUsed(gtin, serial);
      const tx = await relayerContract.recordScan(gtin, serial, place || "", !!concealedCheck);
      const receipt = await tx.wait();
      // The ScanRecorded event carries the new scan count and
      // whether the concealed code was already used. Re-read
      // the serial instead of parsing logs, so the return shape
      // stays the same as the mock chain in tests.
      const after = await contract.isSerialUsed(gtin, serial);
      return {
        hash: tx.hash,
        blockNumber: receipt.blockNumber,
        scanCount: Number(after[1]),
        concealedAlreadyUsed: !!before[2] && !!concealedCheck,
      };
    },
  };
}
