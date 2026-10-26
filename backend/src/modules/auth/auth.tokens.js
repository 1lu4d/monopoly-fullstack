import jwt from 'jsonwebtoken';
import { config } from '../../config/index.js';

export const signToken = (user) =>
  jwt.sign({ sub: user.id, name: user.name, guest: !!user.guest }, config.jwtSecret, {
    expiresIn: user.guest ? '1d' : '7d',
  });
export const verifyToken = (token) => jwt.verify(token, config.jwtSecret);
