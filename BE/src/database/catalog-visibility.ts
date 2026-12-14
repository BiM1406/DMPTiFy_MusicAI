import type { Prisma } from '@prisma/client';

export const originalCatalogAttribution = 'Original DMPTiFy catalog (720d662)';

const fixtureTrackIds = [1, 2, 3, 4, 5].map(index => `song-${index}`);
const fixtureAudioUrls = fixtureTrackIds.map(id => `/audio/${id}.wav`);

export const fixtureSongWhere: Prisma.SongWhereInput = {
  OR: [
    { id: { startsWith: 'dev-audio-' } },
    { audioUrl: { in: fixtureAudioUrls } },
    { artist: 'DMPTiFy Development Audio' },
    { sources: { some: { provider: 'local-development' } } },
  ],
};

export const visibleSongWhere = { NOT: fixtureSongWhere } satisfies Prisma.SongWhereInput;
