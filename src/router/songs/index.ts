import { Router } from 'express';
import SongsController from '@src/controllers/songs/index.js';

const router = Router();

router.get('/', SongsController.recommendedSongs);

export default router;
