/** Sample nominees for the practice games: a believable lineup, nominated by sample members. */

export const SAMPLE_MEMBERS = ["Alex", "Blair", "Casey", "Devon", "Emery", "Frankie"];

export type SampleMovie = {
  movieId: number;
  title: string;
  year: number;
  posterPath: string;
  backdropPath: string;
  nominatedBy: string;
};

const MOVIES: Omit<SampleMovie, "nominatedBy">[] = [
  {
    movieId: 105,
    title: "Back to the Future",
    year: 1985,
    posterPath: "/vN5B5WgYscRGcQpVhHl6p9DDTP0.jpg",
    backdropPath: "/5bzPWQ2dFUl2aZKkp7ILJVVkRed.jpg",
  },
  {
    movieId: 603,
    title: "The Matrix",
    year: 1999,
    posterPath: "/dXNAPwY7VrqMAo51EKhhCJfaGb5.jpg",
    backdropPath: "/tlm8UkiQsitc8rSuIAscQDCnP8d.jpg",
  },
  {
    movieId: 129,
    title: "Spirited Away",
    year: 2001,
    posterPath: "/jUo8cNmU400WtZiJss45HNXlQ2e.jpg",
    backdropPath: "/mSDsSDwaP3E7dEfUPWy4J0djt4O.jpg",
  },
  {
    movieId: 329,
    title: "Jurassic Park",
    year: 1993,
    posterPath: "/oU7Oq2kFAAlGqbU4VoAE36g4hoI.jpg",
    backdropPath: "/yDouuYvRwt1Z8oAyi2ZplngPDrZ.jpg",
  },
  {
    movieId: 496243,
    title: "Parasite",
    year: 2019,
    posterPath: "/7IiTTgloJzvGI1TAYymCfbfl3vT.jpg",
    backdropPath: "/hiKmpZMGZsrkA3cdce8a7Dpos1j.jpg",
  },
  {
    movieId: 115,
    title: "The Big Lebowski",
    year: 1998,
    posterPath: "/3bv6WAp6BSxxYvB5ozKFUYuRA8C.jpg",
    backdropPath: "/lpTXHNKCozJgfUQZZJ1Xn3LKpIS.jpg",
  },
  {
    movieId: 438631,
    title: "Dune",
    year: 2021,
    posterPath: "/v1tRXZ4JtD2Iv6fjkPvT4GiwslV.jpg",
    backdropPath: "/xS0g3s4blsiPmtpjjb7chFjI1ip.jpg",
  },
  {
    movieId: 9806,
    title: "The Incredibles",
    year: 2004,
    posterPath: "/2LqaLgk4Z226KkgPJuiOQ58wvrm.jpg",
    backdropPath: "/lxwzY9vNwjDgxWKt3zZ6zcU6rEJ.jpg",
  },
  {
    movieId: 545611,
    title: "Everything Everywhere All at Once",
    year: 2022,
    posterPath: "/u68AjlvlutfEIcpmbYpKcdi09ut.jpg",
    backdropPath: "/fIwiFha3WPu5nHkBeMQ4GzEk0Hv.jpg",
  },
  {
    movieId: 348,
    title: "Alien",
    year: 1979,
    posterPath: "/vfrQk5IPloGg1v9Rzbh2Eg3VGyM.jpg",
    backdropPath: "/gZbcm1ADEXuxs1TsBVOBdk4heGI.jpg",
  },
];

/** The first `count` sample movies, nominated round-robin by the sample members. */
export function sampleLineup(count: number): SampleMovie[] {
  return MOVIES.slice(0, count).map((m, i) => ({
    ...m,
    nominatedBy: SAMPLE_MEMBERS[i % SAMPLE_MEMBERS.length],
  }));
}

/** How many nominees the practice games can start with. */
export const LINEUP_SIZES = [4, 6, 8] as const;
export type LineupSize = (typeof LINEUP_SIZES)[number];
