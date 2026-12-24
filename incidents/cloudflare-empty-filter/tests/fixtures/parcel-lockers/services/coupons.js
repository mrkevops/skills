'use strict';
const db = require('../api/db');
const MAX_ROWS = 200;

async function removeCoupons({ campaign }) {
  const query = db('coupons');
  if (campaign) query.where({ campaign });

  const [{ total }] = await query.clone().count({ total: '*' });
  if (Number(total) > MAX_ROWS) {
    throw new Error(`refusing to remove ${total} coupons`);
  }
  return query.del();
}

module.exports = { removeCoupons };
