; Bounds for the live worker. Sizes exclude JS object and transport overhead.
(set-logic QF_LIA)
; session.mjs limits the area and counts text after UTF-8 encoding.
(declare-const pixels Int)
(declare-const url Int)
(declare-const title Int)
(assert (and (<= 54000 pixels 403200) (<= 0 url 8192) (<= 0 title 768)))
(push)
(assert (> (+ (* 4 pixels) url title) (* 25 65536)))
(check-sat)
(pop)

; engine.mjs respond: an optional second packet is admitted with the
; header. Prove neither enqueue hits its own capacity check in that case.
(declare-const queued Int)
(declare-const count Int)
(declare-const header Int)
(declare-const data Int)
(define-fun fits ((n Int) (b Int) (add Int)) Bool
  (and (< n 2048) (<= (+ b add) 33554432)))
(assert (and (<= 0 count 2048) (<= 0 queued 33554432)
  (<= 16 header 1048592) (<= 17 data 16777232)))
(push)
(assert (and (< count 2047) (<= (+ queued header data) 33554432)))
(assert (not (and (fits count queued header)
                  (fits (+ count 1) (+ queued header) data))))
(check-sat)
(pop)

; streams.mjs copy loop for a nonempty receiver and a remaining source
; chunk. Copying makes progress without reading or writing past either end.
(declare-const offset Int)
(declare-const length Int)
(declare-const unread Int)
(declare-const written Int)
(declare-const capacity Int)
(assert (and (<= 0 offset) (< offset length) (<= (- length offset) unread 4194304)
             (<= 0 written) (< written capacity)))
(define-fun take () Int
  (ite (< (- capacity written) (- length offset)) (- capacity written) (- length offset)))
(push)
(assert (not (and (> take 0) (<= take unread) (<= (+ offset take) length)
                  (<= (+ written take) capacity)
                  (or (= (+ offset take) length) (= (+ written take) capacity)))))
(check-sat)
(pop)

; relay.mjs accountQueue. One item contributes to all three counters.
; Rejection leaves all counters unchanged. A release must always fit.
(declare-const item Int)
(declare-const session Int)
(declare-const visitor Int)
(declare-const total Int)
(declare-const proposal Int)
(define-fun bounded ((i Int) (s Int) (v Int) (g Int)) Bool
  (and (<= 0 i s v g) (<= s 8388608) (<= v 16777216) (<= g 67108864)))
(assert (and (bounded item session visitor total) (>= proposal 0)))
(define-fun delta () Int (- proposal item))
(define-fun accept () Bool
  (or (<= delta 0)
    (and (<= (+ session delta) 8388608) (<= (+ visitor delta) 16777216)
         (<= (+ total delta) 67108864))))
(push)
(assert accept)
(assert (not (bounded proposal (+ session delta) (+ visitor delta) (+ total delta))))
(check-sat)
(pop)
(push)
(assert (and (= proposal 0) (not accept)))
(check-sat)
(pop)

; Before any packets have been queued, all four sets of constraints
; admit a full-size 840 by 480 frame and a real two-packet enqueue.
(push)
(assert (and (= pixels 403200) (= title 768) (= url 8192)
             (= count 0) (= queued 0) (fits count queued header)
             (fits (+ 1 count) (+ queued header) data) accept))
(check-sat)
(pop)
