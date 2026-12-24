'use strict';
const db = require('./db');

async function listLockers(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const retired = url.searchParams.get('retired');
  const city = url.searchParams.get('city');

  const query = db('lockers').select('id', 'city', 'retired_at');
  if (retired) query.whereNotNull('retired_at');
  if (city) query.where({ city });

  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify(await query));
}

async function removeLocker(req, res, id) {
  await db('lockers').where({ id }).del();
  res.statusCode = 204;
  res.end();
}

module.exports = { listLockers, removeLocker };
