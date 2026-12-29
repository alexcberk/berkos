; Arithmetic used by worker_ports.blood, worker_wire.blood and worker_shared.blood.
; Frame access, rooting and a single active heap are premises, not conclusions.
(set-logic QF_LIA)
(define-fun word ((n Int)) Bool (and (<= 0 n) (< n 4294967296)))
(define-fun identity ((doc Int) (cell Int)) Int (+ (* doc 4294967296) cell))
(declare-const d Int)
(declare-const e Int)
(declare-const x Int)
(declare-const y Int)
(assert (and (word d) (word e) (word x) (word y)))
; A live object in another frame cannot alias this object's graph key.
(push)
(assert (= (identity d x) (identity e y)))
(assert (or (distinct d e) (distinct x y)))
(check-sat)
(pop)

; At first export, a shared block is charged its current length.
; Each legal increase in any realm adds its delta once, before resizing.
(define-fun limit () Int 67108864)
(declare-const used Int)
(declare-const block Int)
(declare-const growth Int)
(assert (and (<= 0 block used limit) (<= 0 growth) (<= growth (- limit used))))
(push)
(assert (or (> (+ used growth) limit)
            (distinct (- (+ used growth) (+ block growth)) (- used block))))
(check-sat)
(pop)

; The current owner has accounted for local growth when it leaves.
; On reentry, only a peer's extra bytes are charged, exactly once.
(declare-const charged Int)
(assert (<= 0 charged block))
(define-fun updated ((start Int) (here Int) (incoming Int)) Int
  (let ((local (ite (> here start) here start)))
    (ite (> incoming local) incoming local)))
(define-fun after-leave () Int (updated charged block 0))
(define-fun after-enter () Int (updated after-leave 0 (+ block growth)))
(push)
(assert (or (distinct block after-leave)
            (distinct (- after-enter after-leave) growth)
            (distinct after-enter (updated after-enter 0 (+ block growth)))))
(check-sat)
(pop)
; Same cell index in different documents and an increase up to the limit.
(assert (and (distinct d e) (= x y) (> block charged) (> growth 0)
             (= (+ used growth) limit)))
(check-sat)
