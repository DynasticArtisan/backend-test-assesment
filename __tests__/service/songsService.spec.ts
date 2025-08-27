import { jest } from "@jest/globals";
import axios from "axios";
import redis from '@src/redis.js';
import { prisma } from '@src/db/index.js';
import SongsService from "@src/services/songs/index.js";

describe("SongsService", () => {
  const mockAxios = axios as jest.Mocked<typeof axios>;
  const mockRedis = redis as jest.Mocked<typeof redis>;
  const mockPrisma = prisma as jest.Mocked<typeof prisma>;
  
  describe("SongsService.getExternalRecommendations", () => {
      beforeAll(() => {
        mockAxios.get = jest.fn<any>();
        mockRedis.get = jest.fn<any>();
        mockRedis.setex = jest.fn<any>();
      });

      beforeEach(() => jest.clearAllMocks());

      it("возвращает кэшированные данные, если они есть в Redis", async () => {
        const fakeCached = [{ id: 1, score: 0.8 }];
        mockRedis.get.mockResolvedValue(JSON.stringify(fakeCached));

        const result = await SongsService.getExternalRecommendations();

        expect(result).toEqual(fakeCached);
        expect(mockAxios.get).not.toHaveBeenCalled();
        expect(mockRedis.setex).not.toHaveBeenCalled();
      });

      it("запрашивает внешний сервис и кэширует результат, если кэша нет", async () => {
        process.env.EXTERNAL_RECOMMENDATIONS_URL = "http://fake-api/recs";

        const fakeData = [{ id: 2, score: 0.9 }];
        mockRedis.get.mockResolvedValue(null);
        mockAxios.get.mockResolvedValue({ data: fakeData });

        const result = await SongsService.getExternalRecommendations();

        expect(result).toEqual(fakeData);
        expect(mockAxios.get).toHaveBeenCalled();
        expect(mockRedis.setex).toHaveBeenCalled();
      });

      it("выбрасывает ошибку, если Redis недоступен", async () => {
        mockRedis.get.mockRejectedValue(new Error("Redis unavailable"));
    
        await expect(SongsService.getExternalRecommendations())
          .rejects.toThrow(/Redis unavailable/);
      });

      it("выбрасывает ошибку, если не настроен EXTERNAL_RECOMMENDATIONS_URL", async () => {
        process.env.EXTERNAL_RECOMMENDATIONS_URL = "";

        await expect(SongsService.getExternalRecommendations()).rejects.toThrow();
      });

      it("выбрасывает ошибку, если внешний сервис недоступен", async () => {
        process.env.EXTERNAL_RECOMMENDATIONS_URL = "http://fake-api/recs";
    
        mockRedis.get.mockResolvedValue(null);
        mockAxios.get.mockRejectedValue(new Error("Network error"));
    
        await expect(SongsService.getExternalRecommendations())
          .rejects.toThrow(/Network error/);
      });
  });

  describe("SongsService.getSongsByIds", () => {
    beforeEach(() => jest.clearAllMocks());

    it("возвращает песни по переданным id", async () => {
      const fakeSongs = [
        { id: 1, genre: "rock", artist: "Artist A" },
        { id: 2, genre: "pop", artist: "Artist B" },
      ];

      mockPrisma.song.findMany = jest.fn<any>().mockResolvedValue(fakeSongs);

      await expect(SongsService.getSongsByIds([1, 2]))
        .resolves.toEqual(fakeSongs);

      expect(mockPrisma.song.findMany).toHaveBeenCalledTimes(1);
    });

    it("выбрасывает ошибку, если Prisma падает", async () => {
      mockPrisma.song.findMany = jest.fn<any>().mockRejectedValue(new Error("DB failure"));

      await expect(SongsService.getSongsByIds([1, 2]))
        .rejects.toThrow(/DB failure/);

      expect(mockPrisma.song.findMany).toHaveBeenCalledTimes(1);

    });
  });

  describe("SongsService.getFavoriteGenreIds", () => {
    beforeEach(() => jest.clearAllMocks());

    it("возвращает массив id жанров, если запрос успешен", async () => {
      mockPrisma.userGenre.findMany = jest.fn<any>().mockResolvedValue([{ genreId: 1 }, { genreId: 2 }]);

      await expect(SongsService.getFavoriteGenreIds(123))
        .resolves.toEqual([1, 2]);
      
      expect(mockPrisma.userGenre.findMany).toHaveBeenCalledTimes(1);
    });

    it("выбрасывает ошибку с сообщением, если Prisma падает", async () => {
      mockPrisma.userGenre.findMany = jest.fn<any>().mockRejectedValue(new Error("DB failure"));

      await expect(SongsService.getFavoriteGenreIds(123))
        .rejects.toThrow(/DB failure/);

      expect(mockPrisma.userGenre.findMany).toHaveBeenCalledTimes(1);
    });
  });

  describe("SongsService.getSongLabel", () => {
    beforeEach(() => jest.clearAllMocks());

    it("возвращает 'perfect_match', если любимый жанр и score > 0.6", () => {
      const result = SongsService.getSongLabel(true, 0.8);
      expect(result).toBe("perfect_match");
    });
  
    it("возвращает 'good_match', если любимый жанр и score <= 0.6", () => {
      const result = SongsService.getSongLabel(true, 0.5);
      expect(result).toBe("good_match");
    });
  
    it("возвращает null, если не любимый жанр", () => {
      const result = SongsService.getSongLabel(false, 0.9);
      expect(result).toBeNull();
    });
  });

  describe("SongsService.getRecommendedSongs", () => {
    const { getExternalRecommendations, getSongsByIds, getFavoriteGenreIds } = SongsService;
    const mockService = SongsService as jest.Mocked<typeof SongsService>;

    beforeAll(() => {
      mockService.getExternalRecommendations = jest.fn<any>();
      mockService.getSongsByIds = jest.fn<any>();
      mockService.getFavoriteGenreIds = jest.fn<any>();
    });

    beforeEach(() => jest.clearAllMocks());

    it("возвращает пустой массив, если рекомендаций нет", async () => {
      mockService.getExternalRecommendations.mockResolvedValue([]);
  
      const result = await SongsService.getRecommendedSongs(1);
  
      expect(result).toEqual([]);

      expect(mockService.getSongsByIds).not.toHaveBeenCalled();
      expect(mockService.getFavoriteGenreIds).not.toHaveBeenCalled();
    });
  
    it("возвращает песни в отсортированном порядке с правильными label", async () => {
      mockService.getExternalRecommendations.mockResolvedValue([
        { songId: 2, score: 0.9 },
        { songId: 1, score: 0.5 },
      ]);
  
      mockService.getSongsByIds.mockResolvedValue([
        { id: 1, genre: { id: 10, name: "rock" }, artist: {  id: 20, name: "Queen" } },
        { id: 2, genre: { id: 11, name: "pop" }, artist: {  id: 21, name: "Madonna" } },
      ]);
  
      mockService.getFavoriteGenreIds.mockResolvedValue([11]);
  
      const result = await SongsService.getRecommendedSongs(123);
  
      expect(result).toEqual([
        {
          id: 2,
          genre: { name: "pop" },
          artist: { name: "Madonna" },
          label: "perfect_match",
        },
        {
          id: 1,
          genre: { name: "rock" },
          artist: { name: "Queen" },
          label: null,
        },
      ]);
  
      expect(SongsService.getExternalRecommendations).toHaveBeenCalled();
      expect(SongsService.getSongsByIds).toHaveBeenCalledWith([2, 1]);
      expect(SongsService.getFavoriteGenreIds).toHaveBeenCalledWith(123);
    });

    it("возвращает песни без label, если userId не указан", async () => {
      mockService.getExternalRecommendations.mockResolvedValue([
        { songId: 1, score: 0.75 },
        { songId: 2, score: 0.35 },
      ]);
    
      mockService.getSongsByIds.mockResolvedValue([
        { id: 1, genre: { id: 10, name: "rock" }, artist: {  id: 20, name: "Queen" } },
        { id: 2, genre: { id: 11, name: "pop" }, artist: {  id: 21, name: "Madonna" } },
      ]);
    
      const result = await SongsService.getRecommendedSongs();
    
      result.forEach(song => expect(song.label).toBeNull());
    
      expect(mockService.getFavoriteGenreIds).not.toHaveBeenCalled();
    });

    afterAll(() => {
      SongsService.getExternalRecommendations = getExternalRecommendations;
      SongsService.getSongsByIds = getSongsByIds;
      SongsService.getFavoriteGenreIds = getFavoriteGenreIds;
      jest.clearAllMocks();
    });
  });
});