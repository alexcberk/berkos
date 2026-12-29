// Reference relations for the pinned kernel. Addresses here are byte
// offsets. The symbolic WAT execution supplies the observed result.
const word = value=>'(_ bv'+value+' 32)'
function changed(stores,otherwise='(select arena probe)') {
  return stores.reduceRight((prior,[address,value])=>
    '(ite (= probe '+address+') '+value+' '+prior+')',otherwise)
}

export function checkEffects(execution) {
  const dispatchWord = changed([
    [word(12),'(bvurem (bvadd i (_ bv1 32)) (_ bv32 32))'],
    [word(20),'(tick (select arena (_ bv20 32)))'],
    ['(cell i (_ bv7 32))','(tick (field i (_ bv7 32)))']
  ])
  // Read arbitrary words of any slot, including its 16 handle cells.
  console.log(`
(define-fun cell ((p W) (i W)) W (bvadd (slot p) (bvmul i (_ bv4 32))))
(define-fun field ((p W) (i W)) W (select arena (cell p i)))
(define-fun live ((p W)) Bool
  (and (bvuge p (_ bv1 32)) (bvule p #x7fffffff) (= (field p (_ bv0 32)) p)))
(define-fun first ((p W)) W (field p (_ bv4 32)))
(define-fun length ((p W)) W (field p (_ bv5 32)))
(define-fun queue ((p W)) Bool
  (and (bvult (first p) (_ bv16 32)) (bvule (length p) (_ bv16 32))))
(define-fun item ((p W) (n W)) W
  (cell p (bvadd (_ bv8 32) (bvurem (bvadd (first p) n) (_ bv16 32)))))
(define-fun charge ((p W)) W (field p (_ bv6 32)))
(define-fun ready ((p W)) Bool
  (and (= (field p (_ bv3 32)) (_ bv1 32)) (distinct (length p) (_ bv0 32))))
(define-fun i () W (bvurem (bvadd cursor step) (_ bv32 32)))
(define-fun tick ((n W)) W (ite (= n #xffffffff) n (bvadd n (_ bv1 32))))
(define-fun eligible () Bool (and (distinct (field i (_ bv0 32)) (_ bv0 32)) (ready i)))
(define-fun bill () R
  (bvadd (bvsub ((_ zero_extend 32) total) ((_ zero_extend 32) (charge pid)))
         ((_ zero_extend 32) a)))`)
  function verify(op,guard,value,after,assumptions='true',more='false') {
    // Each witness must be compatible with the assumptions. Reject any
    // disagreement, including an unexpected write on a rejected request.
    console.log(`(echo "opcode ${op}")
(push)
(assert (= opcode ${word(op)}))
(assert ${assumptions})
(assert (= expected-more ${more}))
(assert (= expected-return (ite ${guard} ${value} (_ bv0 32))))
(assert (= expected-at (ite ${guard} ${after} (select arena probe))))
(push)
(assert ${guard})
(check-sat)
(pop)
(assert (distinct ${execution} (_ bv0 64)))
(check-sat)
(pop)`)
  }
  verify(0,'(= (select arena (_ bv0 32)) (_ bv0 32))','#x424b0001',changed([
    [word(0),'#x424b0001'],[word(4),word(32)],[word(8),word(1)],
    [word(160),word(1)],[word(164),word(1)],[word(168),word(255)],[word(172),word(1)]
  ],word(0)))

  verify(2,'(and current (or root (= pid a)) (bvugt a (_ bv1 32)) (live a))',word(1),
    changed([[word(16),'(bvsub total (charge a))'],[word(8),'(bvsub count (_ bv1 32))']],
      '(ite (and (bvuge probe (slot a)) (bvult probe (cell a (_ bv24 32)))) (_ bv0 32) (select arena probe))'),
    '(=> (and (live a) (bvugt a (_ bv1 32))) (and (bvule (charge a) total) (bvuge count (_ bv2 32))))')

  verify(3,`(and current root (bvugt a (_ bv1 32)) (live a)
    (or (= b (_ bv1 32)) (= b (_ bv2 32))))`,'b',changed([['(cell a (_ bv3 32))','b']]))

  verify(5,`(and current (= (bvand grants (_ bv1 32)) (_ bv1 32))
    (live a) (distinct b (_ bv0 32)) (bvult (length a) (_ bv16 32)))`,word(1),changed([
    ['(item a (length a))','b'],['(cell a (_ bv5 32))','(bvadd (length a) (_ bv1 32))']
  ]),'(=> (live a) (queue a))')

  verify(6,'(and current root eligible)','(field i (_ bv0 32))',dispatchWord,
    '(bvult cursor (_ bv32 32))','(and current root (not eligible) (bvult step (_ bv31 32)))')

  verify(7,'(and current (ready pid))','(select arena (item pid (_ bv0 32)))',changed([
    ['(item pid (_ bv0 32))',word(0)],
    ['(cell pid (_ bv4 32))','(bvurem (bvadd (first pid) (_ bv1 32)) (_ bv16 32))'],
    ['(cell pid (_ bv5 32))','(bvsub (length pid) (_ bv1 32))']
  ]),'(=> current (queue pid))')

  verify(8,`(and current (not root) (bvuge a (_ bv1 32)) (bvule a (_ bv256 32))
    (bvule bill (_ bv1024 64)))`,'a',changed([
    [word(16),'((_ extract 31 0) bill)'],['(cell pid (_ bv6 32))','a']
  ]),'(=> current (bvule (charge pid) total))')

  verify(9,'(and current (or root (= pid a)) (bvult b (_ bv8 32)) (live a))',
    '(field a b)','(select arena probe)')
}
