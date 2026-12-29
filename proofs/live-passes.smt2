; WebGPU interface mixins used by gpu-api.mjs. Each modeled method has
; one slot per interface. A page can instrument methods in any order.
(set-logic QF_AUFLIA)
(declare-const methods (Array Int Int))
(declare-const wrapped Int)
(declare-const other Int)
(declare-const wrapper Int)
(declare-const member Int)
(declare-const observed Int)
(define-fun slot ((iface Int) (m Int)) Int (+ (* 16 iface) m))
(assert (and (<= 0 wrapped 2) (<= 0 other 2)
             (<= 0 member 15) (<= 0 observed 15)))
(define-fun changed () (Array Int Int)
  (store methods (slot wrapped member) wrapper))
; Render pass, render bundle and compute pass have independent own slots.
; A change to one public operation cannot change another operation.
(push)
(assert (or (distinct wrapped other) (distinct member observed)))
(assert (distinct (select changed (slot other observed))
                  (select methods (slot other observed))))
(check-sat)
(pop)

; Bind group offsets: start and length are nonnegative integral arguments
; over an ordinary sequence of count entries, with no getters or mutation.
(declare-const count Int)
(declare-const start Int)
(declare-const len Int)
(declare-const i Int)
(assert (<= 0 start count 4294967295))
(define-fun take ((size Int)) Bool (and (>= size 0) (<= (+ start size) count)))
(push)
(assert (take len))
(assert (<= 0 i))
(assert (< i len))
(assert (or (< (+ start i) 0) (>= (+ start i) count)
            (>= (+ start i) (+ start len))))
(check-sat)
(pop)
; Omitting length must include exactly the suffix, including the empty one.
(push)
(define-fun n () Int (- count start))
(assert (or (not (take n))
            (distinct (and (<= 0 i) (< i n))
                      (and (<= start (+ start i)) (< (+ start i) count)))))
(check-sat)
(pop)

; Prior layout: bundle 1 inherited render pass 0. A wrapper installed on
; pass 0 changed the inherited call but leaves bundle 1's own method alone.
(assert (and (= wrapped 0) (= other 1) (= member observed)))
(assert (distinct wrapper (select methods (slot 0 member))))
(assert (distinct (select changed (slot 0 member)) (select methods (slot 0 member))))
(assert (= (select changed (slot 1 member)) (select methods (slot 1 member))))
(check-sat)
