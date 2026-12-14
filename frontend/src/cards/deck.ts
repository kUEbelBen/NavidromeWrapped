/**
 * Welche Karten in welcher Reihenfolge kommen, mit welchen Texten und Werten –
 * genau wie in build() im Prototyp (prototyp/index.html). Die Karten selbst
 * rechnen nichts: Hier werden die Ergebnisse aus stats/ in fertige Texte,
 * Zahlen und Cover-Verweise übersetzt.
 */
import type { ComparisonEntry } from '../api/client'
import type { Track } from '../audio/player.svelte'
import { planMusic } from '../story/music'
import { localClock } from '../stats/time'
import type { SheetDef, SheetRow } from '../sheet/sheet'
import type { CardDef } from '../story/card'
import { card } from '../story/card'
import { ALBUM_RULES } from '../stats/top'
import type { WrappedStats } from '../stats'
import Albums from './Albums.svelte'
import Book from './Book.svelte'
import Countdown from './Countdown.svelte'
import CountUp from './CountUp.svelte'
import CoverStack from './CoverStack.svelte'
import FirstSongClock from './FirstSongClock.svelte'
import FirstSongReveal from './FirstSongReveal.svelte'
import Intro from './Intro.svelte'
import IntroSong from './IntroSong.svelte'
import MinutesCount from './MinutesCount.svelte'
import Outro from './Outro.svelte'
import Pack from './Pack.svelte'
import Playlists from './Playlists.svelte'
import Podium from './Podium.svelte'
import RankList from './RankList.svelte'
import Receipt from './Receipt.svelte'
import StatusReveal from './StatusReveal.svelte'
import Summary from './Summary.svelte'
import TextCard from './TextCard.svelte'
import TopGenres from './TopGenres.svelte'
import TradingCard from './TradingCard.svelte'
import { RIB, VIOLET_WAVES, blobs, glow, waves } from './backdrop'
import { minuteSteps } from './counter'
import { MONTHS, artistNames, day, num, playlistMosaic, shortDay, songCover, time } from './format'
import { hash } from './motion'
import { STATUS, decadeText, factText, statusShow, statusText } from './texts'

// Akzentfarben aus dem Prototyp (A)
export const A = {
  vio: '#a395ff',
  lime: '#c8f45a',
  coral: '#ff8a7a',
  cyan: '#7ff0e6',
}

const one = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 })

export function buildDeck(stats: WrappedStats, peers: ComparisonEntry[] = []): CardDef[] {
  const { snapshot, totals, tops, genres, age, sessions, status } = stats
  const { year, timezone } = snapshot
  const songs = snapshot.music.songs
  const name = snapshot.user
  const title = (i: number) => songs[i].title
  const cover = (i: number) => songCover(snapshot, i)
  const L: CardDef[] = []

  // Hörprobe eines Songs (nicht jeder Song hat eine)
  const track = (i: number): Track | null => {
    const preview = songs[i].preview
    return preview ? { preview, title: songs[i].title, artist: artistNames(snapshot, i) } : null
  }
  // Bis zu acht passende Songs mit Hörprobe (meistgehörte zuerst), als Auswahl
  // für den Musikplan
  const choices = (indices: number[]) =>
    indices
      .map(track)
      .filter((x): x is Track => x !== null)
      .slice(0, 8)
  const ranked = (keep: (s: (typeof tops.songs)[number]) => boolean) =>
    choices(tops.songs.filter(keep).map((s) => s.index))
  const last = stats.last
  // Zeitraum für die Detailansichten (Prototyp: period)
  const P = last ? `1. Januar – ${day(last.time, timezone)}` : String(year)
  const sheet = (label: string, build: () => SheetDef) => ({ label, build })
  const songRow = (i: number, value: string, months?: number[]): SheetRow => ({
    name: title(i),
    sub: artistNames(snapshot, i),
    cover: { image: cover(i) },
    value,
    months,
  })
  const topSongs = tops.songs.slice(0, 5)
  const topArtists = tops.artists.slice(0, 5)

  // ── 1 · Intro ─────────────────────────────────────────────────────────────
  L.push(
    card({
      key: 'intro',
      accent: A.vio,
      view: Intro,
      props: { name },
      // Kein eigener Song: Der Musikplan nimmt einen, der später nicht als
      // fester Song kommt (sonst liefe z. B. Platz 1 schon am Anfang).
    }),
  )

  // ── 3 · Erster Song ───────────────────────────────────────────────────────
  const f = stats.first
  if (f) {
    const date = day(f.time, timezone)
    L.push(
      card({
        key: 'firstClock',
        accent: A.coral,
        view: FirstSongClock,
        props: {
          image: cover(f.song),
          name: title(f.song),
          date,
          minuteOfDay: f.at.hour * 60 + f.at.minute,
        },
        anim: 2900,
        audio: track(f.song), // das Cover zeigt schon den ersten Song, also auch hören
      }),
      card({
        key: 'first',
        accent: A.coral,
        view: FirstSongReveal,
        props: {
          image: cover(f.song),
          title: title(f.song),
          artists: artistNames(snapshot, f.song),
          date,
          time: time(f.time, timezone),
          year,
        },
        audio: track(f.song),
      }),
    )
  }

  // ── Intro-Song ────────────────────────────────────────────────────────────
  const it = sessions.intros[0]
  if (it && sessions.count >= 8 && it.count >= 3) {
    L.push(
      card({
        key: 'introSong',
        accent: A.lime,
        view: IntroSong,
        props: {
          image: cover(it.song),
          title: title(it.song),
          artists: artistNames(snapshot, it.song),
          count: it.count,
          sessions: sessions.count,
        },
        audio: track(it.song),
        sheet: sheet('TOP 10', () => ({
          title: 'Intro-Songs',
          sub: P,
          info: 'Eine Hör-Session beginnt, wenn vorher mindestens 30 Minuten nichts lief. Gezählt wird der erste Song jeder Session.',
          col: 'Starts',
          name: 'Song',
          rows: sessions.intros.slice(0, 10).map((x) => songRow(x.song, num(x.count))),
        })),
      }),
    )
  }

  // ── 4 · Gehörte Minuten ───────────────────────────────────────────────────
  const min = totals.minutes
  const { doneT } = minuteSteps(min)
  const server = peers.length > 1
  const byMinutes = [...peers].sort((a, b) => sum(b.minutes) - sum(a.minutes))
  const peakTrack = (() => {
    const pd = totals.peakDay
    if (!pd) return []
    const clock = localClock(timezone)
    const counts = new Map<number, number>()
    for (const [i, time] of snapshot.music.plays) {
      const at = clock(time)
      if (at.month === pd.month && at.day === pd.day) counts.set(i, (counts.get(i) ?? 0) + 1)
    }
    return choices([...counts.keys()].sort((a, b) => counts.get(b)! - counts.get(a)!))
  })()
  L.push(
    card({
      key: 'minutesIntro',
      accent: A.lime,
      view: TextCard,
      props: {
        bg: blobs(RIB),
        title: 'Du hast dieses Jahr viel Musik gehört',
        text: ['Wir haben mitgezählt.'],
      },
      audio: peakTrack, // der Song deines Spitzentags
    }),
    card({
      key: 'minutes',
      accent: A.lime,
      view: MinutesCount,
      props: {
        minutes: min,
        line: rankLine(peers, min),
        peak: totals.peakDay
          ? {
              date: `${totals.peakDay.day}. ${MONTHS[totals.peakDay.month]}`,
              minutes: totals.peakDay.minutes,
            }
          : null,
      },
      anim: doneT + 900,
      ctl: doneT + 600,
      audio: peakTrack,
      sheet: sheet('MEHR', () => ({
        title: 'Gehörte Minuten',
        sub: P,
        info: `Insgesamt ${num(min)} Minuten an ${num(totals.activeDays)} Tagen, im Schnitt ${num(min / Math.max(1, totals.activeDays))} Minuten pro Hörtag.`,
        more: 'Gezählt wird immer die volle Länge eines Songs, auch wenn du ihn übersprungen hast. Hörspiele zählen nicht mit.',
        ...(server
          ? {
              lead: ['Dein Server', `Minuten im Jahr ${year}`] as [string, string],
              col: 'Minuten',
              name: 'Hörer',
              rows: byMinutes.map((p) => ({
                name: p.me ? 'Du' : p.label,
                value: num(sum(p.minutes)),
                months: p.minutes,
                me: p.me,
              })),
            }
          : {
              col: 'Minuten',
              name: 'Monat',
              rows: totals.minutesByMonth
                .map((m, i) => ({
                  name: MONTHS[i],
                  sub: `${totals.daysByMonth[i]} Tage mit Musik`,
                  value: num(m),
                }))
                .filter((_, i) => totals.minutesByMonth[i] > 0),
            }),
      })),
    }),
  )

  // ── 5 · Musikalisches Alter ───────────────────────────────────────────────
  if (age) {
    // dein meistgehörter Song aus dem Jahr, das dein Alter bestimmt
    const ageTrack = ranked((s) => s.song.year === age.medianYear)
    L.push(
      card({
        key: 'ageIntro',
        accent: A.vio,
        view: TextCard,
        props: {
          bg: waves(VIOLET_WAVES),
          title: 'Neues Jahr, neues musikalisches Alter?',
          text: ['Finden wir es heraus.'],
        },
        audio: ageTrack,
      }),
      card({
        key: 'age',
        accent: A.vio,
        view: CountUp,
        props: { age: age.age, decade: decadeText(age.medianYear) },
        anim: 2900,
        audio: ageTrack,
        sheet: sheet('MEHR', () => ({
          title: 'Musikalisches Alter',
          sub: P,
          info: `Der Median der Erscheinungsjahre deiner Songs liegt bei ${age.medianYear}. So alt wärst du, wenn du mit 18 genau diese Musik entdeckt hättest.`,
          more: 'Erscheinungsjahre stammen aus deiner Navidrome-Bibliothek, gewichtet nach Wiedergaben. Remaster und Neuauflagen können das Jahr verschieben.',
          decades: age.decades.map((d) => ({ label: `${d.decade}er`, share: d.share })),
          col: 'Jahr',
          name: 'Ältester und neuester Song',
          rows: [age.oldest, age.newest].map((s) => songRow(s.index, String(s.song.year ?? '–'))),
        })),
      }),
    )
  }

  // ── 6/7 · Genres ──────────────────────────────────────────────────────────
  const GN = genres.list
  if (GN.length >= 3) {
    L.push(
      card({
        key: 'genresIntro',
        accent: A.coral,
        view: TextCard,
        props: {
          bg: blobs(RIB),
          title: `Du hast Musik aus ${num(genres.count)} Genres gehört`,
          text: ['Wird einem bei so viel Hin und Her nicht schwindelig?'],
        },
        audio: choices(GN[0]?.songs ?? []),
      }),
      card({
        key: 'genres',
        accent: '#ff8a7a',
        view: TopGenres,
        props: {
          genres: GN.slice(0, 5).map((g) => ({
            name: g.name,
            tracks: g.songs.map(track).filter((x): x is Track => x !== null),
          })),
        },
        // Die Karte wechselt selbst den Song (pro Genre); sie beginnt mit diesem
        audio: choices(GN[0]?.songs ?? []),
        sheet: sheet(`TOP ${Math.min(10, GN.length)}`, () => ({
          title: 'Top-Genres',
          sub: P,
          info: 'Genres kommen aus deiner Navidrome-Bibliothek, gewichtet nach Wiedergaben. Hat ein Song mehrere Genres, wird seine Wiedergabe auf sie aufgeteilt.',
          more: 'Tippe auf ein Genre, um zu sehen, in welchen Monaten du es gehört hast.',
          col: 'Wiedergaben',
          name: 'Genre',
          rows: GN.slice(0, 10).map((g) => ({
            name: g.name,
            sub: g.songs.slice(0, 3).map(title).join(', '),
            value: num(g.weight),
            months: g.byMonth,
          })),
        })),
      }),
    )
  }

  // ── 8 · Sound-Status ──────────────────────────────────────────────────────
  const best = status.list.find((x) => x.key === status.best)
  L.push(
    card({
      key: 'statusIntro',
      accent: A.vio,
      view: TextCard,
      props: {
        bg: glow('#5b3fd6'),
        title: 'Bei dir und deiner Musik hat die Chemie gestimmt',
        text: ['Und was ist dein Sound-Status?'],
        floating: true,
      },
    }),
    card({
      key: 'status',
      accent: A.vio,
      view: StatusReveal,
      props: {
        name: STATUS[status.best].name,
        emoji: STATUS[status.best].emoji,
        text: statusText(status.best, {
          value: best?.value ?? 0,
          topArtist: topArtists[0]?.artist.name ?? '',
          newArtists: stats.discovery?.newArtists ?? 0,
          artists: tops.artists.length,
          activeDays: totals.activeDays,
        }),
      },
      sheet: sheet('MEHR', () => ({
        title: 'Sound-Status',
        sub: P,
        info: 'Jeder Status hat eine Schwelle. Du bekommst den, bei dem du am deutlichsten darüber liegst.',
        more: 'Feste Beziehung ab 15 % für deinen Top-Künstler, Wiederholungstäter ab 6 Wiedergaben pro Song, Frisch verliebt ab 40 % neu entdeckter Künstler, Es ist kompliziert ab 7 Wechseln des Monats-Lieblings, Offene Beziehung ab 8 Künstlern pro 100 Wiedergaben.',
        col: 'Dein Wert',
        name: 'Status',
        rows: status.list.map((x) => ({
          name: `${STATUS[x.key].emoji} ${STATUS[x.key].name}${x.key === status.best ? ' ✓' : ''}`,
          sub: STATUS[x.key].why,
          value: statusShow(x.key, x.value),
          me: x.key === status.best,
        })),
      })),
    }),
  )

  // ── 9–12 · Countdown ──────────────────────────────────────────────────────
  if (tops.songs.length >= 3) {
    L.push(
      card({
        key: 'countdownIntro',
        accent: A.coral,
        view: TextCard,
        props: {
          bg: blobs(RIB),
          title: `${num(tops.songs.length)} Songs haben dein Jahr begleitet`,
          text: ['Aber einer steht klar an der Spitze. Das schreit nach Countdown.'],
        },
      }),
    )
    const pool = tops.songs.slice(3, 40)
    for (const rank of [3, 2, 1]) {
      const s = tops.songs[rank - 1]
      const pos = [9, 6, 13][rank - 1]
      let j = 0
      const grid = Array.from({ length: 20 }, (_, i) => {
        const c = i === pos ? s : pool.length ? pool[(j++ + rank * 3) % pool.length] : s
        return { image: cover(c.index), name: c.song.title }
      })
      L.push(
        card({
          key: `countdown${rank}`,
          accent: A.coral,
          view: Countdown,
          props: {
            rank,
            grid,
            pos,
            image: cover(s.index),
            title: s.song.title,
            artists: artistNames(snapshot, s.index),
            fact: stats.facts[rank - 1] ? factText(stats.facts[rank - 1]) : [],
          },
          audio: track(s.index),
        }),
      )
    }
  }

  // ── 13 · Top-Songs und Kassenbon ──────────────────────────────────────────
  if (topSongs.length) {
    L.push(
      card({
        key: 'topSongs',
        accent: A.coral,
        view: RankList,
        props: {
          items: topSongs.map((s) => ({
            image: cover(s.index),
            name: s.song.title,
            sub: artistNames(snapshot, s.index),
          })),
        },
        audio: track(topSongs[0].index),
        sheet: sheet('TOP 20', () => ({
          title: 'Top-Songs',
          sub: P,
          info: 'Der Rang deiner Top-Songs ergibt sich daraus, wie oft du jeden Song gehört hast.',
          more: 'Tippe auf einen Song, um zu sehen, in welchen Monaten er lief.',
          col: 'Wiedergaben',
          name: 'Song',
          rows: tops.songs.slice(0, 20).map((s) => songRow(s.index, num(s.plays), s.byMonth)),
        })),
      }),
    )
    const ten = tops.songs.slice(0, 10)
    const tenMinutes = ten.reduce((a, s) => a + Math.round(s.seconds / 60), 0)
    L.push(
      card({
        key: 'receipt',
        accent: A.lime,
        view: Receipt,
        props: {
          year,
          period: P,
          bon: String((hash(name + year) % 900000) + 100000),
          time: last ? time(last.time, timezone) : '',
          lines: ten.map((s) => ({
            text: `${s.plays}× ${s.song.title}`,
            minutes: num(s.seconds / 60),
          })),
          rest: {
            text: `+ ${num(Math.max(0, tops.songs.length - 10))} weitere Songs`,
            minutes: num(Math.max(0, min - tenMinutes)),
          },
          total: num(min),
          peak: totals.peakDay
            ? shortDay(Date.UTC(year, totals.peakDay.month, totals.peakDay.day, 12) / 1000, 'UTC')
            : null,
        },
      }),
    )
  }

  // ── 15/16 · Playlists ─────────────────────────────────────────────────────
  const PLS = tops.playlists
  if (PLS.length) {
    L.push(
      card({
        key: 'playlistsIntro',
        accent: A.lime,
        view: TextCard,
        props: {
          bg: blobs(['#7b5cff', '#3fd28a', '#ff5a4e', '#5d7bff']),
          title: `Wo wir gerade bei Playlists sind: Du hast ${num(PLS.length)} davon gehört.`,
        },
        audio: choices(PLS[0].songs),
      }),
      card({
        key: 'playlists',
        accent: A.lime,
        view: Playlists,
        props: {
          playlists: PLS.slice(0, 5).map((p) => ({
            name: p.playlist.name,
            image: p.playlist.cover, // eigenes Bild aus Navidrome, sonst Collage
            covers: playlistMosaic(snapshot, p.songs, p.playlist.name),
          })),
        },
        audio: choices(PLS[0].songs),
        sheet: sheet(`TOP ${Math.min(20, PLS.length)}`, () => ({
          title: 'Top-Playlists',
          sub: P,
          info: 'Der Rang deiner Top-Playlists ergibt sich daraus, wie oft die Songs einer Playlist gelaufen sind.',
          more: 'Navidrome speichert nicht, aus welcher Playlist ein Song gestartet wurde. Steht ein Song in mehreren Playlists, zählt er deshalb bei jeder davon.',
          col: 'Wiedergaben',
          name: 'Playlist',
          rows: PLS.slice(0, 20).map((p) => ({
            name: p.playlist.name,
            sub: p.songs.slice(0, 3).map(title).join(', '),
            // wie auf der Karte: eigenes Bild, sonst Collage
            cover: p.playlist.cover ? { image: p.playlist.cover } : undefined,
            mosaic: p.playlist.cover
              ? undefined
              : playlistMosaic(snapshot, p.songs, p.playlist.name),
            value: num(p.plays),
            months: p.byMonth,
          })),
        })),
      }),
    )
  }

  // ── 17/18 · Alben ─────────────────────────────────────────────────────────
  if (tops.albums.length) {
    const al = tops.albums.slice(0, 5)
    const albumTrack = ranked((s) => s.song.album === al[0].index)
    const albumArtists = (a: (typeof al)[number]) =>
      a.album.artists.map((i) => snapshot.artists[i].name).join(', ')
    L.push(
      card({
        key: 'albumsIntro',
        accent: A.vio,
        view: CoverStack,
        props: {
          items: al
            .slice(0, 3)
            .reverse()
            .map((a) => ({ image: a.album.cover, name: a.album.name })),
          count: tops.albums.length,
        },
        audio: albumTrack,
      }),
      card({
        key: 'albums',
        accent: A.vio,
        view: Albums,
        props: {
          albums: al.map((a) => ({
            image: a.album.cover,
            name: a.album.name,
            sub: albumArtists(a),
          })),
        },
        audio: albumTrack,
        sheet: sheet(`TOP ${al.length}`, () => ({
          title: 'Top-Alben',
          sub: P,
          info: 'Die Rangfolge deiner Top-Alben ergibt sich aus einer Album-Punktzahl, die misst, wie oft und wie gleichmäßig du ein Album gehört hast.',
          more: `Pro Song zählen höchstens ${ALBUM_RULES.maxPlaysPerSong} Wiedergaben, damit ein einzelner Hit nicht das ganze Album trägt. Ein Album zählt erst, wenn du mindestens ${ALBUM_RULES.minSongs} verschiedene Songs davon gehört hast, und zwar ${Math.round(ALBUM_RULES.share * 100)} % seiner Songs oder ${ALBUM_RULES.enoughSongs} Songs.`,
          col: 'Punktzahl',
          name: 'Album',
          rows: tops.albums.slice(0, 20).map((a) => ({
            name: a.album.name,
            sub: albumArtists(a),
            cover: { image: a.album.cover },
            value: num(a.score),
            months: a.byMonth,
          })),
        })),
      }),
    )
  }

  // ── 24–28 · Künstler ──────────────────────────────────────────────────────
  const TA = topArtists
  if (TA.length) {
    const totalSeconds = Math.max(1, min * 60)
    const topW = TA[0].weight
    L.push(
      card({
        key: 'artistsIntro',
        accent: A.vio,
        view: TextCard,
        props: {
          bg: glow('#3b2fa8'),
          title: `Du hast ${num(tops.artists.length)} Künstler gehört`,
          text: [`Deine Top ${TA.length === 5 ? 'fünf' : TA.length} sind hier drin.`],
          peek: true,
        },
      }),
      card({
        key: 'pack',
        accent: A.vio,
        view: Pack,
        props: { year, count: TA.length },
      }),
    )
    for (let i = TA.length - 1; i >= 0; i--) {
      const a = TA[i]
      const rank = i + 1
      const lp = Math.min(
        999,
        Math.round(
          1000 * (0.55 * (a.weight / topW) + 0.45 * (a.days / Math.max(1, totals.activeDays))),
        ),
      )
      L.push(
        card({
          key: `artist${rank}`,
          accent: A.vio,
          view: TradingCard,
          props: {
            rank,
            year,
            name: a.artist.name,
            image: a.artist.image,
            power: lp,
            minutes: num(a.seconds / 60),
            share: one.format((a.seconds / totalSeconds) * 100),
            first: shortDay(a.first, timezone),
            songs: a.songs,
            days: a.days,
            topSong: { title: title(a.topSong), image: cover(a.topSong) },
          },
          // Ein Song des Künstlers, der in der Story noch nicht lief
          audio: ranked((s) => s.song.artists.includes(a.index)),
        }),
      )
    }
    L.push(
      card({
        key: 'artists',
        accent: A.vio,
        view: Podium,
        props: { artists: TA.map((a) => ({ name: a.artist.name, image: a.artist.image })) },
        audio: ranked((s) => s.song.artists.includes(TA[0].index)),
        sheet: sheet('TOP 20', () => ({
          title: 'Top-Künstler',
          sub: P,
          info: 'Deine Top-Künstler werden auf Grundlage deiner Wiedergaben ermittelt. Läuft ein Song mehrerer Künstler, wird die Wiedergabe aufgeteilt.',
          more: 'Bei zwei Künstlern bekommt jeder eine halbe Wiedergabe, bei drei je ein Drittel.',
          col: 'Gewichtet',
          name: 'Künstler',
          rows: tops.artists.slice(0, 20).map((a) => ({
            name: a.artist.name,
            cover: { image: a.artist.image, round: true },
            value: one.format(a.weight),
            months: a.byMonth,
            format: (v: number) => one.format(v),
          })),
        })),
      }),
    )
  }

  // ── Dein Jahr als Buch ────────────────────────────────────────────────────
  const bestOfMonth = (m: number) => {
    let b: (typeof tops.songs)[number] | null = null
    for (const s of tops.songs) if (s.byMonth[m] > (b?.byMonth[m] ?? 0)) b = s
    return b
  }
  const monthTrack = (m: number | null) =>
    m === null
      ? []
      : choices(
          tops.songs
            .filter((s) => s.byMonth[m] > 0)
            .sort((x, y) => y.byMonth[m] - x.byMonth[m])
            .map((s) => s.index),
        )
  const chapters = MONTHS.map((month, m) => {
    const b = bestOfMonth(m)
    const minutes = totals.minutesByMonth[m]
    return { month, title: b ? b.song.title : null, minutes: minutes ? num(minutes) : '' }
  })
  const discovery = stats.discovery
  L.push(
    card({
      key: 'book',
      accent: A.cyan,
      view: Book,
      // der Song deines stärksten Monats
      audio: monthTrack(totals.peakMonth),
      props: {
        year,
        name,
        chapters,
        chapter: (m: number): SheetDef => {
          const ta = tops.artistOfMonth[m]
          return {
            title: `Kapitel ${m + 1}`,
            sub: `${MONTHS[m]} · „${chapters[m].title}“`,
            kv: [
              { value: num(totals.minutesByMonth[m]), label: 'Minuten' },
              { value: num(totals.daysByMonth[m]), label: 'Tage mit Musik' },
              {
                value: ta === null ? '–' : snapshot.artists[ta].name,
                label: 'Künstler des Monats',
                small: true,
              },
              discovery
                ? { value: num(discovery.byMonth[m]), label: 'neu entdeckte Künstler' }
                : { value: num(totals.playsByMonth[m]), label: 'Wiedergaben' },
            ],
            col: 'Wiedergaben',
            name: 'Songs des Kapitels',
            rows: tops.songs
              .filter((s) => s.byMonth[m])
              .sort((a, b) => b.byMonth[m] - a.byMonth[m])
              .slice(0, 5)
              .map((s) => songRow(s.index, num(s.byMonth[m]))),
          }
        },
      },
    }),
  )

  // ── Outro und Zusammenfassung ─────────────────────────────────────────────
  L.push(
    card({
      key: 'outro',
      accent: A.lime,
      view: Outro,
      props: { year },
    }),
    card({
      key: 'summary',
      accent: A.coral,
      view: Summary,
      props: {
        year,
        artist: TA[0] ? { name: TA[0].artist.name, image: TA[0].artist.image } : null,
        artists: TA.map((a) => a.artist.name),
        songs: topSongs.map((s) => s.song.title),
        minutes: num(min),
        topLabel: GN[0] ? 'Top-Genre' : 'Top-Album',
        topValue: GN[0]?.name ?? tops.albums[0]?.album.name ?? '–',
      },
      last: true,
      audio: choices(topSongs.map((s) => s.index)),
    }),
  )

  // Musikplan: jede Karte bekommt fest genau einen Song
  const plan = planMusic(
    L.map((c) => c.audio),
    fillerTracks(stats),
  )
  return L.map((c, i) => {
    const audio = plan[i].track
    // Die Genre-Karte spielt ihre Songs selbst ab. Damit sie mit dem Song der
    // Überleitung davor weitermacht, kommt der geplante Song beim ersten Genre
    // nach vorn. Jedes weitere Genre beginnt mit einem Song, mit dem noch kein
    // Genre davor begonnen hat (ein Song kann zu mehreren Genres gehören).
    if (c.key === 'genres') {
      const used = new Set<string>()
      const genres = (c.props.genres as { name: string; tracks: Track[] }[]).map((g, k) => {
        const start =
          (k === 0 && audio) || g.tracks.find((x) => !used.has(x.preview)) || g.tracks[0]
        if (!start) return g
        used.add(start.preview)
        return { ...g, tracks: [start, ...g.tracks.filter((x) => x.preview !== start.preview)] }
      })
      c = { ...c, props: { ...c.props, genres } }
    }
    return { ...c, audio, filler: plan[i].filler }
  })
}

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0)

/**
 * Unterzeile der Minuten-Karte (Prototyp: rankTxt). Mit anderen Hörern auf dem
 * Server: dein Platz nach Minuten, sonst die Minuten als Tage am Stück.
 * Jedes zweite Stück wird fett.
 */
/** Ersatz-Songs für Karten ohne eigenen Song: die meistgehörten mit Hörprobe. */
export function fillerTracks(stats: WrappedStats, n = 40): Track[] {
  const { snapshot } = stats
  const out: Track[] = []
  for (const s of stats.tops.songs) {
    const song = snapshot.music.songs[s.index]
    if (song.preview)
      out.push({ preview: song.preview, title: song.title, artist: artistNames(snapshot, s.index) })
    if (out.length >= n) break
  }
  return out
}

export function rankLine(peers: ComparisonEntry[], minutes: number): string[] {
  const rank = [...peers].sort((a, b) => sum(b.minutes) - sum(a.minutes)).findIndex((p) => p.me) + 1
  const k = peers.length
  if (k > 1 && rank) {
    if (rank === 1)
      return ['Auf deinem Server bist du ', `Platz 1 von ${k}`, '. Niemand hat mehr gehört.']
    const others = k - rank
    return [
      'Auf deinem Server bist du ',
      `Platz ${rank} von ${k}`,
      `. Du hast mehr gehört als ${others} ${others === 1 ? 'andere Person' : 'andere'}.`,
    ]
  }
  return ['Das sind rund ', one.format(minutes / 1440), ' Tage am Stück.']
}
