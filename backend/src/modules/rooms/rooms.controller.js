import * as service from './rooms.service.js';

export const create = async (req, res) => res.status(201).json(await service.createRoom(req.user));
export const get = async (req, res) => res.json(await service.getRoom(req.params.id));
