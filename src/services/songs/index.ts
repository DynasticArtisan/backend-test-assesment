import axios from 'axios';
import { prisma } from '@src/db/index.js';
import redis from '@src/redis.js';
import { IRecommendation, ISong } from '@src/types/response.js';
import { SelectFromSong } from '@src/types/songs.js';
import { REDIS_CACHE_KEYS } from '@src/constants/index.js';
import getSecondsUntilTime from '@src/utils/getSecondsUntilTime.js';

class SongsService {
  async getRecommendedSongs(userId?: number): Promise<ISong[]> {
    try {
      const recommendations = await this.getExternalRecommendations();
    if (!recommendations.length) return [];

    const recommendedSongs = await this.getSongsByIds(
      recommendations.map((r) => r.songId),
    );
    const songsMap = new Map(recommendedSongs.map((s) => [s.id, s]));

    const favoriteGenreIds = userId
      ? await this.getFavoriteGenreIds(userId)
      : [];
    const favoriteGenresSet = new Set(favoriteGenreIds);

    return recommendations
      .filter((rec) => songsMap.has(rec.songId))
      .sort((rec1, rec2) => rec2.score - rec1.score)
      .map((rec) => {
        const { id, genre, artist } = songsMap.get(rec.songId);
        const isFavoriteGenre = favoriteGenresSet.has(genre.id);
        return {
          id,
          genre: { name: genre.name },
          artist: { name: artist.name },
          label: this.getSongLabel(isFavoriteGenre, rec.score),
        };
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      throw new Error(`Recommendation generation failed: ${errorMessage}`);
    }
  }

  private async getExternalRecommendations(): Promise<IRecommendation[]> {
    try {
      const cached = await redis.get(REDIS_CACHE_KEYS.RECOMMENDATIONS);
      if (cached) {
        return JSON.parse(cached);
      }

      const externalUrl = process.env.EXTERNAL_RECOMMENDATIONS_URL;
      if(!externalUrl){
        throw new Error(`EXTERNAL_RECOMENDATIONS_URL environment variable is not configured`);
      }
      
      const { data } = await axios.get<IRecommendation[]>(externalUrl);

      const refreshTime = process.env.EXTERNAL_RECOMMENDATIONS_REFRESH_TIME || '00:00';
      const ttl = getSecondsUntilTime(refreshTime);
      await redis.setex(REDIS_CACHE_KEYS.RECOMMENDATIONS, ttl, JSON.stringify(data));

      return data;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      throw new Error(`External recommendations unavailable: ${errorMessage}`);
    }
  }

  private async getSongsByIds(
    songIds: number[],
  ): Promise<SelectFromSong<'id' | 'genre' | 'artist'>[]> {
    try {
      return prisma.song.findMany({
        where: {
          id: { in: songIds },
        },
        select: {
          id: true,
          genre: true,
          artist: true,
        },
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      throw new Error(`Database error while retrieving songs: ${errorMessage}`);
    }
  }

  private async getFavoriteGenreIds(userId: number): Promise<number[]> {
    try {
      const userGenres = await prisma.userGenre.findMany({
        where: { userId },
        select: { genreId: true },
      });
      return userGenres.map((g) => g.genreId);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      throw new Error(`Failed to retrieve favorite genres for user ${userId}: ${errorMessage}`);
    }
  }

  private getSongLabel(
    isFavoriteGenre: boolean,
    recommendationScore: number,
  ): ISong['label'] {
    if (isFavoriteGenre) {
      return recommendationScore > 0.6 ? 'perfect_match' : 'good_match';
    }

    return null;
  }
}

export default new SongsService();
