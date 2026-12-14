/** Ranglisten: Songs, Künstler, Alben, Playlists. */
import type { Album, Artist, Playlist, Song } from '../api/client'
import { dayKey, largest, months, type Prepared } from './prepare'

export interface SongStat {
  index: number // Nummer in snapshot.music.songs
  song: Song
  plays: number
  seconds: number
  first: number // Unix-Zeit der ersten Wiedergabe
  firstMonth: number
  byMonth: number[] // Wiedergaben pro Monat
  days: number // an wie vielen verschiedenen Tagen
  bestWeekStreak: number // längste Folge aufeinanderfolgender Wochen
  bestDay: number // meiste Wiedergaben an einem Tag
}

export interface ArtistStat {
  index: number // Nummer in snapshot.artists
  artist: Artist
  weight: number // Wiedergaben, bei mehreren Künstlern aufgeteilt
  seconds: number // ebenfalls aufgeteilt
  byMonth: number[] // aufgeteilte Wiedergaben pro Monat
  first: number // Unix-Zeit
  songs: number // verschiedene Songs
  days: number
  topSong: number // Nummer in snapshot.music.songs
}

export interface AlbumStat {
  index: number // Nummer in snapshot.albums
  album: Album
  plays: number
  seconds: number
  songsHeard: number
  score: number // Album-Punktzahl
  byMonth: number[]
}

export interface PlaylistStat {
  playlist: Playlist
  plays: number // Wiedergaben aller ihrer Songs
  songs: number[] // gehörte Songs, meistgehörte zuerst
  byMonth: number[]
}

/** Regeln für Top-Alben (siehe karten.md, Karte 17/18). */
export const ALBUM_RULES = {
  minSongs: 4, // mindestens so viele verschiedene Songs gehört
  share: 0.7, // und 70 % der Songs des Albums …
  enoughSongs: 15, // … oder 15 Songs
  maxPlaysPerSong: 20, // pro Song zählen höchstens 20 Wiedergaben zur Punktzahl
}

export interface Tops {
  songs: SongStat[] // alle gehörten, meistgehörte zuerst
  artists: ArtistStat[]
  albums: AlbumStat[] // nur die, die die Regeln erfüllen
  playlists: PlaylistStat[]
  artistOfMonth: (number | null)[] // Nummer in snapshot.artists oder null
  artistChanges: number // wie oft der Monats-Lieblingskünstler gewechselt hat
}

function longestRun(sorted: number[]): number {
  let best = 0
  let run = 0
  for (let i = 0; i < sorted.length; i++) {
    run = i > 0 && sorted[i] === sorted[i - 1] + 1 ? run + 1 : 1
    best = Math.max(best, run)
  }
  return best
}

export function tops({ snapshot, songs, plays }: Prepared): Tops {
  // ── Songs ──
  const songAcc = new Map<
    number,
    { stat: SongStat; days: Map<number, number>; weeks: Set<number> }
  >()
  for (const play of plays) {
    let acc = songAcc.get(play.song)
    if (!acc) {
      acc = {
        stat: {
          index: play.song,
          song: songs[play.song],
          plays: 0,
          seconds: 0,
          first: play.time,
          firstMonth: play.at.month,
          byMonth: months(),
          days: 0,
          bestWeekStreak: 0,
          bestDay: 0,
        },
        days: new Map(),
        weeks: new Set(),
      }
      songAcc.set(play.song, acc)
    }
    acc.stat.plays++
    acc.stat.seconds += play.seconds
    acc.stat.byMonth[play.at.month]++
    acc.days.set(dayKey(play), (acc.days.get(dayKey(play)) ?? 0) + 1)
    acc.weeks.add(Math.floor(play.at.dayOfYear / 7))
  }
  const songStats = [...songAcc.values()].map(({ stat, days, weeks }) => ({
    ...stat,
    days: days.size,
    bestDay: Math.max(...days.values()),
    bestWeekStreak: longestRun([...weeks].sort((a, b) => a - b)),
  }))
  songStats.sort((a, b) => b.plays - a.plays || b.seconds - a.seconds)

  // ── Künstler ── (eine Wiedergabe mit drei Künstlern zählt je ein Drittel)
  const artistAcc = new Map<
    number,
    { stat: ArtistStat; songs: Map<number, number>; days: Set<number> }
  >()
  const monthArtist = Array.from({ length: 12 }, () => new Map<number, number>())
  for (const play of plays) {
    const artists = songs[play.song].artists
    const share = 1 / Math.max(1, artists.length)
    for (const a of artists) {
      let acc = artistAcc.get(a)
      if (!acc) {
        acc = {
          stat: {
            index: a,
            artist: snapshot.artists[a],
            weight: 0,
            seconds: 0,
            byMonth: months(),
            first: play.time,
            songs: 0,
            days: 0,
            topSong: play.song,
          },
          songs: new Map(),
          days: new Set(),
        }
        artistAcc.set(a, acc)
      }
      acc.stat.weight += share
      acc.stat.seconds += play.seconds * share
      acc.stat.byMonth[play.at.month] += share
      acc.songs.set(play.song, (acc.songs.get(play.song) ?? 0) + 1)
      acc.days.add(dayKey(play))
      const m = monthArtist[play.at.month]
      m.set(a, (m.get(a) ?? 0) + play.seconds * share)
    }
  }
  const artistStats = [...artistAcc.values()].map(({ stat, songs: s, days }) => ({
    ...stat,
    songs: s.size,
    days: days.size,
    topSong: largest(s.entries(), ([, n]) => n)![0],
  }))
  artistStats.sort((a, b) => b.weight - a.weight || b.seconds - a.seconds)

  const artistOfMonth = monthArtist.map((m) => largest(m.entries(), ([, s]) => s)?.[0] ?? null)
  const active = artistOfMonth.filter((a) => a !== null)
  const artistChanges = active.filter((a, i) => i > 0 && a !== active[i - 1]).length

  // ── Alben ──
  const albumAcc = new Map<number, { stat: AlbumStat; perSong: Map<number, number> }>()
  for (const play of plays) {
    const a = songs[play.song].album
    if (a === null) continue
    let acc = albumAcc.get(a)
    if (!acc) {
      acc = {
        stat: {
          index: a,
          album: snapshot.albums[a],
          plays: 0,
          seconds: 0,
          songsHeard: 0,
          score: 0,
          byMonth: months(),
        },
        perSong: new Map(),
      }
      albumAcc.set(a, acc)
    }
    acc.stat.plays++
    acc.stat.seconds += play.seconds
    acc.stat.byMonth[play.at.month]++
    acc.perSong.set(play.song, (acc.perSong.get(play.song) ?? 0) + 1)
  }
  const albumStats: AlbumStat[] = []
  for (const { stat, perSong } of albumAcc.values()) {
    const heard = perSong.size
    const type = stat.album.releaseType ?? 'album'
    const enough =
      heard >= ALBUM_RULES.share * stat.album.songCount || heard >= ALBUM_RULES.enoughSongs
    if (type !== 'album' || heard < ALBUM_RULES.minSongs || !enough) continue
    let score = 0
    for (const n of perSong.values()) score += Math.min(n, ALBUM_RULES.maxPlaysPerSong)
    albumStats.push({ ...stat, songsHeard: heard, score })
  }
  albumStats.sort((a, b) => b.score - a.score || b.plays - a.plays)

  // ── Playlists ── (gezählt werden die Wiedergaben ihrer Songs, egal woher gestartet)
  const bySong = new Map(songStats.map((s) => [s.index, s]))
  const playlistStats: PlaylistStat[] = []
  for (const playlist of snapshot.playlists) {
    const heard = playlist.songs
      .map((i) => bySong.get(i))
      .filter((s) => s !== undefined)
      .sort((a, b) => b.plays - a.plays)
    const total = heard.reduce((sum, s) => sum + s.plays, 0)
    if (total === 0) continue
    const byMonth = months()
    for (const s of heard) s.byMonth.forEach((n, m) => (byMonth[m] += n))
    playlistStats.push({ playlist, plays: total, songs: heard.map((s) => s.index), byMonth })
  }
  playlistStats.sort((a, b) => b.plays - a.plays)

  return {
    songs: songStats,
    artists: artistStats,
    albums: albumStats,
    playlists: playlistStats,
    artistOfMonth,
    artistChanges,
  }
}
