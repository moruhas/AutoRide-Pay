(define-constant ERR-NOT-AUTHORIZED u100)
(define-constant ERR-INVALID-RIDE-ID u101)
(define-constant ERR-INSUFFICIENT-DEPOSIT u102)
(define-constant ERR-RIDE-NOT-LOCKED u103)
(define-constant ERR-RIDE-ALREADY-COMPLETED u104)
(define-constant ERR-INVALID-ORACLE u105)
(define-constant ERR-INVALID-COMPLETION-HASH u106)
(define-constant ERR-INSUFFICIENT-BALANCE u107)
(define-constant ERR-TRANSFER-FAILED u108)
(define-constant ERR-RIDE-NOT-FOUND u109)
(define-constant ERR-INVALID-AMOUNT u110)
(define-constant ERR-INVALID-STATUS u111)
(define-constant ERR-DISPUTE-ACTIVE u112)
(define-constant ERR-INVALID-RECIPIENT u113)
(define-constant ERR-ORACLE-NOT-SET u114)
(define-constant ERR-INVALID-TIMESTAMP u115)
(define-constant ERR-INVALID-TOKEN u116)
(define-constant ERR-MAX-DEPOSITS-EXCEEDED u117)
(define-constant ERR-INVALID-PARTIAL-RELEASE u118)
(define-constant ERR-INVALID-REFUND u119)
(define-constant ERR-INVALID-OWNER u120)

(define-data-var oracle-contract principal tx-sender)
(define-data-var max-deposits uint u1000)
(define-data-var fee-rate uint u1)
(define-data-var admin principal tx-sender)
(define-data-var token-contract principal tx-sender)
(define-data-var total-escrows uint u0)

(define-map escrows
  uint
  {
    passenger: principal,
    vehicle-owner: principal,
    amount: uint,
    status: (string-ascii 20),
    completion-hash: (buff 32),
    deposit-time: uint,
    release-time: (optional uint),
    dispute-active: bool,
    partial-release: uint,
    refund-amount: uint
  }
)

(define-map escrow-fees uint uint)
(define-map escrow-disputes uint {resolver: principal, outcome: (string-ascii 20)})

(define-trait sip-010-trait
  (
    (transfer (uint principal principal (optional (buff 34))) (response bool uint))
    (get-balance (principal) (response uint uint))
  )
)

(define-read-only (get-escrow (ride-id uint))
  (map-get? escrows ride-id)
)

(define-read-only (get-escrow-fee (ride-id uint))
  (map-get? escrow-fees ride-id)
)

(define-read-only (get-escrow-dispute (ride-id uint))
  (map-get? escrow-disputes ride-id)
)

(define-read-only (get-total-escrows)
  (ok (var-get total-escrows))
)

(define-private (validate-amount (amount uint))
  (if (> amount u0)
    (ok true)
    (err ERR-INVALID-AMOUNT))
)

(define-private (validate-principal (p principal))
  (if (not (is-eq p 'SP000000000000000000002Q6VF78))
    (ok true)
    (err ERR-INVALID-RECIPIENT))
)

(define-private (validate-status (status (string-ascii 20)))
  (if (or (is-eq status "locked") (is-eq status "released") (is-eq status "refunded") (is-eq status "disputed"))
    (ok true)
    (err ERR-INVALID-STATUS))
)

(define-private (validate-oracle (caller principal))
  (if (is-eq caller (var-get oracle-contract))
    (ok true)
    (err ERR-INVALID-ORACLE))
)

(define-private (validate-completion-hash (hash (buff 32)))
  (if (> (len hash) u0)
    (ok true)
    (err ERR-INVALID-COMPLETION-HASH))
)

(define-private (validate-timestamp (ts uint))
  (if (>= ts block-height)
    (ok true)
    (err ERR-INVALID-TIMESTAMP))
)

(define-private (validate-token (token principal))
  (if (not (is-eq token 'SP000000000000000000002Q6VF78))
    (ok true)
    (err ERR-INVALID-TOKEN))
)

(define-private (calculate-fee (amount uint))
  (* amount (var-get fee-rate))
)

(define-public (set-oracle-contract (new-oracle principal))
  (begin
    (asserts! (is-eq tx-sender (var-get admin)) (err ERR-NOT-AUTHORIZED))
    (try! (validate-principal new-oracle))
    (var-set oracle-contract new-oracle)
    (ok true)
  )
)

(define-public (set-fee-rate (new-rate uint))
  (begin
    (asserts! (is-eq tx-sender (var-get admin)) (err ERR-NOT-AUTHORIZED))
    (asserts! (<= new-rate u10) (err ERR-INVALID-AMOUNT))
    (var-set fee-rate new-rate)
    (ok true)
  )
)

(define-public (set-token-contract (new-token principal))
  (begin
    (asserts! (is-eq tx-sender (var-get admin)) (err ERR-NOT-AUTHORIZED))
    (try! (validate-token new-token))
    (var-set token-contract new-token)
    (ok true)
  )
)

(define-public (lock-escrow (ride-id uint) (vehicle-owner principal) (amount uint))
  (let ((caller tx-sender)
        (current-total (var-get total-escrows))
        (fee (calculate-fee amount)))
    (asserts! (< current-total (var-get max-deposits)) (err ERR-MAX-DEPOSITS-EXCEEDED))
    (try! (validate-amount amount))
    (try! (validate-principal vehicle-owner))
    (asserts! (is-none (map-get? escrows ride-id)) (err ERR-INVALID-RIDE-ID))
    (asserts! (>= amount fee) (err ERR-INSUFFICIENT-DEPOSIT))
    (try! (contract-call? (var-get token-contract) transfer amount caller (as-contract tx-sender) none))
    (map-set escrow-fees ride-id fee)
    (map-set escrows ride-id
      {
        passenger: caller,
        vehicle-owner: vehicle-owner,
        amount: (- amount fee),
        status: "locked",
        completion-hash: 0x,
        deposit-time: block-height,
        release-time: none,
        dispute-active: false,
        partial-release: u0,
        refund-amount: u0
      }
    )
    (var-set total-escrows (+ current-total u1))
    (print { event: "escrow-locked", ride-id: ride-id, amount: amount })
    (ok true)
  )
)

(define-public (release-escrow (ride-id uint) (completion-hash (buff 32)))
  (let ((escrow (unwrap! (map-get? escrows ride-id) (err ERR-RIDE-NOT-FOUND)))
        (caller contract-caller))
    (try! (validate-oracle caller))
    (try! (validate-completion-hash completion-hash))
    (asserts! (is-eq (get status escrow) "locked") (err ERR-RIDE-NOT-LOCKED))
    (asserts! (not (get dispute-active escrow)) (err ERR-DISPUTE-ACTIVE))
    (map-set escrows ride-id
      (merge escrow
        {
          status: "released",
          completion-hash: completion-hash,
          release-time: (some block-height)
        }
      )
    )
    (try! (as-contract (contract-call? (var-get token-contract) transfer (get amount escrow) tx-sender (get vehicle-owner escrow) none)))
    (print { event: "escrow-released", ride-id: ride-id })
    (ok true)
  )
)

(define-public (initiate-dispute (ride-id uint))
  (let ((escrow (unwrap! (map-get? escrows ride-id) (err ERR-RIDE-NOT-FOUND))))
    (asserts! (is-eq tx-sender (get passenger escrow)) (err ERR-NOT-AUTHORIZED))
    (asserts! (is-eq (get status escrow) "locked") (err ERR-RIDE-NOT-LOCKED))
    (map-set escrows ride-id (merge escrow { dispute-active: true, status: "disputed" }))
    (map-set escrow-disputes ride-id { resolver: (var-get admin), outcome: "pending" })
    (print { event: "dispute-initiated", ride-id: ride-id })
    (ok true)
  )
)

(define-public (resolve-dispute (ride-id uint) (outcome (string-ascii 20)) (refund-percent uint))
  (let ((escrow (unwrap! (map-get? escrows ride-id) (err ERR-RIDE-NOT-FOUND)))
        (dispute (unwrap! (map-get? escrow-disputes ride-id) (err ERR-DISPUTE-ACTIVE))))
    (asserts! (is-eq tx-sender (get resolver dispute)) (err ERR-NOT-AUTHORIZED))
    (asserts! (get dispute-active escrow) (err ERR-DISPUTE-ACTIVE))
    (try! (validate-status outcome))
    (asserts! (<= refund-percent u100) (err ERR-INVALID-REFUND))
    (let ((refund-amount (/ (* (get amount escrow) refund-percent) u100))
          (release-amount (- (get amount escrow) refund-amount)))
      (if (is-eq outcome "refund")
        (begin
          (try! (as-contract (contract-call? (var-get token-contract) transfer refund-amount tx-sender (get passenger escrow) none)))
          (try! (as-contract (contract-call? (var-get token-contract) transfer release-amount tx-sender (get vehicle-owner escrow) none)))
          (map-set escrows ride-id (merge escrow { status: "refunded", refund-amount: refund-amount, partial-release: release-amount, dispute-active: false }))
        )
        (begin
          (try! (as-contract (contract-call? (var-get token-contract) transfer (get amount escrow) tx-sender (get vehicle-owner escrow) none)))
          (map-set escrows ride-id (merge escrow { status: "released", dispute-active: false }))
        )
      )
      (map-set escrow-disputes ride-id (merge dispute { outcome: outcome }))
      (print { event: "dispute-resolved", ride-id: ride-id, outcome: outcome })
      (ok true)
    )
  )
)

(define-public (withdraw-fees (ride-id uint) (recipient principal))
  (let ((fee (unwrap! (map-get? escrow-fees ride-id) (err ERR-RIDE-NOT-FOUND))))
    (asserts! (is-eq tx-sender (var-get admin)) (err ERR-NOT-AUTHORIZED))
    (try! (validate-principal recipient))
    (try! (as-contract (contract-call? (var-get token-contract) transfer fee tx-sender recipient none)))
    (map-delete escrow-fees ride-id)
    (print { event: "fees-withdrawn", ride-id: ride-id, amount: fee })
    (ok true)
  )
)