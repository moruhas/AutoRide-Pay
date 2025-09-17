import { describe, it, expect, beforeEach } from "vitest";
import { uintCV } from "@stacks/transactions";
import { Buffer } from "buffer";

const ERR_NOT_AUTHORIZED = 100;
const ERR_INVALID_RIDE_ID = 101;
const ERR_RIDE_NOT_LOCKED = 103;
const ERR_INVALID_ORACLE = 105;
const ERR_INVALID_COMPLETION_HASH = 106;
const ERR_RIDE_NOT_FOUND = 109;
const ERR_INVALID_AMOUNT = 110;
const ERR_INVALID_STATUS = 111;
const ERR_DISPUTE_ACTIVE = 112;
const ERR_MAX_DEPOSITS_EXCEEDED = 117;
const ERR_INVALID_REFUND = 119;

interface Escrow {
  passenger: string;
  vehicleOwner: string;
  amount: number;
  status: string;
  completionHash: Buffer;
  depositTime: number;
  releaseTime: number | null;
  disputeActive: boolean;
  partialRelease: number;
  refundAmount: number;
}

interface Dispute {
  resolver: string;
  outcome: string;
}

interface Result<T> {
  ok: boolean;
  value: T;
}

class PaymentEscrowMock {
  state: {
    oracleContract: string;
    maxDeposits: number;
    feeRate: number;
    admin: string;
    tokenContract: string;
    totalEscrows: number;
    escrows: Map<number, Escrow>;
    escrowFees: Map<number, number>;
    escrowDisputes: Map<number, Dispute>;
  } = {
    oracleContract: "ST1TEST",
    maxDeposits: 1000,
    feeRate: 1,
    admin: "ST1TEST",
    tokenContract: "ST2TOKEN",
    totalEscrows: 0,
    escrows: new Map(),
    escrowFees: new Map(),
    escrowDisputes: new Map(),
  };
  blockHeight: number = 0;
  caller: string = "ST1TEST";
  contractCaller: string = "ST1TEST";
  transfers: Array<{ amount: number; from: string; to: string }> = [];

  constructor() {
    this.reset();
  }

  reset() {
    this.state = {
      oracleContract: "ST1TEST",
      maxDeposits: 1000,
      feeRate: 1,
      admin: "ST1TEST",
      tokenContract: "ST2TOKEN",
      totalEscrows: 0,
      escrows: new Map(),
      escrowFees: new Map(),
      escrowDisputes: new Map(),
    };
    this.blockHeight = 0;
    this.caller = "ST1TEST";
    this.contractCaller = "ST1TEST";
    this.transfers = [];
  }

  setOracleContract(newOracle: string): Result<boolean> {
    if (this.caller !== this.state.admin) return { ok: false, value: ERR_NOT_AUTHORIZED };
    if (newOracle === "SP000000000000000000002Q6VF78") return { ok: false, value: ERR_NOT_AUTHORIZED };
    this.state.oracleContract = newOracle;
    return { ok: true, value: true };
  }

  setFeeRate(newRate: number): Result<boolean> {
    if (this.caller !== this.state.admin) return { ok: false, value: ERR_NOT_AUTHORIZED };
    if (newRate > 10) return { ok: false, value: ERR_INVALID_AMOUNT };
    this.state.feeRate = newRate;
    return { ok: true, value: true };
  }

  setTokenContract(newToken: string): Result<boolean> {
    if (this.caller !== this.state.admin) return { ok: false, value: ERR_NOT_AUTHORIZED };
    if (newToken === "SP000000000000000000002Q6VF78") return { ok: false, value: ERR_NOT_AUTHORIZED };
    this.state.tokenContract = newToken;
    return { ok: true, value: true };
  }

  lockEscrow(rideId: number, vehicleOwner: string, amount: number): Result<boolean> {
    if (this.state.totalEscrows >= this.state.maxDeposits) return { ok: false, value: ERR_MAX_DEPOSITS_EXCEEDED };
    if (amount <= 0) return { ok: false, value: ERR_INVALID_AMOUNT };
    if (vehicleOwner === this.caller) return { ok: false, value: ERR_NOT_AUTHORIZED };
    if (this.state.escrows.has(rideId)) return { ok: false, value: ERR_INVALID_RIDE_ID };
    const fee = Math.floor((amount * this.state.feeRate) / 100);
    this.state.escrowFees.set(rideId, fee);
    this.state.escrows.set(rideId, {
      passenger: this.caller,
      vehicleOwner,
      amount: amount - fee,
      status: "locked",
      completionHash: Buffer.alloc(32),
      depositTime: this.blockHeight,
      releaseTime: null,
      disputeActive: false,
      partialRelease: 0,
      refundAmount: 0,
    });
    this.state.totalEscrows++;
    this.transfers.push({ amount, from: this.caller, to: "contract" });
    return { ok: true, value: true };
  }

  releaseEscrow(rideId: number, completionHash: Buffer): Result<boolean> {
    const escrow = this.state.escrows.get(rideId);
    if (!escrow) return { ok: false, value: ERR_RIDE_NOT_FOUND };
    if (this.contractCaller !== this.state.oracleContract) return { ok: false, value: ERR_INVALID_ORACLE };
    if (completionHash.length === 0) return { ok: false, value: ERR_INVALID_COMPLETION_HASH };
    if (escrow.status !== "locked") return { ok: false, value: ERR_RIDE_NOT_LOCKED };
    if (escrow.disputeActive) return { ok: false, value: ERR_DISPUTE_ACTIVE };
    this.state.escrows.set(rideId, { ...escrow, status: "released", completionHash, releaseTime: this.blockHeight });
    this.transfers.push({ amount: escrow.amount, from: "contract", to: escrow.vehicleOwner });
    return { ok: true, value: true };
  }

  initiateDispute(rideId: number): Result<boolean> {
    const escrow = this.state.escrows.get(rideId);
    if (!escrow) return { ok: false, value: ERR_RIDE_NOT_FOUND };
    if (this.caller !== escrow.passenger) return { ok: false, value: ERR_NOT_AUTHORIZED };
    if (escrow.status !== "locked") return { ok: false, value: ERR_RIDE_NOT_LOCKED };
    this.state.escrows.set(rideId, { ...escrow, disputeActive: true, status: "disputed" });
    this.state.escrowDisputes.set(rideId, { resolver: this.state.admin, outcome: "pending" });
    return { ok: true, value: true };
  }

  resolveDispute(rideId: number, outcome: string, refundPercent: number): Result<boolean> {
    const escrow = this.state.escrows.get(rideId);
    if (!escrow) return { ok: false, value: ERR_RIDE_NOT_FOUND };
    const dispute = this.state.escrowDisputes.get(rideId);
    if (!dispute) return { ok: false, value: ERR_DISPUTE_ACTIVE };
    if (this.caller !== dispute.resolver) return { ok: false, value: ERR_NOT_AUTHORIZED };
    if (!escrow.disputeActive) return { ok: false, value: ERR_DISPUTE_ACTIVE };
    if (!["release", "refund"].includes(outcome)) return { ok: false, value: ERR_INVALID_STATUS };
    if (refundPercent > 100) return { ok: false, value: ERR_INVALID_REFUND };
    const refundAmount = Math.floor((escrow.amount * refundPercent) / 100);
    const releaseAmount = escrow.amount - refundAmount;
    if (outcome === "refund") {
      this.transfers.push({ amount: refundAmount, from: "contract", to: escrow.passenger });
      this.transfers.push({ amount: releaseAmount, from: "contract", to: escrow.vehicleOwner });
      this.state.escrows.set(rideId, { ...escrow, status: "refunded", refundAmount, partialRelease: releaseAmount, disputeActive: false });
    } else {
      this.transfers.push({ amount: escrow.amount, from: "contract", to: escrow.vehicleOwner });
      this.state.escrows.set(rideId, { ...escrow, status: "released", disputeActive: false });
    }
    this.state.escrowDisputes.set(rideId, { ...dispute, outcome });
    return { ok: true, value: true };
  }

  withdrawFees(rideId: number, recipient: string): Result<boolean> {
    const fee = this.state.escrowFees.get(rideId);
    if (fee === undefined) return { ok: false, value: ERR_RIDE_NOT_FOUND };
    if (this.caller !== this.state.admin) return { ok: false, value: ERR_NOT_AUTHORIZED };
    if (recipient === "SP000000000000000000002Q6VF78") return { ok: false, value: ERR_NOT_AUTHORIZED };
    this.transfers.push({ amount: fee, from: "contract", to: recipient });
    this.state.escrowFees.delete(rideId);
    return { ok: true, value: true };
  }

  getEscrow(rideId: number): Escrow | null {
    return this.state.escrows.get(rideId) || null;
  }

  getTotalEscrows(): Result<number> {
    return { ok: true, value: this.state.totalEscrows };
  }
}

describe("PaymentEscrow", () => {
  let contract: PaymentEscrowMock;

  beforeEach(() => {
    contract = new PaymentEscrowMock();
    contract.reset();
  });

  it("locks escrow successfully", () => {
    const result = contract.lockEscrow(1, "ST3OWNER", 1000);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const escrow = contract.getEscrow(1);
    expect(escrow?.amount).toBe(990);
    expect(escrow?.status).toBe("locked");
    expect(contract.state.escrowFees.get(1)).toBe(10);
    expect(contract.transfers).toEqual([{ amount: 1000, from: "ST1TEST", to: "contract" }]);
  });

  it("rejects lock with invalid amount", () => {
    const result = contract.lockEscrow(1, "ST3OWNER", 0);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_AMOUNT);
  });

  it("releases escrow successfully", () => {
    contract.lockEscrow(1, "ST3OWNER", 1000);
    contract.contractCaller = contract.state.oracleContract;
    const hash = Buffer.from("test-hash".padEnd(32, "0"));
    const result = contract.releaseEscrow(1, hash);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const escrow = contract.getEscrow(1);
    expect(escrow?.status).toBe("released");
    expect(contract.transfers[1]).toEqual({ amount: 990, from: "contract", to: "ST3OWNER" });
  });

  it("rejects release from invalid oracle", () => {
    contract.lockEscrow(1, "ST3OWNER", 1000);
    contract.contractCaller = "ST4FAKE";
    const result = contract.releaseEscrow(1, Buffer.alloc(32));
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_ORACLE);
  });

  it("initiates dispute successfully", () => {
    contract.lockEscrow(1, "ST3OWNER", 1000);
    const result = contract.initiateDispute(1);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const escrow = contract.getEscrow(1);
    expect(escrow?.disputeActive).toBe(true);
    expect(escrow?.status).toBe("disputed");
  });

  it("rejects dispute from non-passenger", () => {
    contract.lockEscrow(1, "ST3OWNER", 1000);
    contract.caller = "ST4FAKE";
    const result = contract.initiateDispute(1);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_AUTHORIZED);
  });

  it("resolves dispute to refund", () => {
    contract.lockEscrow(1, "ST3OWNER", 1000);
    contract.initiateDispute(1);
    contract.caller = contract.state.admin;
    const result = contract.resolveDispute(1, "refund", 50);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const escrow = contract.getEscrow(1);
    expect(escrow?.status).toBe("refunded");
    expect(escrow?.refundAmount).toBe(495);
    expect(contract.transfers[1]).toEqual({ amount: 495, from: "contract", to: "ST1TEST" });
    expect(contract.transfers[2]).toEqual({ amount: 495, from: "contract", to: "ST3OWNER" });
  });

  it("resolves dispute to release", () => {
    contract.lockEscrow(1, "ST3OWNER", 1000);
    contract.initiateDispute(1);
    contract.caller = contract.state.admin;
    const result = contract.resolveDispute(1, "release", 0);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const escrow = contract.getEscrow(1);
    expect(escrow?.status).toBe("released");
    expect(contract.transfers[1]).toEqual({ amount: 990, from: "contract", to: "ST3OWNER" });
  });

  it("withdraws fees successfully", () => {
    contract.lockEscrow(1, "ST3OWNER", 1000);
    const result = contract.withdrawFees(1, "ST5RECIP");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.escrowFees.has(1)).toBe(false);
    expect(contract.transfers[1]).toEqual({ amount: 10, from: "contract", to: "ST5RECIP" });
  });

  it("rejects fee withdrawal from non-admin", () => {
    contract.lockEscrow(1, "ST3OWNER", 1000);
    contract.caller = "ST4FAKE";
    const result = contract.withdrawFees(1, "ST5RECIP");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_AUTHORIZED);
  });

  it("sets fee rate successfully", () => {
    const result = contract.setFeeRate(2);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.feeRate).toBe(2);
  });

  it("rejects invalid fee rate", () => {
    const result = contract.setFeeRate(11);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_AMOUNT);
  });

  it("gets total escrows correctly", () => {
    contract.lockEscrow(1, "ST3OWNER", 1000);
    contract.lockEscrow(2, "ST3OWNER", 2000);
    const result = contract.getTotalEscrows();
    expect(result.ok).toBe(true);
    expect(result.value).toBe(2);
  });

  it("uses Clarity types for parameters", () => {
    const rideId = uintCV(1);
    expect(rideId.value).toEqual(BigInt(1));
  });
});