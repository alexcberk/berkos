; The live JS heap uses (length << 32) | index as an unsigned priority.
; Indices are even, and runs end at or before the end of the word heap.
(set-logic QF_LIA)
(declare-const base Int)
(declare-const span Int)
(declare-const next-base Int)
(declare-const next-span Int)
(declare-const need Int)
(define-fun fits-index ((at Int) (n Int)) Bool
  (and (<= 2 at) (<= 66 n) (<= (+ at n) 4294967295)
       (= (mod at 2) 0) (= (mod n 2) 0)))
(define-fun key ((at Int) (n Int)) Int (+ (* n 4294967296) at))
(assert (fits-index base span))
(assert (fits-index next-base next-span))
(assert (and (<= 2 need 4294967294) (= (mod need 2) 0)))
; Assume BinaryHeap.peek_cloned returned a maximum. If any candidate
; fits, its packed key cannot be below that of an insufficient run.
(assert (>= (key base span) (key next-base next-span)))
(push)
(assert (and (>= next-span need) (< span need)))
(check-sat)
(pop)
; Either consume the exact large allocation or lend one region to the bump
; allocator. The tail is returned immediately to a free list or the heap.
(assert (<= need span))
(define-fun take () Int (ite (>= need 1024) need (ite (< span 32768) span 32768)))
(define-fun bump () Int (+ base need))
(define-fun tail () Int (+ base take))
(define-fun end () Int (+ base span))
(push)
(assert (not (and (<= base bump tail end 4294967295)
                  (= (mod tail 2) 0) (= (mod bump 2) 0)
                  (= (+ need (- tail bump) (- end tail)) span)
                  (or (= end tail) (>= (- end tail) 2))
                  (or (< need 1024) (= bump tail))
                  (< (key base span) 18446744073709551616))))
(check-sat)
(pop)
; A small allocation, leftover bump space and a reusable tail can coexist.
(push)
(assert (and (= need 320) (= base 2) (= span 65536) (< bump tail) (< tail end)))
(check-sat)
(pop)
