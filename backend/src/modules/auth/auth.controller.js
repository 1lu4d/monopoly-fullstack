import * as service from './auth.service.js';

// Controllers only translate HTTP <-> service calls. No business logic here.
export const register = async (req, res) => res.status(201).json(await service.register(req.validated.body));
export const login = async (req, res) => res.json(await service.login(req.validated.body));
export const guest = async (req, res) => res.json(service.guestLogin(req.validated.body));
