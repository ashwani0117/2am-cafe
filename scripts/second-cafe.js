// Isolate this free, temporary server even if another café's settings are inherited.
const path = require('node:path');
process.env.NODE_ENV = 'production';
process.env.CAFE_DATA_DIR = path.resolve(__dirname, '../server/second-data');
process.env.CAFE_INIT = '1';
const { server } = require('../server');
server.listen(Number(process.env.PORT || 3100), '0.0.0.0', () => {
  console.log('Second café listening on port ' + server.address().port);
});
