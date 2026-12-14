import type {DownloadItem} from './zustand/downloadsStore';
import {isSubtitleDownloadItem} from './downloadId';

export interface DownloadedMediaGroup {
  id: string;
  title: string;
  poster?: string;
  items: DownloadItem[];
}

const getMediaGroupId = (item: DownloadItem): string =>
  `media:${(item.showName || item.title)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')}`;

const getLegacyEpisodeNumber = (item: DownloadItem): number => {
  const source = item.episodeName || item.displayFileName || item.title;
  const match = source.match(/(?:episode|ep|e)[\s_.-]*(\d+)/i);
  return match ? Number(match[1]) : 0;
};

const getSeasonNumber = (item: DownloadItem): number => {
  const match = item.seasonTitle?.match(/\d+/);
  return match ? Number(match[0]) : 0;
};

const getEpisodeNumber = (item: DownloadItem): number => {
  const idMatch = item.id.match(/_E(\d+)$/);
  if (idMatch) {
    return Number(idMatch[1]);
  }
  const titleNumber = getLegacyEpisodeNumber(item);
  if (titleNumber) {
    return titleNumber;
  }
  const directMatch = item.id.match(/_direct_(\d+)$/);
  return directMatch ? Number(directMatch[1]) + 1 : 0;
};

export const sortDownloadedEpisodes = (items: DownloadItem[]): DownloadItem[] =>
  [...items].sort((a, b) => {
    const seasonDifference = getSeasonNumber(a) - getSeasonNumber(b);
    if (seasonDifference !== 0) {
      return seasonDifference;
    }
    if (a.episodeIndex !== undefined && b.episodeIndex !== undefined) {
      return a.episodeIndex - b.episodeIndex;
    }
    const episodeDifference = getEpisodeNumber(a) - getEpisodeNumber(b);
    return episodeDifference || a.createdAt - b.createdAt;
  });

export const groupCompletedDownloads = (
  items: DownloadItem[],
): DownloadedMediaGroup[] => {
  const groups = new Map<string, DownloadedMediaGroup>();

  items
    .filter(item => !isSubtitleDownloadItem(item))
    .forEach(item => {
    const groupId = getMediaGroupId(item);
    const existing = groups.get(groupId);
    if (existing) {
      existing.items.push(item);
      return;
    }
    groups.set(groupId, {
      id: groupId,
      title: item.showName || item.title,
      poster: item.poster,
      items: [item],
    });
  });

  return [...groups.values()]
    .map(group => ({
      ...group,
      items: sortDownloadedEpisodes(group.items),
    }))
    .sort((a, b) => {
      const aCompleted = Math.max(
        ...a.items.map(item => item.completedAt || 0),
      );
      const bCompleted = Math.max(
        ...b.items.map(item => item.completedAt || 0),
      );
      return bCompleted - aCompleted;
    });
};

export interface FindEpisodeDownloadTarget {
  downloadId: string;
  infoUrl?: string;
  link?: string;
  seasonTitle?: string;
  episodeName?: string;
}

export const findEpisodeDownload = (
  downloads: DownloadItem[],
  target: FindEpisodeDownloadTarget,
): DownloadItem | undefined => {
  const items = downloads.filter(item => !isSubtitleDownloadItem(item));

  if (target.downloadId) {
    const matchById = items.find(item => item.id === target.downloadId);
    if (matchById) {
      return matchById;
    }
  }

  if (target.infoUrl && target.link) {
    const matchByLink = items.find(
      item =>
        item.infoUrl === target.infoUrl && item.sourceLink === target.link,
    );
    if (matchByLink) {
      return matchByLink;
    }
  }

  if (target.infoUrl && target.seasonTitle && target.episodeName) {
    const matchBySeasonEpisode = items.find(
      item =>
        item.infoUrl === target.infoUrl &&
        item.seasonTitle === target.seasonTitle &&
        item.episodeName === target.episodeName,
    );
    if (matchBySeasonEpisode) {
      return matchBySeasonEpisode;
    }
  }

  return undefined;
};

const EMPTY_SUBTITLE_DOWNLOADS: DownloadItem[] = [];

export const findEpisodeDownloadInRecord = (
  downloads: Record<string, DownloadItem>,
  target: FindEpisodeDownloadTarget,
): DownloadItem | undefined => {
  if (target.downloadId) {
    const direct = downloads[target.downloadId];
    if (direct && !isSubtitleDownloadItem(direct)) {
      return direct;
    }
  }

  let matchByLink: DownloadItem | undefined;
  let matchBySeasonEpisode: DownloadItem | undefined;
  const checkLink = Boolean(target.infoUrl && target.link);
  const checkSeasonEpisode = Boolean(
    target.infoUrl && target.seasonTitle && target.episodeName,
  );

  for (const key in downloads) {
    const item = downloads[key];
    if (!item || isSubtitleDownloadItem(item)) continue;
    if (target.downloadId && item.id === target.downloadId) {
      return item;
    }
    if (
      !matchByLink &&
      checkLink &&
      item.infoUrl === target.infoUrl &&
      item.sourceLink === target.link
    ) {
      matchByLink = item;
    }
    if (
      !matchBySeasonEpisode &&
      checkSeasonEpisode &&
      item.infoUrl === target.infoUrl &&
      item.seasonTitle === target.seasonTitle &&
      item.episodeName === target.episodeName
    ) {
      matchBySeasonEpisode = item;
    }
  }

  return matchByLink || matchBySeasonEpisode;
};

export const findEpisodeSubtitleDownloads = (
  downloads: Record<string, DownloadItem>,
  downloadId: string,
  infoUrl?: string,
  link?: string,
): DownloadItem[] => {
  let matches: DownloadItem[] | null = null;
  const prefix = `${downloadId}_subtitle_`;
  for (const key in downloads) {
    const item = downloads[key];
    if (!item || !isSubtitleDownloadItem(item)) continue;
    if (
      item.id.startsWith(prefix) ||
      (item.infoUrl === infoUrl && item.sourceLink === link)
    ) {
      if (!matches) matches = [item];
      else matches.push(item);
    }
  }
  return matches ?? EMPTY_SUBTITLE_DOWNLOADS;
};
