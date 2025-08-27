import { NextFunction, Request, Response } from 'express';
import SongService from '@src/services/songs/index.js';

class SongsController {
  async recommendedSongs(req: Request, res: Response, _next: NextFunction) {
    try {
      const userId = +req.query['user_id'];
      const songs = await SongService.getRecommendedSongs(userId);
      res.json(songs);
    } catch (error) {
      res.status(500).json({
        success: false,
        error: 'Failed to load recommendations',
        message: 'Please try again later',
      });
    }
  }
}

export default new SongsController();
