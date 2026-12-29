; Model the ticket branch of productionPolicy in tools/transport/relay.mjs.
; An ID is fresh at issue. Zero expiry denotes absence. Time is monotone
; in milliseconds. Requests are serialized by the server's event loop.
(set-logic QF_ALIA)
(define-sort Tickets () (Array Int Int))
(declare-const pending Tickets)
(declare-const issuer (Array Int Int))
(declare-const id Int)
(declare-const other Int)
(declare-const origin Int)
(declare-const laterOrigin Int)
(declare-const now Int)
(declare-const later Int)
(assert (<= 0 now later))
(define-fun belongs ((ticket Int) (site Int)) Bool
  (= (select issuer ticket) site))
(define-fun accepts ((tickets Tickets) (ticket Int) (site Int) (time Int)) Bool
  (and (belongs ticket site) (> (select tickets ticket) time)))
(define-fun consume ((tickets Tickets) (ticket Int) (site Int)) Tickets
  (ite (belongs ticket site) (store tickets ticket 0) tickets))
(define-fun after () Tickets (consume pending id origin))

; A successful redemption cannot be repeated, even after an intervening request.
(push)
(assert (accepts pending id origin now))
(assert (accepts (consume after other laterOrigin) id laterOrigin later))
(check-sat)
(pop)

; A request from a different origin cannot consume or use a pending ticket.
(push)
(assert (not (belongs id origin)))
(assert (or (accepts pending id origin now) (distinct pending after)))
(check-sat)
(pop)

; Two live games can negotiate in either order without invalidating one another.
(push)
(assert (distinct id other))
(assert (distinct (accepts pending other laterOrigin later)
                  (accepts after other laterOrigin later)))
(check-sat)
(pop)

; The new ticket expires at the cutoff, including the boundary itself.
(define-fun issued () Tickets (store pending id (+ now 15000)))
(push)
(assert (>= later (+ now 15000)))
(assert (accepts issued id origin later))
(check-sat)
(pop)

; A fresh, matching ticket must be usable before expiry.
(push)
(assert (belongs id origin))
(assert (< later (+ now 15000)))
(assert (not (accepts issued id origin later)))
(check-sat)
(pop)
