const nodeCrypto = require('crypto');
module.exports = {
  getRandomBytes: (n) => new Uint8Array(nodeCrypto.randomBytes(n)),
};
