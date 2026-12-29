; A guest frame under object-fit: contain. The scaled dimensions are
; from the last displayed image. The CSS box may have changed since.
(set-logic QF_NRA)
(declare-const raw-w Real)
(declare-const raw-h Real)
(declare-const box-w Real)
(declare-const box-h Real)
(declare-const scale Real)
(define-fun bound ((v Real) (lo Real) (hi Real)) Real
  (ite (< v lo) lo (ite (> v hi) hi v)))
; raw-w and raw-h model the dimensions after scaling and rounding down,
; before applying minimums. The aspect-preserving scale caps pixel area.
(assert (and (> raw-w 0) (> raw-h 0) (<= (* raw-w raw-h) 403200)))
(define-fun w () Real (bound raw-w 300 1152))
(define-fun h () Real (bound raw-h 180 960))
(assert (and (> box-w 0) (> box-h 0)))
; Use cross products to select the smaller ratio.
(assert (= (ite (<= (* box-w h) (* box-h w))
                (- (* scale w) box-w) (- (* scale h) box-h)) 0))
(define-fun pad ((box Real) (extent Real)) Real (/ (- box (* scale extent)) 2))
(push)
(assert (not (and (> scale 0) (<= (* w h) 403200)
  (>= (pad box-w w) 0) (>= (pad box-h h) 0)
  (or (= (pad box-w w) 0) (= (pad box-h h) 0)))))
(check-sat)
(pop)

; Project an intended coordinate on either axis. The client position
; can differ from the projection by less than half a scaled pixel.
(declare-const horizontal Bool)
(declare-const origin Real)
(declare-const point Real)
(declare-const noise Real)
(define-fun extent () Real (ite horizontal w h))
(define-fun box () Real (ite horizontal box-w box-h))
(assert (and (<= 0 point) (< point extent)))
(assert (and (> (* 2 noise) (- scale)) (< (* 2 noise) scale)))
(define-fun client () Real (+ origin (pad box extent) (* scale point) noise))
; Multiply the inverse projection by scale to avoid division. The result
; must be strictly inside the nearest-pixel interval about point.
(define-fun inverse-scaled () Real
  (+ (- client origin (/ box 2)) (* scale (/ extent 2))))
(assert (not (and (> inverse-scaled (* scale (- point 0.5)))
                  (< inverse-scaled (* scale (+ point 0.5))))))
(check-sat)

(reset)
; Live session between first frame and shutdown. The worker captures
; an ordered prefix, possibly coalescing several requests into a frame.
(set-logic QF_LIA)
(declare-const sent Int)
(declare-const ack Int)
(declare-const drawn Int)
(declare-const layout Int)
(declare-const timer Bool)
(define-fun sound ((s Int) (a Int) (d Int) (l Int) (t Bool)) Bool
  (and (<= 0 a s) (<= (- 1) d a) (<= 0 l s) (= t (< a s))))
; Initial frame received, decode pending.
(push)
(assert (not (sound 0 0 (- 1) 0 false)))
(check-sat)
(pop)
(assert (sound sent ack drawn layout timer))
(declare-const applied Int)
(assert (<= ack applied sent))
; An unconditional timer clear admits a stale-frame counterexample.
(push)
(assert (< ack applied sent))
(assert (not (sound sent applied drawn layout false)))
(check-sat)
(pop)
; One input, resize, response or decode. Displaying an older image may
; lag reception, but the decoded request number cannot go backwards.
(declare-const decode Int)
(assert (<= drawn decode ack))
(assert (not (and
  (sound (+ sent 1) ack drawn layout true)
  (sound (+ sent 1) ack drawn (+ sent 1) true)
  (sound sent applied drawn layout (and timer (distinct applied sent)))
  (sound sent ack decode layout timer)
  (< drawn (+ sent 1))
  (=> (>= drawn layout) (>= ack layout)))))
(check-sat)
