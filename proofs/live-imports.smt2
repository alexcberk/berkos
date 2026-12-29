; loader_modules.blood, after the URL parser has serialized a module address.
; The import table is fixed for the duration of the walk. Empty targets block.
(set-logic ALL)
(declare-fun present (String) Bool)
(declare-fun entry (String) String)
(declare-fun prefix-result (String) String)
(define-fun resolve-key ((key String)) String
  (ite (present key) (entry key) (prefix-result key)))
(define-fun lookup ((raw String) (address Bool) (canonical String)) String
  (resolve-key (ite address canonical raw)))
(declare-const relative String)
(declare-const url String)
(declare-const referrer String)
(assert (and (distinct relative url) (distinct url "") (distinct relative "")))

; Two references to the same canonical URL must agree on the module identity.
(push)
(assert (distinct (lookup relative true url) (lookup url true url)))
(check-sat)
(pop)

; An explicit block, including one against an absolute spelling, wins over
; fallback resolution and any package prefix. Bare names stay independent.
(push)
(assert (and (present url) (= (entry url) "") (present relative) (distinct (entry relative) "")))
(assert (or (distinct (lookup relative true url) "")
            (distinct (lookup relative false referrer) (entry relative))))
(check-sat)
(pop)

; Prefix search invariant. Zero stands for no eligible match. Assume that
; best is an upper bound for the processed candidates and is itself a
; candidate or zero. Considering one more must preserve both properties.
(declare-const best Int)
(declare-const visited Int)
(declare-const candidate Int)
(declare-const eligible Bool)
(assert (and (<= 0 visited best) (<= 1 candidate)))
(define-fun next () Int (ite (and eligible (> candidate best)) candidate best))
(push)
(assert (or (> visited next) (and eligible (> candidate next))
            (not (or (= next best) (and eligible (= next candidate))))))
(check-sat)
(pop)

; A concrete witness for the old order. A raw lookup fetched a second URL
; although an exact import-map entry pointed at the already evaluated blob.
(assert (= relative "./shared.js"))
(assert (= url "https://example.com/lib/shared.js"))
(assert (not (present relative)))
(assert (= (prefix-result relative) url))
(assert (present url))
(assert (= (entry url) "blob:https://example.com/module"))
(assert (distinct (resolve-key relative) (lookup relative true url)))
(check-sat)
