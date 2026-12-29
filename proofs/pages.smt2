; Split the exact sum into the touched slot and the unchanged remainder.
; Use a wider ghost sum so conservation cannot hold merely modulo 2^32.
(set-logic QF_BV)
(define-sort W () (_ BitVec 32))
(define-fun wide ((v W)) (_ BitVec 64) ((_ zero_extend 32) v))
(define-fun cap () W (_ bv256 32))
(define-fun quota () W (_ bv1024 32))
(declare-const others W)
(define-fun valid ((total W) (charge W)) Bool
 (and (bvule total quota) (bvule charge cap)
      (= (wide total) (bvadd (wide others) (wide charge)))))
(declare-const total W)
(declare-const old W)
(declare-const request W)
(declare-const exiting Bool)
(assert (valid total old))
(define-fun base () W (bvsub total old))
(define-fun charge () W (ite exiting #x00000000 request))
(define-fun candidate () W (bvadd base charge))
(define-fun accept () Bool
 (or exiting (and (bvugt request #x00000000) (bvule request cap)
                  (bvule candidate quota))))
; Spawn is the old=0 case. Rejection leaves both counters unchanged.
(define-fun result () W (ite accept candidate total))
(define-fun reserved () W (ite accept charge old))
(assert (not (and (bvuge total old) (= base others)
                  (valid result reserved)
                  (=> exiting (and (= result others) (= reserved #x00000000)))
                  (= accept (or exiting
                      (and (bvugt request #x00000000) (bvule request cap)
                           (bvule (bvadd (wide others) (wide request)) (wide quota))))))))
(check-sat)
