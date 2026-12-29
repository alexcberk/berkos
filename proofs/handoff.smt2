; Workbook timeline. Tags use bits 0/1 for North and South links and bit
; 2 for which one has control. One transition per illustration sample.
(set-logic QF_BV)
(define-sort W () (_ BitVec 32))
(define-fun north () W (_ bv1 32))
(define-fun both-north () W (_ bv3 32))
(define-fun both-south () W (_ bv7 32))
(define-fun south () W (_ bv6 32))
(declare-const delay W)
(declare-const tick W)
(declare-const prior W)
(define-fun start () W (ite (= delay (_ bv0 32)) (_ bv47 32) (_ bv65 32)))
(define-fun next () W (ite (bvult tick (_ bv100 32)) (bvadd tick (_ bv1 32)) tick))
(define-fun state () W
 (ite (and (= prior north) (bvuge next start)) both-north
 (ite (and (= prior both-north) (bvuge next (bvadd start (_ bv6 32)))) both-south
 (ite (and (= prior both-south) (bvuge next (bvadd start (_ bv12 32)))) south prior))))
(define-fun links ((s W)) W (bvand s (_ bv3 32)))
(define-fun controlling ((s W)) W
 (ite (= (bvand s (_ bv4 32)) (_ bv0 32)) north (_ bv2 32)))
(define-fun invariant ((t W) (s W)) Bool
 (and (bvule t (_ bv100 32))
      (= s (ite (bvult t start) north
           (ite (bvult (bvsub t start) (_ bv6 32)) both-north
           (ite (bvult (bvsub t start) (_ bv12 32)) both-south south))))
      (= (bvand (links s) (controlling s)) (controlling s))))
; Reset.
(push)
(assert (not (invariant (_ bv0 32) north)))
(check-sat)
(pop)
; Progress, terminal stutter and connectivity.
(assert (invariant tick prior))
(push)
(assert (not (and (invariant next state) (bvuge next tick)
 (=> (= next tick) (and (= tick (_ bv100 32)) (= prior south) (= state south)))) ))
(check-sat)
(pop)
; A switch requires overlap before and after the switch. A released link
; cannot be the controlling one in the preceding sample.
(assert (not (and
 (=> (distinct (controlling prior) (controlling state))
     (and (= (links prior) (_ bv3 32)) (= (links state) (_ bv3 32))))
 (= (bvand (controlling prior) (links state)) (controlling prior)))))
(check-sat)
