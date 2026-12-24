'use strict';
const { Pool } = require('pg');
const pool = new Pool();

async function removeLabels(prefix = '') {
  const { rowCount } = await pool.query(
    "DELETE FROM shipping_labels WHERE code LIKE $1 || '%'",
    [prefix],
  );
  return rowCount;
}

module.exports = { removeLabels };
