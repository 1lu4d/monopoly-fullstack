import { z } from 'zod';

export const credentials = z.object({
  body: z.object({ username: z.string().min(3).max(20), password: z.string().min(8).max(72) }),
});
export const guest = z.object({ body: z.object({ nickname: z.string().min(2).max(20) }) });
