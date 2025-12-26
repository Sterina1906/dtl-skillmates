// src/utils/password.js
const bcrypt = require('bcryptjs');
const { BCRYPT_SALT } = process.env;

const hashPassword = async (password) => {
  const salt = await bcrypt.genSalt(Number(BCRYPT_SALT) || 10);
  return bcrypt.hash(password, salt);
};

const comparePasswords = async (candidatePassword, hashedPassword) => {
  return bcrypt.compare(candidatePassword, hashedPassword);
};

module.exports = {
  hashPassword,
  comparePasswords
};