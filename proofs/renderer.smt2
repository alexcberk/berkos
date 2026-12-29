; Bounds and queue invariants of one mounted page. Integers model the
; dimensions and identity of each distinct observed target, in FIFO order.
(set-logic QF_NIA)
(declare-const width Int)
(declare-const height Int)
(declare-const bytes Int)
(declare-const address Int)
(declare-const title Int)
(assert (and (<= 300 width 1152) (<= 180 height 960) (<= (* width height) 403200)
             (<= 0 bytes 16384) (<= 0 address 8192) (<= 0 title 512)))
(push)
(assert (> (+ (* width height 4) bytes address title) (* 25 65536)))
(check-sat)
(pop)

; Each down reserves a future up/cancel. Reserve a final slot for resize.
(declare-const length Int)
(declare-const held Int)
(declare-const tail-resize Bool)
(declare-const resize Bool)
(declare-const merge-input Bool)
(declare-const change Int)
(define-fun valid ((n Int) (h Int) (tail Bool)) Bool
  (and (<= 0 n 64) (<= 0 h 22) (=> tail (> n 0))
       (or (<= (+ n h) 63) (and (= n 64) (= h 0) tail))))
(assert (and (valid length held tail-resize)
             (<= -1 change 1) (<= 0 (+ held change) 22)
             (=> resize (and (= held 0) (= change 0)))
             (=> merge-input (and (> length 0) (not tail-resize) (not resize) (= change 0)))))
; Input maps have already been updated at admission. An unsuccessful down
; rolls its map entry back. Resize is only submitted after releaseAll.
(define-fun accepted () Bool (or resize (< (+ length held change) 63) merge-input))
(define-fun pushed () Bool (and accepted (not merge-input) (not (and tail-resize resize))))
(define-fun count-after () Int (+ length (ite pushed 1 0)))
(define-fun held-after () Int (+ held (ite accepted change 0)))
(define-fun tail-after () Bool (ite accepted resize tail-resize))
(push)
(assert (or (not (valid count-after held-after tail-after))
            (and (= change -1) (not accepted))
            (and (> length 0) (not (valid (- length 1) held (and (> length 1) tail-resize))))
            (and resize (not accepted)) (and resize (not tail-after))))
(check-sat)
(pop)

(reset)
; After the first frame, replace each observed viewport object by its fresh
; sequence number. Only resizes advance the four frontiers. Consecutive
; resizes can be coalesced and a timer can skip intermediate observations.
(set-logic QF_UFLIA)
(declare-const drawn Int)
(declare-const dispatched Int)
(declare-const submitted Int)
(declare-const desired Int)
(declare-const next Int)
(define-fun ordered ((a Int) (b Int) (c Int) (d Int)) Bool (<= 0 a b c d))
(define-fun can-point ((a Int) (d Int)) Bool (= a d))
(assert (ordered drawn dispatched submitted desired))
(push)
; Initialization, observing a size, timer firing, shipping an ordered
; resize when idle, then displaying the in-flight resize. The single
; sender finishes one frame before it can dispatch the next event.
(assert (not (and
  (ordered 0 0 0 0)
  (ordered drawn dispatched submitted (+ desired 1))
  (ordered drawn dispatched desired desired)
  (=> (and (= drawn dispatched) (< dispatched next) (<= next submitted))
      (ordered drawn next submitted desired))
  (ordered dispatched dispatched submitted desired))))
(check-sat)
(pop)

; No pending timer, queued resize or outstanding resize frame when clicks
; are enabled. A plain input frame retains drawn. Completion of a resize
; can only enable pointing if it is the current observation.
(push)
(assert (not (and
  (= (can-point drawn desired)
     (and (= drawn dispatched) (= dispatched submitted) (= submitted desired)))
  (not (can-point drawn (+ desired 1)))
  (=> (< dispatched desired) (not (can-point dispatched desired)))
  (=> (= dispatched desired) (can-point dispatched desired)))))
(check-sat)
(pop)

; Reachable A -> B -> A witness. B is in flight, the timer for A has
; not fired yet. A gate using dimensions would incorrectly accept input.
(declare-fun w (Int) Int)
(declare-fun h (Int) Int)
(define-fun same-size ((a Int) (b Int)) Bool
  (and (= (w a) (w b)) (= (h a) (h b))))
(assert (and (= drawn 0) (= dispatched 1) (= submitted 1) (= desired 2)
             (<= 300 (w 0) 720) (<= 180 (h 0) 560)
             (<= 300 (w 1) 720) (<= 180 (h 1) 560)
             (not (same-size 0 1)) (same-size drawn desired)
             (not (can-point drawn desired))))
(check-sat)

(reset)
; A complete HTTP reply carries at most the allowed body plus its own
; status/header allowance. A short receive buffer rejects the whole reply.
(set-logic QF_NIA)
(define-fun max-body () Int (* 12 1024 1024))
(define-fun max-head () Int 65536)
(define-fun reply () Int (+ 12582912 65536))
(declare-const head Int)
(declare-const body Int)
(declare-const capacity Int)
(define-fun size () Int (+ head body))
(define-fun fits () Bool (<= size capacity))
(define-fun copied () Int (ite fits size 0))
(define-fun code () Int (ite fits 200 413))
(assert (and (<= 0 head max-head) (<= 0 body max-body) (<= 0 capacity)))
(push)
(assert (or (> size reply) (> copied capacity)
            (and (= capacity reply) (not (= code 200)))
            (and (not fits) (or (> copied 0) (not (= code 413))))))
(check-sat)
(pop)

; Buffered reply bytes plus reservations for dispatched, undelivered
; responses. Each new dispatch observes the low water mark and a free slot.
(define-fun threshold () Int (* 8 1024 1024))
(define-fun budget () Int (+ threshold (* 4 reply)))
(define-fun bounded ((b Int) (n Int)) Bool
  (and (<= 0 b) (<= 0 n 4) (< (+ b (* n reply)) budget)))
(declare-const buffered Int)
(declare-const pending Int)
(assert (bounded buffered pending))
(assert (not (and
  (bounded 0 0)
  (=> (and (< buffered threshold) (< pending 4))
      (bounded buffered (+ pending 1)))
  (=> (> pending 0) (bounded (+ buffered size) (- pending 1)))
  (=> (<= size buffered) (bounded (- buffered size) pending)))))
(check-sat)

(reset)
; Per-client admission in minutes. Charge one request or a body chunk.
; The clock advances only when reserve runs. For a chunk dt can be zero.
(set-logic QF_LRA)
(declare-const request Bool)
(declare-const t Real)
(declare-const dt Real)
(declare-const debt Real)
(declare-const used Real)
(declare-const cost Real)
(define-fun capacity () Real (ite request 360.0 50331648.0))
(define-fun credit ((time Real)) Real
  (ite request (* 180.0 time) (* 50331648.0 time)))
(define-fun remaining () Real (ite (> debt (credit dt)) (- debt (credit dt)) 0.0))
(define-fun next () Real (+ remaining cost))
(assert (and (<= 0 t) (<= 0 dt) (<= 0 debt) (<= 0 used (+ (credit t) debt))))
(assert (ite request (= cost 1) (<= 0 cost)))
(assert (<= next capacity))
; Inductive bound on delivered units. A refusal can only decrease the
; delivered amount. Two idle minutes suffice to clear a full allowance.
(assert (not (and
  (<= (+ used cost) (+ (credit (+ t dt)) next))
  (<= (+ used cost) (+ (credit (+ t dt)) capacity))
  (=> (and (<= debt capacity) (>= dt 2)) (= remaining 0)))))
(check-sat)
