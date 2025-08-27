import { Router } from 'express';
import external from '@src/router/external-recommendations/index.js';
import songs from '@src/router/songs/index.js';

const router = Router();

router.use('/external-recommendations', external);
router.use('/songs', songs);

export default router;
