import { NextFunction, Request, Response } from 'express';
import SongService from '@src/services/songs/index.js';
import redis from '@src/redis.js';
import getSecondsUntilTime from '@src/utils/getSecondsUntilTime.js';

class SongsController {
  async recommendedSongs(req: Request, res: Response, _next: NextFunction) {
    try {
      const userId = +req.query['user_id'];
      const cacheKey = userId
        ? `recommended_songs:user:${userId}`
        : 'recommended_songs:anonymous';

      const cachedData = await redis.get(cacheKey);
      if (cachedData) {
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('X-Cache', 'HIT');
        return res.send(cachedData);
      }

      const data = await SongService.getRecommendedSongs(userId);

      if (data.length) {
        const refreshTime = process.env.RECOMMENDATIONS_REFRESH_TIME || '00:00';
        const ttl = getSecondsUntilTime(refreshTime);
        await redis.setex(cacheKey, ttl, JSON.stringify(data));
      }

      res.setHeader('X-Cache', 'MISS');
      res.json(data);
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      res.status(500).json({
        success: false,
        error: 'Failed to load recommendations',
        message: errorMessage,
      });
    }
  }
}

export default new SongsController();
