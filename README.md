# Saturday 5 December 2026 — The World in One Page

[![news-image-20261205](https://make.fun/badge/news-image-20261205.svg)](https://make.fun/bounty/news-image-20261205)
[![rank](https://make.fun/badge/news-image-20261205/top234/news-image-20261205-v2/rank.svg)](https://make.fun/bounty/news-image-20261205)
[![reward](https://make.fun/badge/news-image-20261205/top234/news-image-20261205-v2/reward.svg)](https://make.fun/bounty/news-image-20261205)

A one-page newspaper that sums up Saturday 5 December 2026 in a single
1024x1024 image: Gambia votes, Putin and Modi sign deals in Delhi, Ukraine
cuts power all day, the Fort Hood execution, Papua's toll of 62, Bitcoin
below $50,000, US jobs down 6,000, SpiceJet grounded, Gaza camps flooded,
chess rest day, Chelsea v Liverpool, Hanukkah's second candle, and Vance's
Iran outreach — 27 stories in all, 13 drawn scenes, a world map with
numbered pins, the day in numbers, a UTC timeline, and a date check that
leaves out everything that did not happen on 5 December.

## How it works

`main.ts` (Node 22, standard library only) draws the whole page from
scratch: its own 5x7 bitmap font, its own flat-vector scenes, its own PNG
encoder (node:zlib deflate, filter 0). It renders internally at 2048x2048
and downsamples 2x to 1024x1024 for smoother text. No network, no font
files, no randomness — two runs write byte-identical output.

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
# writes out/entry.png (1024x1024, under 1 MiB)
```

## Entry

- Competition: [news-image-20261205](https://make.fun/bounty/news-image-20261205)
- Title: "Saturday 5 December 2026 — The World in One Page"

## License

MIT — see [LICENSE](LICENSE).
