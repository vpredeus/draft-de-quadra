import { roomHandler } from '../server/rooms.mjs';
import { redisStore } from '../server/store.mjs';

const {
  KV_REST_API_URL, KV_REST_API_TOKEN,
  UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN,
} = process.env;
const credentials = [
  [KV_REST_API_URL, KV_REST_API_TOKEN],
  [UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN],
].find(([url, token]) => url && token);
const handle = roomHandler(credentials ? redisStore(...credentials) : null);

export default { fetch: handle };
