import { Prisma } from '@prisma/client';

export type SelectFromSong<F extends keyof Prisma.SongSelect> =
  Prisma.SongGetPayload<{
    select: { [K in F]: true };
  }>;
