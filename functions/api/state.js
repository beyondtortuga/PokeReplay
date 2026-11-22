// GET /api/state → todo el estado del usuario
import { readState } from '../_lib/state.js';
export const onRequestGet = async ({ env, data }) => data.json(await readState(env.DB, data.email));
