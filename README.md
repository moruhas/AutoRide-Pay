# 🚗 AutoRide Pay: Blockchain-Powered Autonomous Vehicle Payments

Welcome to AutoRide Pay, the decentralized solution revolutionizing payments for autonomous vehicles on the Stacks blockchain! This Web3 project automates trustless payments for robotaxi services, ensuring passengers pay only after successful ride completion while protecting against fraud, disputes, and delays. Built with Clarity smart contracts, it solves the real-world problem of inefficient, centralized payment systems in autonomous mobility—reducing transaction costs, enabling instant settlements in STX or stablecoins, and providing verifiable ride data for transparency.

## ✨ Features

🚗 **Vehicle and User Onboarding**: Register autonomous vehicles and passengers with verified identities and wallets  
💳 **Escrow-Based Booking**: Secure deposits held in escrow until ride completion  
📍 **Oracle-Triggered Completion**: External oracles confirm ride end via GPS/mileage data, auto-releasing funds  
⚖️ **Dispute Resolution**: Time-bound challenges with evidence submission and community/DAO voting  
💸 **Automated Refunds**: Instant partial/full refunds for incomplete or unsatisfactory rides  
🔒 **Immutable Audit Trail**: Full ride history on-chain for insurance claims and compliance  
📊 **Token Incentives**: Reward drivers (vehicle owners) with governance tokens for safe rides  
✅ **Multi-Currency Support**: Pay in STX, SIP-010 tokens, or fiat-pegged stables  

## 🛠 How It Works

**For Passengers**

1. Connect your wallet and register via the UserRegistry contract.  
2. Search available vehicles in the VehicleRegistry and book a ride through the RideBooking contract—your deposit goes into the PaymentEscrow.  
3. Enjoy the ride! An external oracle (e.g., integrated with vehicle APIs) monitors progress.  
4. Upon completion (GPS confirmation), the RideCompletionOracle triggers fund release from escrow to the vehicle owner.  
5. If issues arise (e.g., detour or delay), initiate a dispute in the DisputeHandler for resolution and potential refunds via RefundProcessor.  

**For Vehicle Owners/Operators**

1. Register your autonomous fleet in the VehicleRegistry with proof of calibration and insurance.  
2. Accept bookings from the RideBooking contract, starting the ride and locking escrow.  
3. Complete the ride to trigger oracle validation and receive payments via PaymentEscrow.  
4. Earn bonus tokens from the TokenManager for high-rated, on-time services.  
5. Handle disputes transparently through the DisputeHandler, with on-chain evidence.  

**Core Smart Contracts (8 in Total)**

This system leverages 8 interconnected Clarity smart contracts for robustness and modularity:  
- **UserRegistry**: Manages passenger KYC-lite profiles and wallet bindings.  
- **VehicleRegistry**: Handles vehicle onboarding, status updates, and fleet management.  
- **RideBooking**: Facilitates ride reservations, route planning, and initial escrow deposits.  
- **PaymentEscrow**: Locks funds during rides and automates transfers on completion.  
- **RideCompletionOracle**: Integrates off-chain data (via Stacks oracles) to verify ride end and trigger events.  
- **DisputeHandler**: Processes claims with time limits, evidence hashing, and resolution voting.  
- **RefundProcessor**: Executes partial/full refunds based on dispute outcomes or early terminations.  
- **TokenManager**: Mints and distributes governance/utility tokens for incentives and staking.  

Boom! Payments are now seamless, secure, and decentralized—no more waiting for banks or dealing with shady ride-hailing apps. Deploy on Stacks testnet to test autonomous mobility's future!