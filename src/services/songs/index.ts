import axios from 'axios';
import { prisma } from '@src/db/index.js';
import { IRecommendation, ISong } from '@src/types/response.js';
import { SelectFromSong } from '@src/types/songs.js';

class SongsService {
  async getRecommendedSongs(userId?: number): Promise<ISong[]> {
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
  }

  private async getExternalRecommendations(): Promise<IRecommendation[]> {
    try {
      const response = await axios.get<IRecommendation[]>(
        'http://localhost:3000/api/external-recommendations',
      );
      return response.data;
    } catch (error) {
      throw new Error(
        `Network error while retrieving external recommendations`,
      );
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
      console.error(error);
      throw new Error(
        `Database error while retrieving songs with IDs: ${songIds.join(', ')}`,
      );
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
      console.error(error);
      throw new Error(
        `Database error while retrieving favorite genres for user ID ${userId}`,
      );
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
