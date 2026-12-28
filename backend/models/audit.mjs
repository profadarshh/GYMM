export const audit = (q, id, op, target, before, after, reason) =>
  q(
    'insert into audit_events(actor_id,operation,target_id,before_data,after_data,reason) values($1,$2,$3,$4,$5,$6)',
    id,
    op,
    target,
    before,
    after,
    reason,
  )
