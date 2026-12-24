'use strict';
const http = require('node:http');
const { listLockers, removeLocker } = require('./lockers');

http.createServer((req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  const one = pathname.match(/^\/v1\/lockers\/(\d+)$/);
  if (req.method === 'GET' && pathname === '/v1/lockers') return listLockers(req, res);
  if (req.method === 'DELETE' && one) return removeLocker(req, res, Number(one[1]));
  res.statusCode = 404;
  res.end();
}).listen(8080);
